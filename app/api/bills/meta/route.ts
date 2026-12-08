import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { getServerSession } from "@/lib/security/session";

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { role: true, branchId: true, assignedBranchIds: true },
  });

  if (!user) {
    return NextResponse.json({ branches: [] });
  }

  if (user.role === "ADMIN" || user.role === "ACCOUNTS_MANAGER") {
    const branches = await prisma.branch.findMany({
      where: { isActive: true },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true, branchCode: true, farms: true },
    });
    return NextResponse.json({ branches });
  }

  const allowedIds = Array.from(
    new Set([
      ...(user.assignedBranchIds || []),
      ...(user.branchId ? [user.branchId] : []),
    ])
  );

  const branches =
    allowedIds.length > 0
      ? await prisma.branch.findMany({
          where: { id: { in: allowedIds }, isActive: true },
          orderBy: { createdAt: "asc" },
          select: { id: true, name: true, branchCode: true, farms: true },
        })
      : [];

  return NextResponse.json({ branches });
}