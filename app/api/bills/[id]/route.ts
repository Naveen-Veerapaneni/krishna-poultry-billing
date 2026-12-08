import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { getServerSession } from "@/lib/security/session";
import { calculateBillTotals } from "@/lib/billing/calculator";
import { decryptMobile } from "@/lib/security/crypto";
import { buildWhatsAppBillMessage, buildWhatsAppShareUrl } from "@/lib/whatsapp/share";

function safeDecrypt(cipherText: string): string {
  try {
    return decryptMobile(cipherText);
  } catch {
    return cipherText;
  }
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const staffUser = await prisma.user.findUnique({ where: { id: session.userId } });
    const { id } = await context.params;

    const bill = await prisma.bill.findUnique({
      where: { id },
      include: {
        weighItems: { orderBy: { serialNo: "asc" } },
        customer: true,
        branch: true,
        supervisor: { select: { fullName: true, staffId: true } },
      },
    });

    if (!bill) {
      return NextResponse.json({ error: "Bill not found." }, { status: 404 });
    }

    // Supervisor can view any bill they wrote (Registered or Walk-In)
    if (session.role === "BILLING_SUPERVISOR" && bill.supervisorId !== session.userId) {
      return NextResponse.json(
        { error: "Access denied. You can only view bills you wrote." },
        { status: 403 }
      );
    }

    const isAdmin = session.role === "ADMIN";
    const isAccounts = session.role === "ACCOUNTS_MANAGER";
    const maskForAccounts =
      isAccounts && (bill.hideFromAccounts || Boolean(bill.customer?.hideFromAccounts));

    const settings = await prisma.systemSetting.findUnique({ where: { id: "DEFAULT" } });
    const companyName = settings?.companyName || "KRISHNA POULTRY FARMS";

    let whatsappUrl: string | null = null;
    const encryptedPhone =
      bill.customer?.whatsappEncrypted ||
      bill.customer?.mobileEncrypted ||
      bill.walkInMobileEnc;

    if (
      encryptedPhone &&
      (isAdmin || (isAccounts && !maskForAccounts) || staffUser?.canSeeSensitiveData)
    ) {
      const plainMobile = safeDecrypt(encryptedPhone);
      const msg = buildWhatsAppBillMessage({
        companyName,
        billNumber: bill.billNumber,
        billedAt: bill.billedAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
        customerName: bill.customer?.name || bill.walkInName || "Walk-in Customer",
        branchName: bill.branch.name,
        totalBirds: bill.totalBirds,
        totalWeightKg: Number(bill.totalWeightKg),
        averageWeightKg: Number(bill.averageWeightKg),
        billingPrice: bill.billingPrice !== null ? Number(bill.billingPrice) : null,
        birdAmount: Number(bill.birdAmount),
        labourCharge: 0,
        totalBillAmount: Number(bill.totalBillAmount),
        previousBalance: Number(bill.previousBalance),
        amountPaidNow: Number(bill.amountPaidNow),
        closingTotalDue: Number(bill.closingTotalDue),
      });
      whatsappUrl = buildWhatsAppShareUrl(plainMobile, msg);
    }

    return NextResponse.json({
      bill: {
        ...bill,
        displayCustomerName: bill.customer?.name || bill.walkInName || "Walk-in Customer",
        displayCustomerPlace: bill.customer?.place || bill.walkInPlace || "Walk-in",
        paperPrice: maskForAccounts
          ? null
          : bill.paperPrice !== null
          ? Number(bill.paperPrice)
          : null,
        discountAmount: maskForAccounts ? 0 : Number(bill.discountAmount),
        billingPrice: maskForAccounts
          ? null
          : bill.billingPrice !== null
          ? Number(bill.billingPrice)
          : null,
        totalWeightKg: Number(bill.totalWeightKg),
        averageWeightKg: Number(bill.averageWeightKg),
        labourRateApplied: 0,
        labourCharge: 0,
        birdAmount: maskForAccounts ? 0 : Number(bill.birdAmount),
        totalBillAmount: maskForAccounts ? 0 : Number(bill.totalBillAmount),
        previousBalance: maskForAccounts ? 0 : Number(bill.previousBalance),
        amountPaidNow: maskForAccounts ? 0 : Number(bill.amountPaidNow),
        closingTotalDue: maskForAccounts ? 0 : Number(bill.closingTotalDue),
        weighItems: bill.weighItems.map((w) => ({
          ...w,
          weightKg: Number(w.weightKg),
        })),
      },
      whatsappUrl,
    });
  } catch (err) {
    console.error("GET /api/bills/[id] error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load bill." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const staffUser = await prisma.user.findUnique({ where: { id: session.userId } });
  const isAdmin = session.role === "ADMIN";
  const hasWriteOverride = Boolean(staffUser?.canEditConfirmed);

  if (!isAdmin && !hasWriteOverride) {
    return NextResponse.json(
      { error: "Confirmed bills are locked. Only Admin can edit or finalize them." },
      { status: 403 }
    );
  }

  try {
    const { id } = await context.params;
    const body = await req.json();

    const bill = await prisma.bill.findUnique({
      where: { id },
      include: { weighItems: true, customer: true },
    });

    if (!bill) {
      return NextResponse.json({ error: "Bill not found." }, { status: 404 });
    }

    if (bill.status === "CANCELLED") {
      return NextResponse.json(
        { error: "Cancelled bills cannot be modified." },
        { status: 400 }
      );
    }

    const paperPrice = Number(body.paperPrice);
    const discountAmount = Number(body.discountAmount) || 0;
    const amountPaidNow =
      body.amountPaidNow !== undefined
        ? Number(body.amountPaidNow)
        : Number(bill.amountPaidNow);

    if (Number.isNaN(paperPrice) || paperPrice <= 0) {
      return NextResponse.json(
        { error: "Valid paper price is required." },
        { status: 400 }
      );
    }

    const currentCustomerBalance = bill.customer
      ? Number(bill.customer.currentBalance)
      : Number(bill.previousBalance);

    const basePreviousBalance =
      bill.status === "FINALIZED" && bill.customer
        ? currentCustomerBalance -
          (Number(bill.totalBillAmount) - Number(bill.amountPaidNow))
        : currentCustomerBalance;

    const totals = calculateBillTotals({
      weighItems: bill.weighItems.map((w) => ({
        weightKg: Number(w.weightKg),
        birdsCount: w.birdsCount,
      })),
      paperPrice,
      discountAmount,
      labourRatePerBird: 0,
      previousBalance: basePreviousBalance,
      amountPaidNow,
    });

    const updatedBill = await prisma.$transaction(async (tx) => {
      const updated = await tx.bill.update({
        where: { id: bill.id },
        data: {
          status: "FINALIZED",
          isConfirmed: true,
          paperPrice,
          discountAmount,
          billingPrice: totals.billingPrice,
          labourRateApplied: 0,
          labourCharge: 0,
          birdAmount: totals.birdAmount,
          totalBillAmount: totals.birdAmount,
          previousBalance: totals.previousBalance,
          amountPaidNow: totals.amountPaidNow,
          closingTotalDue: totals.closingTotalDue,
          finalizedAt: new Date(),
        },
        include: {
          weighItems: true,
          customer: true,
          branch: true,
        },
      });

      if (bill.customerId) {
        await tx.customer.update({
          where: { id: bill.customerId },
          data: { currentBalance: totals.closingTotalDue },
        });
      }

      return updated;
    });

    return NextResponse.json({ success: true, bill: updatedBill });
  } catch (error) {
    console.error("Finalize bill error:", error);
    return NextResponse.json(
      { error: "Failed to finalize bill." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession();
  if (!session || session.role !== "ADMIN") {
    return NextResponse.json(
      {
        error:
          "Confirmed bills cannot be deleted by Supervisor or Accounts. Admin only.",
      },
      { status: 403 }
    );
  }

  try {
    const { id } = await context.params;
    await prisma.$transaction(async (tx) => {
      const bill = await tx.bill.findUnique({ where: { id } });
      if (!bill) throw new Error("Bill not found.");

      if (bill.customerId) {
        const netImpact = Number(bill.totalBillAmount) - Number(bill.amountPaidNow);
        await tx.customer.update({
          where: { id: bill.customerId },
          data: { currentBalance: { decrement: netImpact } },
        });
      }

      await tx.paymentLog.deleteMany({ where: { billId: id } });
      await tx.bill.delete({ where: { id } });
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete bill." },
      { status: 400 }
    );
  }
}