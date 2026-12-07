import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { getServerSession } from "@/lib/security/session";
import bcrypt from "bcryptjs";
import crypto from "crypto";

function getCipherKey(): Buffer {
  const secret = process.env.MOBILE_ENCRYPTION_KEY || process.env.JWT_SECRET || "kpf-fallback-secret-key";
  return crypto.createHash("sha256").update(secret).digest();
}

function encryptPin(plainPin: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getCipherKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plainPin, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

function decryptPin(cipherText: string | null): string | null {
  if (!cipherText) return null;
  try {
    const [ivHex, tagHex, encHex] = cipherText.split(":");
    if (!ivHex || !tagHex || !encHex) return null;
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      getCipherKey(),
      Buffer.from(ivHex, "hex")
    );
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(encHex, "hex")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    return null;
  }
}

export async function GET() {
  try {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json({ error: "Not logged in." }, { status: 401 });
    }
    if (session.role !== "ADMIN") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const [rawUsers, branches, customers] = await Promise.all([
      prisma.user.findMany({
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          staffId: true,
          fullName: true,
          role: true,
          pinEncrypted: true,
          isActive: true,
          branchId: true,
          assignedBranchIds: true,
          canSeeSensitiveData: true,
          canEditConfirmed: true,
        },
      }),
      prisma.branch.findMany({ orderBy: { createdAt: "asc" } }),
      prisma.customer.findMany({
        orderBy: { name: "asc" },
        select: {
          id: true,
          uniqueCustomerId: true,
          name: true,
          place: true,
          hideFromAccounts: true,
        },
      }),
    ]);

    const users = rawUsers.map(({ pinEncrypted, ...rest }) => ({
      ...rest,
      pin: decryptPin(pinEncrypted),
    }));

    return NextResponse.json({ users, branches, customers });
  } catch (err) {
    console.error("GET /api/admin/users error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load admin data." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const body = await req.json();
    const staffId = String(body.staffId || "").trim().toUpperCase();
    const fullName = String(body.fullName || "").trim();
    const role = body.role as "ADMIN" | "ACCOUNTS_MANAGER" | "BILLING_SUPERVISOR";
    const secret = String(body.pin ?? body.password ?? "").trim();
    const assignedBranchIds: string[] = Array.isArray(body.assignedBranchIds)
      ? body.assignedBranchIds
      : [];

    if (!staffId || !fullName || !secret || !role) {
      return NextResponse.json(
        { error: "Staff ID, Full Name, Role, and Password / PIN are required." },
        { status: 400 }
      );
    }

    const hashed = await bcrypt.hash(secret, 10);
    const isSupervisor = role === "BILLING_SUPERVISOR";

    const created = await prisma.user.create({
      data: {
        staffId,
        fullName,
        role,
        passwordHash: hashed,
        pinHash: isSupervisor ? hashed : null,
        pinEncrypted: isSupervisor ? encryptPin(secret) : null,
        branchId: assignedBranchIds[0] || null,
        assignedBranchIds,
        canSeeSensitiveData: role === "ADMIN" || role === "ACCOUNTS_MANAGER",
        canEditConfirmed: role === "ADMIN",
      },
    });

    return NextResponse.json(
      {
        success: true,
        user: {
          ...created,
          pin: isSupervisor ? secret : null,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create staff user." },
      { status: 400 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const body = await req.json();

    // 1. Update logged-in Admin's own username (staffId), fullName, or password
    if (body.target === "SELF_ACCOUNT") {
      const currentPassword = String(body.currentPassword || "").trim();
      const newStaffId = String(body.staffId || "").trim().toUpperCase();
      const newFullName = String(body.fullName || "").trim();
      const newPassword = String(body.newPassword || "").trim();

      if (!currentPassword) {
        return NextResponse.json(
          { error: "Current password is required to save changes." },
          { status: 400 }
        );
      }

      const admin = await prisma.user.findUnique({
        where: { id: session.userId },
      });

      if (!admin || !admin.passwordHash) {
        return NextResponse.json({ error: "Admin account not found." }, { status: 404 });
      }

      const validCurrent = await bcrypt.compare(currentPassword, admin.passwordHash);
      if (!validCurrent) {
        return NextResponse.json(
          { error: "Current password is incorrect." },
          { status: 401 }
        );
      }

      if (newStaffId && newStaffId !== admin.staffId) {
        const duplicate = await prisma.user.findUnique({
          where: { staffId: newStaffId },
        });
        if (duplicate) {
          return NextResponse.json(
            { error: `Staff ID "${newStaffId}" is already taken.` },
            { status: 409 }
          );
        }
      }

      const selfUpdate: Record<string, unknown> = {};
      if (newStaffId) selfUpdate.staffId = newStaffId;
      if (newFullName) selfUpdate.fullName = newFullName;
      if (newPassword) {
        if (newPassword.length < 4) {
          return NextResponse.json(
            { error: "New password must be at least 4 characters." },
            { status: 400 }
          );
        }
        selfUpdate.passwordHash = await bcrypt.hash(newPassword, 10);
      }

      const updatedAdmin = await prisma.user.update({
        where: { id: admin.id },
        data: selfUpdate,
      });

      return NextResponse.json({
        success: true,
        message: "Admin credentials updated. Please sign in again.",
        staffId: updatedAdmin.staffId,
        fullName: updatedAdmin.fullName,
      });
    }

    // 2. Toggle Customer visibility from Accounts
    if (body.target === "CUSTOMER_VISIBILITY" && body.customerId) {
      const updatedCustomer = await prisma.customer.update({
        where: { id: body.customerId },
        data: { hideFromAccounts: Boolean(body.hideFromAccounts) },
      });
      return NextResponse.json({ success: true, customer: updatedCustomer });
    }

    // 3. Update Staff permissions / PIN reset / status
    const userId = String(body.userId || "");
    if (!userId) {
      return NextResponse.json({ error: "userId is required." }, { status: 400 });
    }

    const updateData: Record<string, unknown> = {};
    if (Array.isArray(body.assignedBranchIds)) {
      updateData.assignedBranchIds = body.assignedBranchIds;
      updateData.branchId = body.assignedBranchIds[0] || null;
    }
    if (typeof body.canSeeSensitiveData === "boolean") {
      updateData.canSeeSensitiveData = body.canSeeSensitiveData;
    }
    if (typeof body.canEditConfirmed === "boolean") {
      updateData.canEditConfirmed = body.canEditConfirmed;
    }
    if (typeof body.isActive === "boolean") {
      updateData.isActive = body.isActive;
    }
    if (body.newPin) {
      const cleanPin = String(body.newPin).trim();
      const hashedPin = await bcrypt.hash(cleanPin, 10);
      updateData.passwordHash = hashedPin;
      updateData.pinHash = hashedPin;
      updateData.pinEncrypted = encryptPin(cleanPin);
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: updateData,
    });

    return NextResponse.json({ success: true, user: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update permissions." },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId");
    if (!userId || userId === session.userId) {
      return NextResponse.json(
        { error: "Cannot delete your own active Admin account." },
        { status: 400 }
      );
    }

    await prisma.user.delete({ where: { id: userId } });
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete staff user." },
      { status: 400 }
    );
  }
}