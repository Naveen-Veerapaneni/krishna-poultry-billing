import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db/prisma";
import { createSessionToken, getSessionCookieConfig } from "@/lib/security/session";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const staffId = String(body.staffId || "").trim().toUpperCase();
    const credential = String(body.credential ?? body.pin ?? body.password ?? "").trim();

    if (!staffId || !credential) {
      return NextResponse.json(
        { error: "Staff ID and Password / PIN are required." },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { staffId },
      include: { branch: true },
    });

    if (!user || !user.isActive) {
      return NextResponse.json(
        { error: "Invalid credentials or account disabled." },
        { status: 401 }
      );
    }

    let isValid = false;
    if (user.role === "BILLING_SUPERVISOR") {
      const targetHash = user.pinHash || user.passwordHash;
      if (!targetHash) {
        return NextResponse.json({ error: "Supervisor PIN not set." }, { status: 401 });
      }
      isValid = await bcrypt.compare(credential, targetHash);
    } else {
      const targetHash = user.passwordHash || user.pinHash;
      if (!targetHash) {
        return NextResponse.json({ error: "Password not configured." }, { status: 401 });
      }
      isValid = await bcrypt.compare(credential, targetHash);
    }

    if (!isValid) {
      return NextResponse.json(
        { error: "Invalid credentials. Please try again." },
        { status: 401 }
      );
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const token = await createSessionToken({
      userId: user.id,
      staffId: user.staffId,
      fullName: user.fullName,
      role: user.role,
      branchId: user.branchId,
    });

    const response = NextResponse.json({
      success: true,
      user: {
        id: user.id,
        staffId: user.staffId,
        fullName: user.fullName,
        role: user.role,
        branchId: user.branchId,
        branchName: user.branch?.name || "Head Office",
      },
    });

    const cookieCfg = getSessionCookieConfig(token);
    response.cookies.set(cookieCfg.name, cookieCfg.value, cookieCfg);
    return response;
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json({ error: "Internal server error." }, { status: 500 });
  }
}