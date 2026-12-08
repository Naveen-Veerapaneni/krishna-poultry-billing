import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { getServerSession } from "@/lib/security/session";
import { calculateBillTotals, WeighRowInput } from "@/lib/billing/calculator";
import { encryptMobile, normalizeIndianMobile } from "@/lib/security/crypto";

export async function GET(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const branchId = searchParams.get("branchId");

  const whereClause: Record<string, unknown> = {};
  if (
    status &&
    ["DRAFT_WEIGHING", "PENDING_RATE", "FINALIZED", "CANCELLED"].includes(status)
  ) {
    whereClause.status = status;
  }

  // Supervisors see every bill they personally created (Registered & Walk-In across all assigned branches)
  if (session.role === "BILLING_SUPERVISOR") {
    whereClause.supervisorId = session.userId;
  } else if (branchId) {
    whereClause.branchId = branchId;
  }

  const bills = await prisma.bill.findMany({
    where: whereClause,
    orderBy: { billedAt: "desc" },
    take: 100,
    include: {
      customer: {
        select: { id: true, uniqueCustomerId: true, name: true, place: true },
      },
      branch: { select: { name: true, branchCode: true } },
      supervisor: { select: { fullName: true, staffId: true } },
    },
  });

  return NextResponse.json({
    bills: bills.map((b) => ({
      ...b,
      displayCustomerName: b.customer?.name || b.walkInName || "Walk-in Customer",
      displayCustomerPlace: b.customer?.place || b.walkInPlace || "Walk-in",
      paperPrice: b.paperPrice !== null ? Number(b.paperPrice) : null,
      discountAmount: Number(b.discountAmount),
      billingPrice: b.billingPrice !== null ? Number(b.billingPrice) : null,
      totalWeightKg: Number(b.totalWeightKg),
      averageWeightKg: Number(b.averageWeightKg),
      labourRateApplied: 0,
      labourCharge: 0,
      birdAmount: Number(b.birdAmount),
      totalBillAmount: Number(b.totalBillAmount),
      previousBalance: Number(b.previousBalance),
      amountPaidNow: Number(b.amountPaidNow),
      closingTotalDue: Number(b.closingTotalDue),
    })),
  });
}

