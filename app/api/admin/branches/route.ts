import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { getServerSession } from "@/lib/security/session";

export async function GET() {
  try {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (session.role === "BILLING_SUPERVISOR") {
      const staff = await prisma.user.findUnique({ where: { id: session.userId } });
      const allowedIds = new Set([
        ...(staff?.assignedBranchIds || []),
        ...(staff?.branchId ? [staff.branchId] : []),
      ]);

      const allBranches = await prisma.branch.findMany({
        where: { isActive: true },
        orderBy: { createdAt: "asc" },
      });

      const filtered =
        allowedIds.size > 0
          ? allBranches.filter((b) => allowedIds.has(b.id))
          : allBranches;

      return NextResponse.json({ branches: filtered });
    }

    const branches = await prisma.branch.findMany({
      orderBy: { createdAt: "asc" },
    });

    return NextResponse.json({ branches });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load branches." },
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
    const branchCode = String(body.branchCode || "").trim().toUpperCase();
    const name = String(body.name || "").trim();
    const place = String(body.place || "").trim();
    const contactNo = body.contactNo ? String(body.contactNo).trim() : null;
    const farms: string[] = Array.isArray(body.farms)
      ? body.farms.map((f: unknown) => String(f).trim()).filter(Boolean)
      : [];

    if (!branchCode || !name || !place) {
      return NextResponse.json(
        { error: "Branch Code, Name, and Place are required." },
        { status: 400 }
      );
    }

    const created = await prisma.branch.create({
      data: { branchCode, name, place, contactNo, farms },
    });

    return NextResponse.json({ success: true, branch: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create branch." },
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
    const id = String(body.id || "").trim();
    if (!id) {
      return NextResponse.json({ error: "Branch ID is required." }, { status: 400 });
    }

    const updateData: Record<string, unknown> = {};
    if (body.branchCode !== undefined && String(body.branchCode).trim()) {
      updateData.branchCode = String(body.branchCode).trim().toUpperCase();
    }
    if (body.name !== undefined && String(body.name).trim()) {
      updateData.name = String(body.name).trim();
    }
    if (body.place !== undefined && String(body.place).trim()) {
      updateData.place = String(body.place).trim();
    }
    if (body.contactNo !== undefined) {
      updateData.contactNo = String(body.contactNo).trim() || null;
    }
    if (Array.isArray(body.farms)) {
      updateData.farms = body.farms.map((f: unknown) => String(f).trim()).filter(Boolean);
    }

    const updated = await prisma.branch.update({
      where: { id },
      data: updateData,
    });

    return NextResponse.json({ success: true, branch: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update branch." },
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
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Branch ID is required." }, { status: 400 });
    }

    const billCount = await prisma.bill.count({ where: { branchId: id } });
    if (billCount > 0) {
      return NextResponse.json(
        { error: `Cannot delete branch because ${billCount} bill(s) exist under it.` },
        { status: 400 }
      );
    }

    await prisma.paymentLog.deleteMany({ where: { branchId: id } });
    await prisma.branch.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete branch." },
      { status: 400 }
    );
  }
}