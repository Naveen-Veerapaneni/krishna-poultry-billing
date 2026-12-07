"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

interface CustomerInfo {
  id: string;
  uniqueCustomerId: string;
  name: string;
  place: string;
  category: "WHOLESALE_TRADER" | "LOCAL_SHOP" | "WALK_IN";
  profilePictureUrl: string | null;
  mobileRaw: string;
  whatsappRaw: string;
  mobileDisplay: string;
  whatsappDisplay: string;
  currentBalance: number | null;
  isVerifiedProfile: boolean;
}

interface BillHistoryRow {
  id: string;
  billNumber: string;
  status: string;
  billedAt: string;
  totalBirds: number;
  totalWeightKg: number;
  billingPrice: number | null;
  totalBillAmount: number | null;
  amountPaidNow: number | null;
  closingTotalDue: number | null;
}

interface PaymentHistoryRow {
  id: string;
  receiptNumber: string;
  paidAt: string;
  amountPaid: number;
  mode: string;
  referenceNo: string | null;
  proofImageUrl: string | null;
  notes: string | null;
  recordedBy: { fullName: string; staffId: string };
}

export default function CustomerLedgerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const [role, setRole] = useState("");
  const [canDecrypt, setCanDecrypt] = useState(false);
  const [canWriteOverride, setCanWriteOverride] = useState(false);
  const [monthlyWeightKg, setMonthlyWeightKg] = useState<number | null>(null);
  const [customer, setCustomer] = useState<CustomerInfo | null>(null);
  const [bills, setBills] = useState<BillHistoryRow[]>([]);
  const [payments, setPayments] = useState<PaymentHistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Admin Edit Profile & Balance State
  const [editingProfile, setEditingProfile] = useState(false);
  const [editName, setEditName] = useState("");
  const [editPlace, setEditPlace] = useState("");
  const [editMobile, setEditMobile] = useState("");
  const [editWhatsapp, setEditWhatsapp] = useState("");
  const [editBalance, setEditBalance] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Random-Day Payment Entry State
  const [paidAtDate, setPaidAtDate] = useState(
    () => new Date().toISOString().split("T")[0]
  );
  const [amountPaid, setAmountPaid] = useState("");
  const [mode, setMode] = useState<"CASH" | "BANK_UPI">("CASH");
  const [referenceNo, setReferenceNo] = useState("");
  const [notes, setNotes] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [submittingPayment, setSubmittingPayment] = useState(false);

  const isAdmin = role === "ADMIN";
  const isSupervisor = role === "BILLING_SUPERVISOR";
  const canRecordPayment = isAdmin || isSupervisor || canWriteOverride;

  async function loadLedger() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/customers/${id}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Customer not found.");
      } else {
        setRole(data.role || "");
        setCanDecrypt(Boolean(data.canDecrypt));
        setCanWriteOverride(Boolean(data.canWriteOverride));
        setMonthlyWeightKg(
          data.monthlyWeightKg !== null && data.monthlyWeightKg !== undefined
            ? Number(data.monthlyWeightKg)
            : null
        );
        setCustomer(data.customer);
        setBills(data.bills || []);
        setPayments(data.payments || []);

        setEditName(data.customer.name);
        setEditPlace(data.customer.place);
        setEditMobile(data.customer.mobileRaw || "");
        setEditWhatsapp(data.customer.whatsappRaw || "");
        setEditBalance(
          data.customer.currentBalance !== null
            ? String(data.customer.currentBalance)
            : "0"
        );
      }
    } catch {
      setError("Network error loading customer profile.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadLedger();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function handleSaveAdminEdit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");
    setSavingEdit(true);

    try {
      const res = await fetch(`/api/customers/${customer!.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName,
          place: editPlace,
          ...(editMobile ? { mobile: editMobile } : {}),
          ...(editWhatsapp ? { whatsapp: editWhatsapp } : {}),
          currentBalance: parseFloat(editBalance),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to update profile.");
      } else {
        setMessage("Customer profile and pending balance updated.");
        setEditingProfile(false);
        await loadLedger();
      }
    } catch {
      setError("Network error updating profile.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");
    setSubmittingPayment(true);

    try {
      const formData = new FormData();
      formData.append("customerId", customer!.id);
      formData.append("paidAt", paidAtDate);
      formData.append("amountPaid", amountPaid);
      formData.append("mode", mode);
      if (referenceNo.trim()) formData.append("referenceNo", referenceNo.trim());
      if (notes.trim()) formData.append("notes", notes.trim());
      if (proofFile) formData.append("proofFile", proofFile);

      const res = await fetch("/api/payments", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to record payment.");
      } else {
        setMessage(`Payment ${data.payment.receiptNumber} recorded and balance updated.`);
        setAmountPaid("");
        setReferenceNo("");
        setNotes("");
        setProofFile(null);
        await loadLedger();
      }
    } catch {
      setError("Network error while recording payment.");
    } finally {
      setSubmittingPayment(false);
    }
  }

  async function handleAdminDelete(
    target: "CUSTOMER" | "BILL" | "PAYMENT",
    itemId?: string
  ) {
    const label =
      target === "CUSTOMER"
        ? "this entire customer profile and all history"
        : target === "BILL"
        ? "this bill (and adjust pending balance)"
        : "this payment record (and restore pending balance)";

    if (!window.confirm(`Admin Confirm: Are you sure you want to delete ${label}?`)) {
      return;
    }

    setError("");
    setMessage("");
    try {
      const url = `/api/customers/${customer!.id}?target=${target}${
        itemId ? `&itemId=${itemId}` : ""
      }`;
      const res = await fetch(url, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Delete failed.");
      } else if (target === "CUSTOMER") {
        router.push("/customers");
      } else {
        setMessage("Record deleted and pending balance recalculated.");
        await loadLedger();
      }
    } catch {
      setError("Network error while deleting record.");
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center">
        Loading customer profile...
      </div>
    );
  }

  if (!customer) {
    return (
      <div className="min-h-screen bg-slate-950 text-red-400 flex flex-col items-center justify-center gap-4">
        <p>{error || "Customer not found."}</p>
        <button
          onClick={() => router.push("/customers")}
          className="px-4 py-2 rounded-xl bg-slate-800 text-white text-sm cursor-pointer"
        >
          Back to Customer Profiles
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            onClick={() => router.push("/customers")}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-medium text-white cursor-pointer"
          >
            &larr; All Customer Profiles
          </button>
          <div className="flex items-center gap-3">
            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => setEditingProfile((prev) => !prev)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-400 text-sm font-bold cursor-pointer"
                >
                  {editingProfile ? "Cancel Edit" : "Edit Profile / Balance"}
                </button>
                <button
                  type="button"
                  onClick={() => handleAdminDelete("CUSTOMER")}
                  className="px-4 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-400 text-sm font-bold cursor-pointer"
                >
                  Delete Customer
                </button>
              </>
            )}
            {(isAdmin || isSupervisor || canWriteOverride) && (
              <Link
                href="/billing/new"
                className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm"
              >
                + New Weighing Bill
              </Link>
            )}
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-sm">
            {error}
          </div>
        )}
        {message && (
          <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm">
            {message}
          </div>
        )}

        {/* TOP KPI SUMMARY */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-slate-900 border border-amber-500/30 rounded-2xl p-5">
            <span className="text-xs uppercase tracking-wider text-slate-400">
              Total KGs Taken (This Month)
            </span>
            <p className="text-3xl font-extrabold text-amber-400 mt-1">
              {monthlyWeightKg !== null ? `${monthlyWeightKg.toFixed(2)} kg` : "ENCRYPTED"}
            </p>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <span className="text-xs uppercase tracking-wider text-slate-400">
              Current Pending Balance
            </span>
            <p
              className={`text-3xl font-extrabold mt-1 ${
                customer.currentBalance === null
                  ? "text-slate-500"
                  : customer.currentBalance > 0
                  ? "text-rose-400"
                  : "text-emerald-400"
              }`}
            >
              {customer.currentBalance !== null
                ? `₹${customer.currentBalance.toFixed(2)}`
                : "ENCRYPTED"}
            </p>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <span className="text-xs uppercase tracking-wider text-slate-400">
              {isSupervisor && !canDecrypt ? "Your Bills for Customer" : "Total Bills Recorded"}
            </span>
            <p className="text-3xl font-extrabold text-white mt-1">{bills.length}</p>
          </div>
        </div>

        {/* PERSONAL DETAILS */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <h2 className="text-sm font-bold uppercase tracking-wider text-amber-400 mb-4">
            Personal Details
          </h2>

          {!editingProfile ? (
            <div className="flex flex-col sm:flex-row sm:items-center gap-6">
              {customer.profilePictureUrl ? (
                <img
                  src={customer.profilePictureUrl}
                  alt={customer.name}
                  className="w-20 h-20 rounded-2xl object-cover border border-slate-700"
                />
              ) : (
                <div className="w-20 h-20 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 font-extrabold text-3xl">
                  {customer.name.charAt(0).toUpperCase()}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-8 gap-y-3 flex-1 text-sm">
                <div>
                  <span className="text-xs text-slate-400 block">Name</span>
                  <span className="font-bold text-white text-base">{customer.name}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-400 block">Customer ID</span>
                  <span className="font-mono text-amber-400 font-semibold">
                    {customer.uniqueCustomerId}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-400 block">Place</span>
                  <span className="font-semibold text-slate-200">{customer.place}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-400 block">Mobile Number</span>
                  <span className="font-mono text-slate-200">{customer.mobileDisplay}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-400 block">WhatsApp Number</span>
                  <span className="font-mono text-slate-200">{customer.whatsappDisplay}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-400 block">Category</span>
                  <span className="text-slate-200">
                    {customer.category.replace("_", " ")}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSaveAdminEdit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Name</label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Place</label>
                  <input
                    type="text"
                    required
                    value={editPlace}
                    onChange={(e) => setEditPlace(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Manual Pending Balance (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={editBalance}
                    onChange={(e) => setEditBalance(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-amber-500/40 text-amber-400 font-bold"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Mobile Number</label>
                  <input
                    type="tel"
                    value={editMobile}
                    onChange={(e) => setEditMobile(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">WhatsApp Number</label>
                  <input
                    type="tel"
                    value={editWhatsapp}
                    onChange={(e) => setEditWhatsapp(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer"
              >
                {savingEdit ? "Saving..." : "Save Changes"}
              </button>
            </form>
          )}
        </div>

        {/* RANDOM-DAY PAYMENT ENTRY (Admin + Supervisor; hidden for read-only Accounts) */}
        {canRecordPayment && (
          <form
            onSubmit={handleRecordPayment}
            className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4"
          >
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-emerald-400">
                Record Random-Day Payment Received
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {isSupervisor
                  ? "Enter amount given on any date with mandatory payment proof screenshot"
                  : "Enter payments received on any date with payment method and proof"}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Date *</label>
                <input
                  type="date"
                  required
                  value={paidAtDate}
                  onChange={(e) => setPaidAtDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Amount Given (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  placeholder="0.00"
                  value={amountPaid}
                  onChange={(e) => setAmountPaid(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Payment Method *</label>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as "CASH" | "BANK_UPI")}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                >
                  <option value="CASH">Cash</option>
                  <option value="BANK_UPI">UPI / Bank Transfer</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Payment Proof {isSupervisor ? "*" : "(Optional)"}
                </label>
                <input
                  type="file"
                  accept="image/*"
                  required={isSupervisor}
                  onChange={(e) => setProofFile(e.target.files?.[0] || null)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  UTR / Reference No (Optional)
                </label>
                <input
                  type="text"
                  placeholder="Optional transaction ID"
                  value={referenceNo}
                  onChange={(e) => setReferenceNo(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Notes (Optional)</label>
                <input
                  type="text"
                  placeholder="Optional remarks"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submittingPayment}
              className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-sm cursor-pointer"
            >
              {submittingPayment ? "Saving Payment..." : "Save Payment & Update Balance"}
            </button>
          </form>
        )}

        {/* PAYMENT HISTORY (Decrypted roles only) */}
        {canDecrypt && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-800">
              <h2 className="font-bold text-white">Payment History ({payments.length})</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-950/60 text-slate-400 text-xs uppercase border-b border-slate-800">
                  <tr>
                    <th className="px-6 py-3">Receipt</th>
                    <th className="px-6 py-3">Date</th>
                    <th className="px-6 py-3">Method / Ref</th>
                    <th className="px-6 py-3 text-right">Amount Given</th>
                    <th className="px-6 py-3 text-right">Proof</th>
                    {isAdmin && <th className="px-6 py-3 text-right">Admin</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {payments.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-6 text-center text-slate-500">
                        No payments recorded yet.
                      </td>
                    </tr>
                  ) : (
                    payments.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-800/40">
                        <td className="px-6 py-3.5 font-mono text-emerald-400">
                          {p.receiptNumber}
                        </td>
                        <td className="px-6 py-3.5 text-slate-300">
                          {new Date(p.paidAt).toLocaleDateString("en-IN")}
                        </td>
                        <td className="px-6 py-3.5 text-slate-300">
                          {p.mode} {p.referenceNo ? `(${p.referenceNo})` : ""}
                        </td>
                        <td className="px-6 py-3.5 text-right font-bold text-emerald-400">
                          ₹{p.amountPaid.toFixed(2)}
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          {p.proofImageUrl ? (
                            <a
                              href={p.proofImageUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs text-amber-400 underline"
                            >
                              View Proof
                            </a>
                          ) : (
                            <span className="text-xs text-slate-500">—</span>
                          )}
                        </td>
                        {isAdmin && (
                          <td className="px-6 py-3.5 text-right">
                            <button
                              type="button"
                              onClick={() => handleAdminDelete("PAYMENT", p.id)}
                              className="text-xs text-red-400 hover:underline cursor-pointer"
                            >
                              Delete
                            </button>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* BILLING RECORDS DATA */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-800">
            <h2 className="font-bold text-white">Billing Records ({bills.length})</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-950/60 text-slate-400 text-xs uppercase border-b border-slate-800">
                <tr>
                  <th className="px-6 py-3">Bill No</th>
                  <th className="px-6 py-3">Date</th>
                  <th className="px-6 py-3 text-right">Weight (kg) / Birds</th>
                  <th className="px-6 py-3 text-right">Rate</th>
                  <th className="px-6 py-3 text-right">Bill Amount</th>
                  <th className="px-6 py-3 text-right">Closing Due</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {bills.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-6 text-center text-slate-500">
                      No billing records visible for your account.
                    </td>
                  </tr>
                ) : (
                  bills.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-800/40">
                      <td className="px-6 py-3.5 font-mono font-semibold text-white">
                        {b.billNumber}
                      </td>
                      <td className="px-6 py-3.5 text-slate-400">
                        {new Date(b.billedAt).toLocaleDateString("en-IN")}
                      </td>
                      <td className="px-6 py-3.5 text-right text-slate-200">
                        {b.totalWeightKg.toFixed(2)} kg &bull; {b.totalBirds} birds
                      </td>
                      <td className="px-6 py-3.5 text-right text-slate-300">
                        {b.billingPrice !== null ? `₹${b.billingPrice.toFixed(2)}` : "ENCRYPTED"}
                      </td>
                      <td className="px-6 py-3.5 text-right font-semibold text-white">
                        {b.totalBillAmount !== null
                          ? `₹${b.totalBillAmount.toFixed(2)}`
                          : "ENCRYPTED"}
                      </td>
                      <td className="px-6 py-3.5 text-right font-semibold text-rose-400">
                        {b.closingTotalDue !== null
                          ? `₹${b.closingTotalDue.toFixed(2)}`
                          : "ENCRYPTED"}
                      </td>
                      <td className="px-6 py-3.5 text-right space-x-2">
                        <Link
                          href={`/bills/${b.id}`}
                          className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-xs font-semibold text-white"
                        >
                          View
                        </Link>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => handleAdminDelete("BILL", b.id)}
                            className="px-2.5 py-1 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-400 text-xs font-semibold cursor-pointer"
                          >
                            Delete
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}