export async function POST(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const customerId = body.customerId ? String(body.customerId).trim() : null;
    const walkInName = body.walkInName ? String(body.walkInName).trim() : null;
    const walkInPlace = body.walkInPlace ? String(body.walkInPlace).trim() : null;
    const walkInMobileRaw = body.walkInMobile
      ? String(body.walkInMobile).trim()
      : null;

    let branchId =
      (body.branchId ? String(body.branchId).trim() : null) ||
      session.branchId ||
      null;

    if (!branchId) {
      const defaultBranch = await prisma.branch.findFirst({
        orderBy: { createdAt: "asc" },
      });
      branchId = defaultBranch?.id || null;
    }

    if (!branchId) {
      return NextResponse.json(
        { error: "No branch configured. Add a branch in Admin first." },
        { status: 400 }
      );
    }

    if (!customerId && !walkInName) {
      return NextResponse.json(
        { error: "Select a registered customer or enter a walk-in name." },
        { status: 400 }
      );
    }

    const rawRows = Array.isArray(body.entries)
      ? body.entries
      : Array.isArray(body.weighItems)
      ? body.weighItems
      : [];

    const weighItems: WeighRowInput[] = rawRows.map(
      (r: { weightKg: number; birds?: number; birdsCount?: number }) => ({
        weightKg: Number(r.weightKg),
        birdsCount:
          r.birdsCount !== undefined
            ? Number(r.birdsCount)
            : r.birds !== undefined
            ? Number(r.birds)
            : 0,
      })
    );

    if (weighItems.length === 0) {
      return NextResponse.json(
        { error: "At least one weighing row is required." },
        { status: 400 }
      );
    }

    let previousBalance = 0;
    if (customerId) {
      const cust = await prisma.customer.findUnique({ where: { id: customerId } });
      if (!cust) {
        return NextResponse.json(
          { error: "Selected customer not found." },
          { status: 404 }
        );
      }
      previousBalance = Number(cust.currentBalance);
    }

    const paperPrice =
      body.paperPrice !== undefined &&
      body.paperPrice !== null &&
      Number(body.paperPrice) > 0
        ? Number(body.paperPrice)
        : null;
    const discountAmount =
      body.discountAmount !== undefined ? Number(body.discountAmount) || 0 : 0;

    const splitPayments: Array<{
      mode: string;
      amount: number;
      referenceNo?: string;
    }> = Array.isArray(body.payments) ? body.payments : [];

    const amountPaidNow =
      splitPayments.length > 0
        ? Number(
            splitPayments
              .reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
              .toFixed(2)
          )
        : Number(body.amountPaidNow) || 0;

    // Calculate bill totals with labourRatePerBird = 0 (labour charge removed)
    const totals = calculateBillTotals({
      weighItems,
      paperPrice,
      discountAmount,
      labourRatePerBird: 0,
      previousBalance,
      amountPaidNow,
    });

    const finalTotalBirds =
      body.totalBirds !== undefined && Number(body.totalBirds) >= 0
        ? Math.floor(Number(body.totalBirds))
        : totals.totalBirds;
    const finalAverageWeight =
      finalTotalBirds > 0
        ? Math.round((totals.totalWeightKg / finalTotalBirds + Number.EPSILON) * 1000) /
          1000
        : totals.averageWeightKg;

    const isFinalized = totals.billingPrice !== null && totals.billingPrice > 0;
    const status = isFinalized ? "FINALIZED" : "PENDING_RATE";

    const branch = await prisma.branch.findUnique({ where: { id: branchId } });
    const prefix = branch ? branch.branchCode : "KPF";
    const count = await prisma.bill.count();
    const billNumber = `${prefix}-${new Date().getFullYear()}-${String(
      count + 1
    ).padStart(5, "0")}`;

    const vehicleNumber =
      (body.vehicleNumber || body.vehicleNo || "").trim().toUpperCase() || null;
    const shedNumber = (body.shedNumber || body.shedNo || "").trim() || null;

    // Parse Date + Time In and Billing Date
    let billedAtDate = new Date();
    if (body.entryDate) {
      const timeStr = body.timeIn || "00:00";
      const parsed = new Date(`${body.entryDate}T${timeStr}:00`);
      if (!isNaN(parsed.getTime())) billedAtDate = parsed;
    }

    let billingDateObj: Date | null = isFinalized ? new Date() : null;
    if (body.billingDate) {
      const parsedBillDate = new Date(`${body.billingDate}T12:00:00`);
      if (!isNaN(parsedBillDate.getTime())) billingDateObj = parsedBillDate;
    }

    const walkInMobileEnc = walkInMobileRaw
      ? encryptMobile(normalizeIndianMobile(walkInMobileRaw))
      : null;

    const createdBill = await prisma.$transaction(async (tx) => {
      const bill = await tx.bill.create({
        data: {
          billNumber,
          status,
          customerId,
          walkInName: customerId ? null : walkInName,
          walkInPlace: customerId ? null : walkInPlace,
          walkInMobileEnc: customerId ? null : walkInMobileEnc,
          branchId: branchId!,
          supervisorId: session.userId,
          vehicleNumber,
          shedNumber,
          batchNumber: null,
          paperPrice: totals.billingPrice !== null ? paperPrice : null,
          discountAmount: totals.billingPrice !== null ? discountAmount : 0,
          billingPrice: totals.billingPrice,
          totalWeightKg: totals.totalWeightKg,
          totalBirds: finalTotalBirds,
          averageWeightKg: finalAverageWeight,
          labourRateApplied: 0,
          labourCharge: 0,
          birdAmount: totals.birdAmount,
          totalBillAmount: totals.birdAmount,
          previousBalance: totals.previousBalance,
          amountPaidNow: totals.amountPaidNow,
          closingTotalDue: totals.closingTotalDue,
          billedAt: billedAtDate,
          finalizedAt: billingDateObj,
          weighItems: {
            create: weighItems.map((row, idx) => ({
              serialNo: idx + 1,
              weightKg: Number(row.weightKg),
              birdsCount: row.birdsCount ? Math.floor(Number(row.birdsCount)) : null,
            })),
          },
        },
        include: {
          weighItems: true,
          customer: true,
          branch: true,
        },
      });

      if (customerId && splitPayments.length > 0 && amountPaidNow > 0) {
        let cashAmount = 0;
        let bankAmount = 0;
        const refs: string[] = [];

        for (const p of splitPayments) {
          const amt = Number(p.amount) || 0;
          if (amt <= 0) continue;
          if (p.mode === "CASH") {
            cashAmount += amt;
          } else {
            bankAmount += amt;
          }
          if (p.referenceNo) refs.push(`${p.mode}: ${p.referenceNo}`);
        }

        const method: "CASH" | "BANK_UPI" | "SPLIT" =
          cashAmount > 0 && bankAmount > 0
            ? "SPLIT"
            : cashAmount > 0
            ? "CASH"
            : "BANK_UPI";

        const existingPayCount = await tx.paymentLog.count();
        const receiptNumber = `RCPT-${new Date().getFullYear()}-${String(
          existingPayCount + 1
        ).padStart(5, "0")}`;

        await tx.paymentLog.create({
          data: {
            receiptNumber,
            customerId,
            billId: bill.id,
            branchId: branchId!,
            receivedById: session.userId,
            totalPaid: amountPaidNow,
            cashAmount,
            bankAmount,
            method,
            referenceNo: refs.length > 0 ? refs.join(", ") : null,
            notes: `Paid against bill ${billNumber}`,
          },
        });
      }

      if (customerId && isFinalized) {
        await tx.customer.update({
          where: { id: customerId },
          data: { currentBalance: totals.closingTotalDue },
        });
      }

      return bill;
    });

    return NextResponse.json({ success: true, bill: createdBill }, { status: 201 });
  } catch (err: unknown) {
    console.error("Create bill error:", err);
    const message = err instanceof Error ? err.message : "Failed to create bill.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}