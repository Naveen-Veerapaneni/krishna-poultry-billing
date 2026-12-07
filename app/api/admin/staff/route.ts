import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db/prisma";
import { getServerSession } from "@/lib/security/session";

export async function GET() {
  const session = await getServerSession();
  if (!session || session.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const staff = await prisma.user.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      staffId: true,
      fullName: true,
      role: true,
      isActive: true,
      lastLoginAt: true,
      branchId: true,
      branch: { select: { name: true, branchCode: true } },
    },
  });

  return NextResponse.json({ staff });
}

export async function POST(req: NextRequest) {
  const session = await getServerSession();
  if (!session || session.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  try {
    const body = await req.json();
    const staffId = String(body.staffId || "").trim().toUpperCase();
    const fullName = String(body.fullName || "").trim();
    const role = String(body.role || "").trim();
    const credential = String(body.credential || "").trim();
    const branchId = body.branchId ? String(body.branchId).trim() : null;

    if (!staffId || !fullName || !role || !credential) {
      return NextResponse.json(
        { error: "Staff ID, Full Name, Role, and Password/PIN are required." },
        { status: 400 }
      );
    }

    if (!["ADMIN", "ACCOUNTS_MANAGER", "BILLING_SUPERVISOR"].includes(role)) {
      return NextResponse.json({ error: "Invalid staff role." }, { status: 400 });
    }

    if (role === "BILLING_SUPERVISOR" && !branchId) {
      return NextResponse.json(
        { error: "Billing Supervisors must be assigned to a branch." },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findUnique({ where: { staffId } });
    if (existing) {
      return NextResponse.json({ error: "Staff ID already exists." }, { status: 409 });
    }

    const hashedCredential = await bcrypt.hash(credential, 12);

    const newUser = await prisma.user.create({
      data: {
        staffId,
        fullName,
        role: role as "ADMIN" | "ACCOUNTS_MANAGER" | "BILLING_SUPERVISOR",
        branchId,
        passwordHash: role === "BILLING_SUPERVISOR" ? null : hashedCredential,
        pinHash: role === "BILLING_SUPERVISOR" ? hashedCredential : null,
        isActive: true,
      },
      select: {
        id: true,
        staffId: true,
        fullName: true,
        role: true,
        branchId: true,
        isActive: true,
      },
    });

    return NextResponse.json({ success: true, staff: newUser }, { status: 201 });
  } catch (error) {
    console.error("Create staff error:", error);
    return NextResponse.json({ error: "Failed to create staff member." }, { status: 500 });
  }
}