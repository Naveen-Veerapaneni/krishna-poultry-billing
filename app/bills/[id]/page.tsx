"use client";

import { use, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";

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
  finalizedAt: string | null;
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

const LOGO_STORAGE_KEY = "kpf_custom_bill_logo_v1";
const ROWS_PER_COLUMN_BLOCK = 15;
const MAX_COLUMN_BLOCKS = 4;

export default function BillReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const searchParams = useSearchParams();

  const invoiceRef = useRef<HTMLDivElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const autoActionDone = useRef(false);

  const [bill, setBill] = useState<BillDetail | null>(null);
  const [whatsappUrl, setWhatsappUrl] = useState<string | null>(null);
  const [customLogo, setCustomLogo] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [statusNotice, setStatusNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      const savedLogo = localStorage.getItem(LOGO_STORAGE_KEY);
      if (savedLogo) setCustomLogo(savedLogo);
    } catch {
      // ignore storage access issues
    }
  }, []);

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

  function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      setCustomLogo(dataUrl);
      try {
        localStorage.setItem(LOGO_STORAGE_KEY, dataUrl);
      } catch {
        // ignore quota errors
      }
    };
    reader.readAsDataURL(file);
  }

  function handleRemoveLogo() {
    setCustomLogo(null);
    try {
      localStorage.removeItem(LOGO_STORAGE_KEY);
    } catch {
      // ignore
    }
  }

  function buildPdfFileName(b: BillDetail): string {
    const rawName = (b.customer?.name || b.walkInName || "Customer").trim();
    const safeName = rawName.replace(/[\\/:*?"<>|]/g, "");
    const rawBillDate = b.finalizedAt || b.billedAt;
    const dateLabel = new Date(rawBillDate)
      .toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        timeZone: "Asia/Kolkata",
      })
      .replace(/\//g, "-");
    return `${safeName} garu - ${dateLabel}.pdf`;
  }

  async function createPdfBlob(b: BillDetail): Promise<{ blob: Blob; fileName: string } | null> {
    if (!invoiceRef.current) return null;
    const fileName = buildPdfFileName(b);

    const canvas = await html2canvas(invoiceRef.current, {
      scale: 2,
      useCORS: true,
      backgroundColor: "#ffffff",
    });

    const imgData = canvas.toDataURL("image/png");
    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
    });

    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 8;
    const usableWidth = pageWidth - margin * 2;
    const imgHeight = (canvas.height * usableWidth) / canvas.width;

    if (imgHeight <= pageHeight - margin * 2) {
      pdf.addImage(imgData, "PNG", margin, margin, usableWidth, imgHeight);
    } else {
      let heightLeft = imgHeight;
      let position = margin;
      pdf.addImage(imgData, "PNG", margin, position, usableWidth, imgHeight);
      heightLeft -= pageHeight - margin * 2;
      while (heightLeft > 0) {
        position = heightLeft - imgHeight + margin;
        pdf.addPage();
        pdf.addImage(imgData, "PNG", margin, position, usableWidth, imgHeight);
        heightLeft -= pageHeight - margin * 2;
      }
    }

    return { blob: pdf.output("blob"), fileName };
  }

  async function handleDownloadPdf() {
    if (!bill) return;
    setGeneratingPdf(true);
    setStatusNotice("");
    try {
      const result = await createPdfBlob(bill);
      if (!result) return;
      const url = URL.createObjectURL(result.blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = result.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setStatusNotice(`Downloaded "${result.fileName}"`);
    } catch {
      setError("Could not generate PDF. You can still use Print / Save PDF.");
    } finally {
      setGeneratingPdf(false);
    }
  }

  async function handleSendPdfOnWhatsApp() {
    if (!bill) return;
    setGeneratingPdf(true);
    setStatusNotice("");
    try {
      const result = await createPdfBlob(bill);
      if (!result) return;

      const pdfFile = new File([result.blob], result.fileName, {
        type: "application/pdf",
      });

      // Extract clean WhatsApp chat link without long text receipt
      const cleanChatUrl = whatsappUrl ? whatsappUrl.split("?")[0] : null;

      // 1. Mobile / Web Share Level 2 browsers: directly attaches the PDF file to WhatsApp
      if (
        typeof navigator !== "undefined" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [pdfFile] })
      ) {
        await navigator.share({
          files: [pdfFile],
          title: result.fileName.replace(/\.pdf$/i, ""),
        });
        setGeneratingPdf(false);
        return;
      }

      // 2. Desktop fallback: downloads "<Name> garu - <Billing Date>.pdf" and opens customer's WhatsApp chat directly
      const url = URL.createObjectURL(result.blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = result.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      if (cleanChatUrl) {
        window.open(cleanChatUrl, "_blank", "noopener,noreferrer");
        setStatusNotice(
          `PDF "${result.fileName}" downloaded and customer's WhatsApp chat opened — attach the downloaded PDF directly.`
        );
      } else {
        setStatusNotice(`PDF "${result.fileName}" downloaded.`);
      }
    } catch {
      setError("Failed to prepare WhatsApp PDF.");
    } finally {
      setGeneratingPdf(false);
    }
  }

  useEffect(() => {
    if (!bill || autoActionDone.current) return;
    autoActionDone.current = true;

    const shouldPrint = searchParams.get("print") === "1";
    const shouldWhatsapp = searchParams.get("whatsapp") === "1";

    if (shouldPrint) {
      setTimeout(() => window.print(), 400);
    } else if (shouldWhatsapp) {
      setTimeout(() => {
        handleSendPdfOnWhatsApp();
      }, 500);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bill, searchParams]);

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

  const billedDateObj = new Date(bill.billedAt);
  const formattedDate = billedDateObj.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
  const formattedTimeIn = billedDateObj.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  });
  const billingDateObj = new Date(bill.finalizedAt || bill.billedAt);
  const formattedBillingDate = billingDateObj.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });

  // Dynamic compact matrix: up to 4 side-by-side column blocks, up to 15 rows per block.
  // Only creates the exact number of column blocks and rows needed for entered items.
  const items = bill.weighItems || [];
  const totalItems = items.length;
  const activeBlocksCount = Math.min(
    MAX_COLUMN_BLOCKS,
    Math.max(1, Math.ceil(totalItems / ROWS_PER_COLUMN_BLOCK))
  );
  const rowCount =
    totalItems <= ROWS_PER_COLUMN_BLOCK
      ? totalItems
      : Math.min(ROWS_PER_COLUMN_BLOCK, Math.ceil(totalItems / activeBlocksCount));

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-8 px-4 print:bg-white print:text-black print:py-0 print:px-0">
      {/* Top Action Bar (Hidden on Print) */}
      <div className="max-w-4xl mx-auto mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-2">
          <button
            onClick={() => router.push("/billing/new")}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-medium text-white cursor-pointer"
          >
            + New Bill
          </button>
          <button
            onClick={() => router.push("/dashboard")}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-medium text-slate-300 cursor-pointer"
          >
            Dashboard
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

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Logo Picker Controls */}
          <input
            ref={logoInputRef}
            type="file"
            accept="image/*"
            onChange={handleLogoUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => logoInputRef.current?.click()}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
          >
            {customLogo ? "Change Logo" : "+ Add Logo"}
          </button>
          {customLogo && (
            <button
              type="button"
              onClick={handleRemoveLogo}
              className="px-2.5 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-xs font-semibold text-red-300 cursor-pointer"
            >
              Remove Logo
            </button>
          )}

          <button
            type="button"
            disabled={generatingPdf}
            onClick={handleDownloadPdf}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-semibold text-xs cursor-pointer"
          >
            {generatingPdf ? "Preparing..." : "Download PDF"}
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer"
          >
            Print Bill
          </button>

          {whatsappUrl ? (
            <button
              type="button"
              disabled={generatingPdf}
              onClick={handleSendPdfOnWhatsApp}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm cursor-pointer"
            >
              {generatingPdf ? "Sending PDF..." : "Send PDF on WhatsApp"}
            </button>
          ) : (
            <span className="text-xs text-slate-500">No WhatsApp mobile on file</span>
          )}
        </div>
      </div>

      {statusNotice && (
        <div className="max-w-4xl mx-auto mb-4 p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs print:hidden">
          {statusNotice}
        </div>
      )}

      {/* PRINTABLE FORMAL INVOICE SHEET */}
      <div
        ref={invoiceRef}
        className="max-w-4xl mx-auto bg-white text-slate-950 rounded-2xl shadow-xl p-6 sm:p-8 print:shadow-none print:rounded-none print:p-4 space-y-4 border border-slate-300 print:border-none"
      >
        {/* Centered Header with Top-Right Custom Logo */}
        <div className="relative border-b-2 border-slate-900 pb-3 min-h-[64px] flex items-center justify-center">
          <div className="text-center px-24">
            <h1 className="text-2xl sm:text-3xl font-black tracking-wide uppercase text-slate-950">
              KRISHNA POULTRY FARMS
            </h1>
            <p className="text-xs font-semibold text-slate-700 mt-0.5">
              {bill.branch.name} ({bill.branch.branchCode}) &bull; {bill.branch.place}
              {bill.branch.contactNo ? ` • Ph: ${bill.branch.contactNo}` : ""}
            </p>
            <p className="text-[11px] font-mono font-bold text-slate-800 mt-0.5">
              Bill No: {bill.billNumber}
              {bill.shedNumber ? ` • Farm: ${bill.shedNumber}` : ""}
            </p>
          </div>

          {/* Top-Right Logo Slot */}
          {customLogo && (
            <div className="absolute right-0 top-0 flex items-center justify-end">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={customLogo}
                alt="Farm Logo"
                className="h-14 w-auto max-w-[110px] object-contain"
              />
            </div>
          )}
        </div>

        {/* Customer & Rate Details Formal Table */}
        <table className="w-full text-xs border-collapse border border-slate-400">
          <tbody>
            <tr>
              <td className="border border-slate-400 px-3 py-1.5 bg-slate-100 font-bold w-32">
                Name
              </td>
              <td className="border border-slate-400 px-3 py-1.5 font-bold text-sm">
                {buyerName}
              </td>
              <td className="border border-slate-400 px-3 py-1.5 bg-slate-100 font-bold w-32">
                Place
              </td>
              <td className="border border-slate-400 px-3 py-1.5 font-semibold">
                {buyerPlace}
              </td>
            </tr>
            <tr>
              <td className="border border-slate-400 px-3 py-1.5 bg-slate-100 font-bold">
                Date
              </td>
              <td className="border border-slate-400 px-3 py-1.5 font-semibold">
                {formattedDate}
              </td>
              <td className="border border-slate-400 px-3 py-1.5 bg-slate-100 font-bold">
                Billing Date
              </td>
              <td className="border border-slate-400 px-3 py-1.5 font-semibold">
                {formattedBillingDate}
              </td>
            </tr>
            <tr>
              <td className="border border-slate-400 px-3 py-1.5 bg-slate-100 font-bold">
                Time In
              </td>
              <td className="border border-slate-400 px-3 py-1.5 font-semibold">
                {formattedTimeIn}
              </td>
              <td className="border border-slate-400 px-3 py-1.5 bg-slate-100 font-bold">
                Vehicle Number
              </td>
              <td className="border border-slate-400 px-3 py-1.5 font-semibold">
                {bill.vehicleNumber || "—"}
              </td>
            </tr>
            <tr>
              <td className="border border-slate-400 px-3 py-1.5 bg-slate-100 font-bold">
                Paper Price
              </td>
              <td className="border border-slate-400 px-3 py-1.5 font-semibold">
                {bill.paperPrice !== null ? `₹${bill.paperPrice.toFixed(2)}` : "Pending"}
              </td>
              <td className="border border-slate-400 px-3 py-1.5 bg-slate-100 font-bold">
                Discount Price
              </td>
              <td className="border border-slate-400 px-3 py-1.5 font-semibold">
                ₹{bill.discountAmount.toFixed(2)}
              </td>
            </tr>
            <tr>
              <td className="border border-slate-400 px-3 py-1.5 bg-slate-100 font-bold">
                Billing Price
              </td>
              <td className="border border-slate-400 px-3 py-1.5 font-extrabold">
                {bill.billingPrice !== null
                  ? `₹${bill.billingPrice.toFixed(2)} / kg`
                  : "Pending"}
              </td>
              <td className="border border-slate-400 px-3 py-1.5 bg-slate-100 font-bold">
                Bill Writer
              </td>
              <td className="border border-slate-400 px-3 py-1.5 font-semibold">
                {bill.supervisor.fullName}
              </td>
            </tr>
          </tbody>
        </table>

        {/* Dynamic Compact Multi-Column Weight Matrix (No title, no #, only entered rows) */}
        {totalItems > 0 && (
          <div>
            <table className="w-full text-[11px] border-collapse border border-slate-400">
              <thead className="bg-slate-100 text-slate-900 uppercase">
                <tr>
                  {Array.from({ length: activeBlocksCount }).map((_, colBlockIdx) => (
                    <FragmentHeaders key={colBlockIdx} />
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: rowCount }).map((_, rowIdx) => (
                  <tr key={rowIdx}>
                    {Array.from({ length: activeBlocksCount }).map((_, colBlockIdx) => {
                      const itemIndex = colBlockIdx * rowCount + rowIdx;
                      const item = items[itemIndex];

                      if (!item) {
                        return (
                          <FragmentEmptyCells key={colBlockIdx} />
                        );
                      }

                      return (
                        <FragmentItemCells key={colBlockIdx} item={item} />
                      );
                    })}
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-100 font-bold text-xs">
                <tr>
                  <td
                    colSpan={activeBlocksCount * 3}
                    className="border border-slate-400 px-3 py-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <span>Total Weight: {bill.totalWeightKg.toFixed(2)} kg</span>
                      <span>Total Birds: {bill.totalBirds}</span>
                      <span>Avg Weight: {bill.averageWeightKg.toFixed(3)} kg/bird</span>
                    </div>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {/* Bill Amount & Pending Balance Summary (No Labour Charge) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <div className="border border-slate-400 p-3.5 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-700 font-medium">Total Weight:</span>
              <span className="font-bold">{bill.totalWeightKg.toFixed(2)} kg</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-700 font-medium">Billing Rate:</span>
              <span className="font-bold">
                {bill.billingPrice !== null
                  ? `₹${bill.billingPrice.toFixed(2)} / kg`
                  : "Pending"}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-300 pt-2 text-sm font-black">
              <span>Today&apos;s Bill Amount:</span>
              <span>₹{bill.totalBillAmount.toFixed(2)}</span>
            </div>
          </div>

          <div className="border border-slate-900 p-3.5 space-y-1.5 text-xs bg-slate-50">
            <div className="flex justify-between">
              <span className="text-slate-700 font-medium">Previous Balance:</span>
              <span className="font-bold">₹{bill.previousBalance.toFixed(2)}</span>
            </div>
            <div className="flex justify-between font-bold">
              <span>Total Due:</span>
              <span>
                ₹{(bill.totalBillAmount + bill.previousBalance).toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between text-emerald-800 font-bold">
              <span>Amount Paid Now:</span>
              <span>- ₹{bill.amountPaidNow.toFixed(2)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-400 pt-2 text-base font-black text-slate-950">
              <span>Pending Balance:</span>
              <span>₹{bill.closingTotalDue.toFixed(2)}</span>
            </div>
          </div>
        </div>

        {/* Signatures */}
        <div className="grid grid-cols-2 gap-10 pt-10 text-xs text-slate-800">
          <div className="border-t border-slate-500 pt-1.5 text-center font-semibold">
            Customer Signature
          </div>
          <div className="border-t border-slate-900 pt-1.5 text-center font-bold">
            For KRISHNA POULTRY FARMS (Stamp &amp; Sign)
          </div>
        </div>
      </div>
    </div>
  );
}

function FragmentHeaders() {
  return (
    <>
      <th className="border border-slate-400 px-1.5 py-1.5 text-center w-10">
        S.No
      </th>
      <th className="border border-slate-400 px-1.5 py-1.5 text-right">
        Weight
      </th>
      <th className="border border-slate-400 px-1.5 py-1.5 text-right w-12 border-r-2 border-r-slate-700">
        Birds
      </th>
    </>
  );
}

function FragmentItemCells({ item }: { item: WeighItem }) {
  return (
    <>
      <td className="border border-slate-400 px-1.5 py-1 text-center font-mono">
        {item.serialNo}
      </td>
      <td className="border border-slate-400 px-1.5 py-1 text-right font-semibold">
        {item.weightKg.toFixed(2)}
      </td>
      <td className="border border-slate-400 px-1.5 py-1 text-right border-r-2 border-r-slate-700">
        {item.birdsCount ?? 0}
      </td>
    </>
  );
}

function FragmentEmptyCells() {
  return (
    <>
      <td className="border border-slate-400 px-1.5 py-1 text-center text-slate-300">
        &nbsp;
      </td>
      <td className="border border-slate-400 px-1.5 py-1 text-right text-slate-300">
        &nbsp;
      </td>
      <td className="border border-slate-400 px-1.5 py-1 text-right border-r-2 border-r-slate-700 text-slate-300">
        &nbsp;
      </td>
    </>
  );
}