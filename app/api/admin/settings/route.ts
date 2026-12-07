import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { getServerSession } from "@/lib/security/session";

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const settings = await prisma.systemSetting.upsert({
    where: { id: "DEFAULT" },
    update: {},
    create: {
      id: "DEFAULT",
      companyName: "KRISHNA POULTRY FARMS",
      labourRatePerBird: 0.4,
    },
  });

  return NextResponse.json({
    settings: {
      ...settings,
      labourRatePerBird: Number(settings.labourRatePerBird),
    },
  });
}

export async function PATCH(req: NextRequest) {
  const session = await getServerSession();
  if (!session || session.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  try {
    const body = await req.json();
    const companyName = body.companyName ? String(body.companyName).trim() : undefined;
    const companyLogoUrl =
      body.companyLogoUrl !== undefined ? String(body.companyLogoUrl).trim() || null : undefined;
    const labourRatePerBird =
      body.labourRatePerBird !== undefined ? Number(body.labourRatePerBird) : undefined;

    if (labourRatePerBird !== undefined && (Number.isNaN(labourRatePerBird) || labourRatePerBird < 0)) {
      return NextResponse.json({ error: "Invalid labour rate per bird." }, { status: 400 });
    }

    const updated = await prisma.systemSetting.upsert({
      where: { id: "DEFAULT" },
      update: {
        ...(companyName ? { companyName } : {}),
        ...(companyLogoUrl !== undefined ? { companyLogoUrl } : {}),
        ...(labourRatePerBird !== undefined ? { labourRatePerBird } : {}),
      },
      create: {
        id: "DEFAULT",
        companyName: companyName || "KRISHNA POULTRY FARMS",
        companyLogoUrl: companyLogoUrl || null,
        labourRatePerBird: labourRatePerBird ?? 0.4,
      },
    });

    return NextResponse.json({
      success: true,
      settings: {
        ...updated,
        labourRatePerBird: Number(updated.labourRatePerBird),
      },
    });
  } catch (error) {
    console.error("Update settings error:", error);
    return NextResponse.json({ error: "Failed to update system settings." }, { status: 500 });
  }
}