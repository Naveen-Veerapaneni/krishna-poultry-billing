"use client";

import { use, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

interface WeighItem {
  id: string;
  serialNo: number;
  weightKg: number;
  birdsCount: number | null;
}

interface BillDetail {
  id: string;
  billNumber: string;
  status: string;
  billedAt: string;
  vehicleNumber: string | null;
  shedNumber: string | null;
  batchNumber: string | null;
  paperPrice: number | null;
  discountAmount: number;
  billingPrice: number | null;
  totalWeightKg: number;
  totalBirds: number;
  averageWeightKg: number;
  labourCharge: number;
  birdAmount: number;
  totalBillAmount: number;
  previousBalance: number;
  amountPaidNow: number;
  closingTotalDue: number;
  walkInName: string | null;
  walkInPlace: string | null;
  customer: {
    id: string;
    uniqueCustomerId: string;
    name: string;
    place: string;
  } | null;
  branch: {
    name: string;
    branchCode: string;
    place: string;
    contactNo: string | null;
  };
  supervisor: {
    fullName: string;
    staffId: string;
  };
  weighItems: WeighItem[];
}

export default function BillReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const searchParams = useSearchParams();

  const [bill, setBill] = useState<BillDetail | null>(null);
  const [whatsappUrl, setWhatsappUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const autoActionDone = useRef(false);

  useEffect(() => {
    async function loadBill() {
      try {
        const res = await fetch(`/api/bills/${id}`);
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Bill not found.");
        } else {
          setBill(data.bill);
          setWhatsappUrl(data.whatsappUrl || null);
        }
      } catch {
        setError("Network error while loading bill.");
      } finally {
        setLoading(false);
      }
    }
    loadBill();
  }, [id]);

  useEffect(() => {
    if (!bill || autoActionDone.current) return;
    autoActionDone.current = true;

    const shouldPrint = searchParams.get("print") === "1";
    const shouldWhatsapp = searchParams.get("whatsapp") === "1";

    if (shouldPrint) {
      setTimeout(() => window.print(), 400);
    } else if (shouldWhatsapp) {
      setTimeout(() => {
        window.print();
        if (whatsappUrl) {
          window.open(whatsappUrl, "_blank", "noopener,noreferrer");
        }
      }, 400);
    }
  }, [bill, whatsappUrl, searchParams]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center">
        Loading bill slip...
      </div>
    );
  }

  if (!bill) {
    return (
      <div className="min-h-screen bg-slate-950 text-red-400 flex flex-col items-center justify-center gap-4">
        <p>{error || "Bill not found."}</p>
        <button
          onClick={() => router.push("/dashboard")}
          className="px-4 py-2 rounded-xl bg-slate-800 text-white text-sm cursor-pointer"
        >
          Back to Dashboard
        </button>
      </div>
    );
  }

  const buyerName = bill.customer?.name || bill.walkInName || "Walk-in Customer";
  const buyerPlace = bill.customer?.place || bill.walkInPlace || "Local";

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-8 px-4 print:bg-white print:text-black print:py-0 print:px-0">
      {/* Top Action Bar */}
      <div className="max-w-3xl mx-auto mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-2">
          <button
            onClick={() => router.push("/billing/new")}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-medium text-white cursor-pointer"
          >
            + New Bill
          </button>
          {bill.customer && (
            <button
              onClick={() => router.push(`/customers/${bill.customer!.id}`)}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-medium text-amber-400 cursor-pointer"
            >
              Customer Ledger
            </button>
          )}
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => window.print()}
            className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer"
          >
            Print / Save Total PDF
          </button>

          {whatsappUrl ? (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm"
            >
              Send on WhatsApp
            </a>
          ) : (
            <span className="text-xs text-slate-500">No WhatsApp mobile on file</span>
          )}
        </div>
      </div>

      {/* Printable Invoice Sheet */}
      <div className="max-w-3xl mx-auto bg-white text-slate-900 rounded-2xl shadow-xl p-8 print:shadow-none print:rounded-none print:p-6 space-y-6">
        <div className="border-b-2 border-slate-900 pb-4 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black tracking-tight uppercase text-slate-950">
              KRISHNA POULTRY FARMS
            </h1>
            <p className="text-xs text-slate-600 mt-0.5">
              Branch: {bill.branch.name} ({bill.branch.branchCode}) &bull; {bill.branch.place}
              {bill.branch.contactNo ? ` • Ph: ${bill.branch.contactNo}` : ""}
            </p>
          </div>
          <div className="text-right">
            <span className="inline-block px-2.5 py-0.5 rounded bg-slate-900 text-white text-xs font-bold uppercase">
              Weighing &amp; Tax Slip
            </span>
            <p className="font-mono font-bold text-base mt-1">{bill.billNumber}</p>
            <p className="text-xs text-slate-600">
              {new Date(bill.billedAt).toLocaleString("en-IN", {
                timeZone: "Asia/Kolkata",
              })}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
          <div>
            <span className="text-slate-500 block">Customer Name</span>
            <span className="font-bold text-sm text-slate-950">{buyerName}</span>
            {bill.customer && (
              <span className="block font-mono text-[11px] text-slate-600">
                {bill.customer.uniqueCustomerId}
              </span>
            )}
          </div>
          <div>
            <span className="text-slate-500 block">Place</span>
            <span className="font-semibold text-slate-900">{buyerPlace}</span>
          </div>
          <div>
            <span className="text-slate-500 block">Vehicle No</span>
            <span className="font-semibold text-slate-900">
              {bill.vehicleNumber || "—"}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">Shed / Batch</span>
            <span className="font-semibold text-slate-900">
              {bill.shedNumber || "—"} / {bill.batchNumber || "—"}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">Paper Price</span>
            <span className="font-semibold text-slate-900">
              {bill.paperPrice !== null ? `₹${bill.paperPrice.toFixed(2)}` : "Pending"}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">Discount</span>
            <span className="font-semibold text-slate-900">
              ₹{bill.discountAmount.toFixed(2)}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">Billing Price</span>
            <span className="font-bold text-slate-950">
              {bill.billingPrice !== null ? `₹${bill.billingPrice.toFixed(2)} / kg` : "Pending"}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">Bill Writer</span>
            <span className="font-semibold text-slate-900">
              {bill.supervisor.fullName}
            </span>
          </div>
        </div>

        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
            Crate Weighing Entries ({bill.weighItems.length} Entries)
          </h2>
          <table className="w-full text-xs border border-slate-300">
            <thead className="bg-slate-100 text-slate-700 uppercase">
              <tr>
                <th className="border border-slate-300 px-3 py-2 text-left">S.No</th>
                <th className="border border-slate-300 px-3 py-2 text-right">
                  Weight (kgs)
                </th>
                <th className="border border-slate-300 px-3 py-2 text-right">Birds</th>
              </tr>
            </thead>
            <tbody>
              {bill.weighItems.map((item) => (
                <tr key={item.id}>
                  <td className="border border-slate-300 px-3 py-1.5 font-mono">
                    #{item.serialNo}
                  </td>
                  <td className="border border-slate-300 px-3 py-1.5 text-right font-semibold">
                    {item.weightKg.toFixed(2)} kg
                  </td>
                  <td className="border border-slate-300 px-3 py-1.5 text-right">
                    {item.birdsCount ?? 0}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-100 font-bold">
              <tr>
                <td className="border border-slate-300 px-3 py-2">
                  Totals (Avg: {bill.averageWeightKg.toFixed(3)} kg/bird)
                </td>
                <td className="border border-slate-300 px-3 py-2 text-right">
                  {bill.totalWeightKg.toFixed(2)} kg
                </td>
                <td className="border border-slate-300 px-3 py-2 text-right">
                  {bill.totalBirds} birds
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div className="border border-slate-300 rounded-xl p-4 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-600">Bird Amount:</span>
              <span className="font-semibold">₹{bill.birdAmount.toFixed(2)}</span>
            </div>
            {bill.labourCharge > 0 && (
              <div className="flex justify-between">
                <span className="text-slate-600">Labour Charge:</span>
                <span className="font-semibold">₹{bill.labourCharge.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold">
              <span>Today&apos;s Bill Amount:</span>
              <span>₹{bill.totalBillAmount.toFixed(2)}</span>
            </div>
          </div>

          <div className="border border-slate-900 rounded-xl p-4 space-y-2 text-xs bg-slate-50">
            <div className="flex justify-between">
              <span className="text-slate-600">Previous Balance:</span>
              <span className="font-semibold">₹{bill.previousBalance.toFixed(2)}</span>
            </div>
            <div className="flex justify-between font-bold">
              <span>Total Due:</span>
              <span>
                ₹{(bill.totalBillAmount + bill.previousBalance).toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between text-emerald-700 font-semibold">
              <span>Amount Paid Now:</span>
              <span>- ₹{bill.amountPaidNow.toFixed(2)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-300 pt-2 text-base font-black text-slate-950">
              <span>Pending Balance:</span>
              <span>₹{bill.closingTotalDue.toFixed(2)}</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-8 pt-10 text-xs text-slate-700">
          <div className="border-t border-slate-400 pt-2 text-center">
            Customer Signature
          </div>
          <div className="border-t border-slate-900 pt-2 text-center font-bold">
            For KRISHNA POULTRY FARMS (Stamp &amp; Sign)
          </div>
        </div>
      </div>
    </div>
  );
}