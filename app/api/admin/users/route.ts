import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { getServerSession } from "@/lib/security/session";
import bcrypt from "bcryptjs";

export async function GET() {
  try {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json({ error: "Not logged in." }, { status: 401 });
    }
    if (session.role !== "ADMIN") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const [users, branches, customers] = await Promise.all([
      prisma.user.findMany({
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          staffId: true,
          fullName: true,
          role: true,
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
    const password = String(body.password || "").trim();
    const assignedBranchIds: string[] = Array.isArray(body.assignedBranchIds)
      ? body.assignedBranchIds
      : [];

    if (!staffId || !fullName || !password || !role) {
      return NextResponse.json(
        { error: "Staff ID, Full Name, Role, and Password are required." },
        { status: 400 }
      );
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const created = await prisma.user.create({
      data: {
        staffId,
        fullName,
        role,
        passwordHash,
        branchId: assignedBranchIds[0] || null,
        assignedBranchIds,
        canSeeSensitiveData: role === "ADMIN" || role === "ACCOUNTS_MANAGER",
        canEditConfirmed: role === "ADMIN",
      },
    });

    return NextResponse.json({ success: true, user: created }, { status: 201 });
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

    if (body.target === "CUSTOMER_VISIBILITY" && body.customerId) {
      const updatedCustomer = await prisma.customer.update({
        where: { id: body.customerId },
        data: { hideFromAccounts: Boolean(body.hideFromAccounts) },
      });
      return NextResponse.json({ success: true, customer: updatedCustomer });
    }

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