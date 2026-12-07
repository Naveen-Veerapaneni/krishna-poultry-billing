import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { getServerSession } from "@/lib/security/session";
import {
  decryptMobile,
  encryptMobile,
  hashMobile,
  maskMobile,
  normalizeIndianMobile,
} from "@/lib/security/crypto";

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

    const { id } = await context.params;
    const customer = await prisma.customer.findFirst({
      where: {
        OR: [{ id }, { uniqueCustomerId: id }],
      },
      include: {
        bills: {
          orderBy: { billedAt: "desc" },
          take: 100,
          include: { branch: { select: { name: true, branchCode: true } } },
        },
        payments: {
          orderBy: { paidAt: "desc" },
          take: 100,
          include: {
            branch: { select: { name: true, branchCode: true } },
            receivedBy: { select: { fullName: true, staffId: true } },
          },
        },
      },
    });

    if (!customer) {
      return NextResponse.json({ error: "Customer not found." }, { status: 404 });
    }

    // Calculate total kgs taken in the current calendar month
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthlyAgg = await prisma.bill.aggregate({
      where: {
        customerId: customer.id,
        status: { not: "CANCELLED" },
        billedAt: { gte: startOfMonth },
      },
      _sum: { totalWeightKg: true },
    });
    const monthlyWeightKg = Number(monthlyAgg._sum.totalWeightKg || 0);

    const canSeeFullMobile =
      session.role === "ADMIN" || session.role === "ACCOUNTS_MANAGER";
    const plainMobile = safeDecrypt(customer.mobileEncrypted);
    const plainWhatsapp = customer.whatsappEncrypted
      ? safeDecrypt(customer.whatsappEncrypted)
      : plainMobile;

    return NextResponse.json({
      role: session.role,
      monthlyWeightKg,
      customer: {
        id: customer.id,
        uniqueCustomerId: customer.uniqueCustomerId,
        name: customer.name,
        place: customer.place,
        category: customer.category,
        profilePictureUrl: customer.profilePictureUrl,
        mobileRaw: canSeeFullMobile ? plainMobile : "",
        whatsappRaw: canSeeFullMobile ? plainWhatsapp : "",
        mobileDisplay: canSeeFullMobile ? plainMobile : maskMobile(plainMobile),
        whatsappDisplay: canSeeFullMobile
          ? plainWhatsapp
          : maskMobile(plainWhatsapp),
        currentBalance: Number(customer.currentBalance),
        isVerifiedProfile: customer.isVerifiedProfile,
        createdAt: customer.createdAt,
      },
      bills: customer.bills.map((b) => ({
        ...b,
        paperPrice: b.paperPrice !== null ? Number(b.paperPrice) : null,
        discountAmount: Number(b.discountAmount),
        billingPrice: b.billingPrice !== null ? Number(b.billingPrice) : null,
        totalWeightKg: Number(b.totalWeightKg),
        averageWeightKg: Number(b.averageWeightKg),
        labourRateApplied: Number(b.labourRateApplied),
        labourCharge: Number(b.labourCharge),
        birdAmount: Number(b.birdAmount),
        totalBillAmount: Number(b.totalBillAmount),
        previousBalance: Number(b.previousBalance),
        amountPaidNow: Number(b.amountPaidNow),
        closingTotalDue: Number(b.closingTotalDue),
      })),
      payments: customer.payments.map((p) => ({
        ...p,
        mode: p.method,
        recordedBy: p.receivedBy,
        amountPaid: Number(p.totalPaid),
        totalPaid: Number(p.totalPaid),
        cashAmount: Number(p.cashAmount),
        bankAmount: Number(p.bankAmount),
      })),
    });
  } catch (err) {
    console.error("GET /api/customers/[id] error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load customer ledger." },
      { status: 500 }
    );
  }
}

