import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { getServerSession } from "@/lib/security/session";
import { getSupabaseAdmin, PAYMENT_PROOFS_BUCKET } from "@/lib/storage/supabase";

export async function GET(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const staffUser = await prisma.user.findUnique({ where: { id: session.userId } });
  if (session.role === "BILLING_SUPERVISOR" && !staffUser?.canSeeSensitiveData) {
    return NextResponse.json({ payments: [] });
  }

  const { searchParams } = new URL(req.url);
  const customerId = searchParams.get("customerId");

  const payments = await prisma.paymentLog.findMany({
    where: {
      ...(customerId ? { customerId } : {}),
      ...(session.role === "ACCOUNTS_MANAGER"
        ? { customer: { hideFromAccounts: false } }
        : {}),
    },
    orderBy: { paidAt: "desc" },
    take: 50,
    include: {
      customer: { select: { id: true, uniqueCustomerId: true, name: true, place: true } },
      branch: { select: { name: true, branchCode: true } },
      receivedBy: { select: { fullName: true, staffId: true } },
    },
  });

  return NextResponse.json({
    payments: payments.map((p) => ({
      ...p,
      mode: p.method,
      recordedBy: p.receivedBy,
      amountPaid: Number(p.totalPaid),
      totalPaid: Number(p.totalPaid),
      cashAmount: Number(p.cashAmount),
      bankAmount: Number(p.bankAmount),
    })),
  });
}

export async function POST(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const staffUser = await prisma.user.findUnique({ where: { id: session.userId } });
  if (!staffUser || !staffUser.isActive) {
    return NextResponse.json({ error: "Staff account inactive." }, { status: 403 });
  }

  // Accounts Manager is read-only unless Admin granted write override
  if (session.role === "ACCOUNTS_MANAGER" && !staffUser.canEditConfirmed) {
    return NextResponse.json(
      { error: "Accounts Manager has read-only access and cannot record payments." },
      { status: 403 }
    );
  }

  try {
    const formData = await req.formData();
    const customerId = String(formData.get("customerId") || "").trim();
    const billId = formData.get("billId") ? String(formData.get("billId")).trim() : null;
    const amountPaid = Number(formData.get("amountPaid"));
    const rawMode = String(formData.get("mode") || "CASH").trim();
    const paidAtRaw = String(formData.get("paidAt") || "").trim();
    const referenceNo = formData.get("referenceNo")
      ? String(formData.get("referenceNo")).trim()
      : null;
    const notes = formData.get("notes") ? String(formData.get("notes")).trim() : null;
    const proofFile = formData.get("proofFile") as File | null;

    if (!customerId) {
      return NextResponse.json({ error: "Customer is required." }, { status: 400 });
    }
    if (Number.isNaN(amountPaid) || amountPaid <= 0) {
      return NextResponse.json(
        { error: "Payment amount must be greater than 0." },
        { status: 400 }
      );
    }

    // Supervisor must attach a proof image for random-day payment entries
    if (session.role === "BILLING_SUPERVISOR" && (!proofFile || proofFile.size === 0)) {
      return NextResponse.json(
        { error: "Supervisor must attach a payment proof image." },
        { status: 400 }
      );
    }

    let branchId =
      staffUser.assignedBranchIds[0] ||
      staffUser.branchId ||
      (formData.get("branchId") ? String(formData.get("branchId")).trim() : null);

    if (!branchId) {
      const defaultBranch = await prisma.branch.findFirst({ orderBy: { createdAt: "asc" } });
      branchId = defaultBranch?.id || null;
    }
    if (!branchId) {
      return NextResponse.json({ error: "No branch configured in system." }, { status: 400 });
    }

    const customer = await prisma.customer.findUnique({ where: { id: customerId } });
    if (!customer) {
      return NextResponse.json({ error: "Customer not found." }, { status: 404 });
    }

    let proofImageUrl: string | null = null;
    if (proofFile && proofFile.size > 0) {
      const supabase = getSupabaseAdmin();
      const ext = proofFile.name.split(".").pop() || "jpg";
      const filePath = `${customer.uniqueCustomerId}/${Date.now()}.${ext}`;
      const arrayBuffer = await proofFile.arrayBuffer();

      const { error: uploadError } = await supabase.storage
        .from(PAYMENT_PROOFS_BUCKET)
        .upload(filePath, Buffer.from(arrayBuffer), {
          contentType: proofFile.type || "image/jpeg",
          upsert: false,
        });

      if (uploadError) {
        console.error("Proof upload error:", uploadError);
        return NextResponse.json(
          { error: "Failed to upload payment proof image." },
          { status: 500 }
        );
      }

      const { data: signedData } = await supabase.storage
        .from(PAYMENT_PROOFS_BUCKET)
        .createSignedUrl(filePath, 60 * 60 * 24 * 365 * 5);

      proofImageUrl = signedData?.signedUrl || filePath;
    }

    const isCash = rawMode === "CASH";
    const method: "CASH" | "BANK_UPI" = isCash ? "CASH" : "BANK_UPI";
    const cashAmount = isCash ? amountPaid : 0;
    const bankAmount = isCash ? 0 : amountPaid;
    const formattedRef =
      !isCash && rawMode !== "BANK_UPI"
        ? [rawMode, referenceNo].filter(Boolean).join(" - ") || null
        : referenceNo;

    let parsedPaidAt: Date | undefined;
    if (paidAtRaw) {
      const d = new Date(paidAtRaw);
      if (!Number.isNaN(d.getTime())) {
        parsedPaidAt = d;
      }
    }

    const balanceBefore = Number(customer.currentBalance);
    const balanceAfter = Math.round((balanceBefore - amountPaid + Number.EPSILON) * 100) / 100;

    const count = await prisma.paymentLog.count();
    const receiptNumber = `RCPT-${new Date().getFullYear()}-${String(count + 1).padStart(
      5,
      "0"
    )}`;

    const payment = await prisma.$transaction(async (tx) => {
      const created = await tx.paymentLog.create({
        data: {
          receiptNumber,
          customerId,
          ...(billId ? { billId } : {}),
          branchId: branchId!,
          receivedById: session.userId,
          totalPaid: amountPaid,
          cashAmount,
          bankAmount,
          method,
          referenceNo: formattedRef,
          proofImageUrl,
          notes,
          ...(parsedPaidAt ? { paidAt: parsedPaidAt } : {}),
        },
      });

      await tx.customer.update({
        where: { id: customerId },
        data: { currentBalance: balanceAfter },
      });

      return created;
    });

    return NextResponse.json(
      {
        success: true,
        payment: {
          ...payment,
          mode: payment.method,
          amountPaid: Number(payment.totalPaid),
          totalPaid: Number(payment.totalPaid),
          cashAmount: Number(payment.cashAmount),
          bankAmount: Number(payment.bankAmount),
          balanceBefore,
          balanceAfter,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create payment error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to record payment." },
      { status: 500 }
    );
  }
}