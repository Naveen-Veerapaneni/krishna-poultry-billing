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
import { getSupabaseAdmin, PAYMENT_PROOFS_BUCKET } from "@/lib/storage/supabase";

function safeDecrypt(cipherText: string): string {
  try {
    return decryptMobile(cipherText);
  } catch {
    return cipherText;
  }
}

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim();

    const digitsOnly = q.replace(/\D/g, "");
    const possibleMobileHash =
      digitsOnly.length === 10 || (digitsOnly.length === 12 && digitsOnly.startsWith("91"))
        ? hashMobile(normalizeIndianMobile(digitsOnly))
        : null;

    const customers = await prisma.customer.findMany({
      where: q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { place: { contains: q, mode: "insensitive" } },
              { uniqueCustomerId: { contains: q, mode: "insensitive" } },
              ...(possibleMobileHash ? [{ mobileHash: possibleMobileHash }] : []),
            ],
          }
        : {},
      orderBy: { name: "asc" },
      take: 100,
    });

    // Also fetch unlinked walk-in bills so staff can promote walk-ins to full customer profiles
    const walkInBills = await prisma.bill.findMany({
      where: {
        customerId: null,
        walkInName: { not: null },
      },
      orderBy: { billedAt: "desc" },
      take: 30,
      select: {
        id: true,
        billNumber: true,
        walkInName: true,
        walkInPlace: true,
        walkInMobileEnc: true,
        totalWeightKg: true,
        totalBillAmount: true,
        closingTotalDue: true,
        billedAt: true,
      },
    });

    const canSeeFullMobile =
      session.role === "ADMIN" || session.role === "ACCOUNTS_MANAGER";

    return NextResponse.json({
      customers: customers.map((c) => {
        const plainMobile = safeDecrypt(c.mobileEncrypted);
        const plainWhatsapp = c.whatsappEncrypted
          ? safeDecrypt(c.whatsappEncrypted)
          : plainMobile;

        return {
          id: c.id,
          uniqueCustomerId: c.uniqueCustomerId,
          name: c.name,
          place: c.place,
          category: c.category,
          profilePictureUrl: c.profilePictureUrl,
          mobileDisplay: canSeeFullMobile ? plainMobile : maskMobile(plainMobile),
          whatsappDisplay: canSeeFullMobile
            ? plainWhatsapp
            : maskMobile(plainWhatsapp),
          currentBalance: Number(c.currentBalance),
          isVerifiedProfile: c.isVerifiedProfile,
        };
      }),
      walkInBills: walkInBills.map((w) => ({
        id: w.id,
        billNumber: w.billNumber,
        walkInName: w.walkInName,
        walkInPlace: w.walkInPlace || "Walk-in",
        walkInMobile: w.walkInMobileEnc ? safeDecrypt(w.walkInMobileEnc) : "",
        totalWeightKg: Number(w.totalWeightKg),
        totalBillAmount: Number(w.totalBillAmount),
        closingTotalDue: Number(w.closingTotalDue),
        billedAt: w.billedAt,
      })),
    });
  } catch (err) {
    console.error("GET /api/customers error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load customers." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const contentType = req.headers.get("content-type") || "";
    let name = "";
    let place = "";
    let customCustomerId = "";
    let category: "WHOLESALE_TRADER" | "LOCAL_SHOP" | "WALK_IN" = "LOCAL_SHOP";
    let mobileRaw = "";
    let whatsappRaw = "";
    let openingBalance = 0;
    let linkWalkInBillId = "";
    let photoFile: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      name = String(formData.get("name") || "").trim();
      place = String(formData.get("place") || "").trim();
      customCustomerId = String(formData.get("uniqueCustomerId") || "").trim().toUpperCase();
      const rawCat = String(formData.get("category") || "LOCAL_SHOP").trim();
      if (["WHOLESALE_TRADER", "LOCAL_SHOP", "WALK_IN"].includes(rawCat)) {
        category = rawCat as "WHOLESALE_TRADER" | "LOCAL_SHOP" | "WALK_IN";
      }
      mobileRaw = String(formData.get("mobile") || "").trim();
      whatsappRaw = String(formData.get("whatsapp") || "").trim();
      openingBalance = parseFloat(String(formData.get("openingBalance") || "0")) || 0;
      linkWalkInBillId = String(formData.get("linkWalkInBillId") || "").trim();
      photoFile = formData.get("profilePhoto") as File | null;
    } else {
      const body = await req.json();
      name = String(body.name || "").trim();
      place = String(body.place || "").trim();
      customCustomerId = String(body.uniqueCustomerId || "").trim().toUpperCase();
      if (["WHOLESALE_TRADER", "LOCAL_SHOP", "WALK_IN"].includes(body.category)) {
        category = body.category;
      }
      mobileRaw = String(body.mobile || "").trim();
      whatsappRaw = String(body.whatsapp || "").trim();
      openingBalance = parseFloat(String(body.openingBalance || "0")) || 0;
      linkWalkInBillId = String(body.linkWalkInBillId || "").trim();
    }

    if (!name || !place || !mobileRaw) {
      return NextResponse.json(
        { error: "Name, Place, and Mobile Number are required." },
        { status: 400 }
      );
    }

    const normalizedMobile = normalizeIndianMobile(mobileRaw);
    const mobileHashValue = hashMobile(normalizedMobile);

    // Prevent duplicate customer by mobile number
    const existingByMobile = await prisma.customer.findUnique({
      where: { mobileHash: mobileHashValue },
    });
    if (existingByMobile) {
      return NextResponse.json(
        {
          error: `Duplicate prevented: Customer "${existingByMobile.name}" (${existingByMobile.uniqueCustomerId}) already uses this mobile number.`,
        },
        { status: 409 }
      );
    }

    // Generate or validate Customer ID
    let uniqueCustomerId = customCustomerId;
    if (!uniqueCustomerId) {
      const count = await prisma.customer.count();
      uniqueCustomerId = `KPF-CUST-${String(count + 1).padStart(4, "0")}`;
    }

    const existingById = await prisma.customer.findUnique({
      where: { uniqueCustomerId },
    });
    if (existingById) {
      return NextResponse.json(
        { error: `Customer ID "${uniqueCustomerId}" already exists.` },
        { status: 409 }
      );
    }

    // Upload optional profile photo to Supabase Storage
    let profilePictureUrl: string | null = null;
    if (photoFile && photoFile.size > 0) {
      const supabase = getSupabaseAdmin();
      const ext = photoFile.name.split(".").pop() || "jpg";
      const filePath = `profiles/${uniqueCustomerId}-${Date.now()}.${ext}`;
      const arrayBuffer = await photoFile.arrayBuffer();

      const { error: uploadError } = await supabase.storage
        .from(PAYMENT_PROOFS_BUCKET)
        .upload(filePath, Buffer.from(arrayBuffer), {
          contentType: photoFile.type || "image/jpeg",
          upsert: false,
        });

      if (!uploadError) {
        const { data: signedData } = await supabase.storage
          .from(PAYMENT_PROOFS_BUCKET)
          .createSignedUrl(filePath, 60 * 60 * 24 * 365 * 5);
        profilePictureUrl = signedData?.signedUrl || filePath;
      }
    }

    const mobileEncrypted = encryptMobile(normalizedMobile);
    const whatsappEncrypted = whatsappRaw
      ? encryptMobile(normalizeIndianMobile(whatsappRaw))
      : mobileEncrypted;

    const createdCustomer = await prisma.$transaction(async (tx) => {
      let startingBalance = openingBalance;

      // If converting a walk-in bill, add its unpaid closing due if openingBalance wasn't manually set
      let walkInBill = null;
      if (linkWalkInBillId) {
        walkInBill = await tx.bill.findUnique({ where: { id: linkWalkInBillId } });
        if (walkInBill && !walkInBill.customerId && startingBalance === 0) {
          startingBalance = Number(walkInBill.closingTotalDue);
        }
      }

      const customer = await tx.customer.create({
        data: {
          uniqueCustomerId,
          name,
          place,
          category,
          profilePictureUrl,
          mobileEncrypted,
          mobileHash: mobileHashValue,
          whatsappEncrypted,
          currentBalance: startingBalance,
          isVerifiedProfile: true,
        },
      });

      // Link the walk-in bill (and any other walk-in bills with the same encrypted mobile) to this profile
      if (walkInBill) {
        await tx.bill.update({
          where: { id: walkInBill.id },
          data: {
            customerId: customer.id,
            walkInName: null,
            walkInPlace: null,
            walkInMobileEnc: null,
          },
        });
      }

      return customer;
    });

    return NextResponse.json({ success: true, customer: createdCustomer }, { status: 201 });
  } catch (err) {
    console.error("POST /api/customers error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to register customer." },
      { status: 500 }
    );
  }
}