// ADMIN ONLY: Edit personal details or manually adjust Pending Balance
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession();
    if (!session || session.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Only Admin can edit customer profile details or manually adjust balances." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const body = await req.json();

    const existing = await prisma.customer.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Customer not found." }, { status: 404 });
    }

    const updateData: Record<string, unknown> = {};

    if (body.name !== undefined && String(body.name).trim()) {
      updateData.name = String(body.name).trim();
    }
    if (body.place !== undefined && String(body.place).trim()) {
      updateData.place = String(body.place).trim();
    }
    if (
      body.category !== undefined &&
      ["WHOLESALE_TRADER", "LOCAL_SHOP", "WALK_IN"].includes(body.category)
    ) {
      updateData.category = body.category;
    }
    if (body.uniqueCustomerId !== undefined && String(body.uniqueCustomerId).trim()) {
      updateData.uniqueCustomerId = String(body.uniqueCustomerId).trim().toUpperCase();
    }
    if (body.mobile !== undefined && String(body.mobile).trim()) {
      const normalized = normalizeIndianMobile(String(body.mobile).trim());
      updateData.mobileEncrypted = encryptMobile(normalized);
      updateData.mobileHash = hashMobile(normalized);
    }
    if (body.whatsapp !== undefined && String(body.whatsapp).trim()) {
      const normalizedWa = normalizeIndianMobile(String(body.whatsapp).trim());
      updateData.whatsappEncrypted = encryptMobile(normalizedWa);
    }
    if (body.currentBalance !== undefined && !isNaN(Number(body.currentBalance))) {
      updateData.currentBalance = Number(Number(body.currentBalance).toFixed(2));
    }

    const updated = await prisma.customer.update({
      where: { id },
      data: updateData,
    });

    return NextResponse.json({ success: true, customer: updated });
  } catch (err) {
    console.error("PATCH /api/customers/[id] error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update customer." },
      { status: 500 }
    );
  }
}

// ADMIN ONLY: Delete a bill, a payment, or the entire customer profile
export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession();
    if (!session || session.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Only Admin can delete customer records, bills, or payments." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const { searchParams } = new URL(req.url);
    const target = searchParams.get("target") || "CUSTOMER";
    const itemId = searchParams.get("itemId");

    if (target === "BILL" && itemId) {
      await prisma.$transaction(async (tx) => {
        const bill = await tx.bill.findUnique({ where: { id: itemId } });
        if (!bill || bill.customerId !== id) {
          throw new Error("Bill not found for this customer.");
        }

        // Reverse the unpaid portion of this bill from customer's balance
        const netImpact = Number(bill.totalBillAmount) - Number(bill.amountPaidNow);
        await tx.paymentLog.deleteMany({ where: { billId: itemId } });
        await tx.bill.delete({ where: { id: itemId } });

        await tx.customer.update({
          where: { id },
          data: {
            currentBalance: { decrement: netImpact },
          },
        });
      });

      return NextResponse.json({ success: true });
    }

    if (target === "PAYMENT" && itemId) {
      await prisma.$transaction(async (tx) => {
        const payment = await tx.paymentLog.findUnique({ where: { id: itemId } });
        if (!payment || payment.customerId !== id) {
          throw new Error("Payment record not found.");
        }

        const paidAmt = Number(payment.totalPaid);
        await tx.paymentLog.delete({ where: { id: itemId } });

        // Restore the paid amount back to customer's pending balance
        await tx.customer.update({
          where: { id },
          data: {
            currentBalance: { increment: paidAmt },
          },
        });
      });

      return NextResponse.json({ success: true });
    }

    // Delete entire customer profile (only if no bills/payments remain or cascade)
    await prisma.$transaction(async (tx) => {
      await tx.paymentLog.deleteMany({ where: { customerId: id } });
      await tx.bill.deleteMany({ where: { customerId: id } });
      await tx.customer.delete({ where: { id } });
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("DELETE /api/customers/[id] error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete record." },
      { status: 500 }
    );
  }
}