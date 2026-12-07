"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

interface CustomerOption {
  id: string;
  uniqueCustomerId: string;
  name: string;
  place: string;
  mobileDisplay: string;
  currentBalance: number;
}

interface BranchOption {
  id: string;
  name: string;
  branchCode: string;
  farms: string[];
}

interface WeightRow {
  serial: number;
  weightKg: number;
  birds: number;
}

interface SplitPaymentEntry {
  id: string;
  mode: "CASH" | "UPI" | "BANK_TRANSFER" | "CHEQUE";
  amount: number;
  referenceNo: string;
}

export default function NewBillPage() {
  const router = useRouter();

  // Customer Mode: REGISTERED vs WALK_IN
  const [customerMode, setCustomerMode] = useState<"REGISTERED" | "WALK_IN">("REGISTERED");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<CustomerOption[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerOption | null>(null);

  // Walk-in fields
  const [walkInName, setWalkInName] = useState("");
  const [walkInPlace, setWalkInPlace] = useState("Walk-in");
  const [walkInMobile, setWalkInMobile] = useState("");

  // Branches & Farms under Branch
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [branchId, setBranchId] = useState("");
  const [selectedFarm, setSelectedFarm] = useState("");

  // Trip & Rate Header Fields
  const [vehicleNo, setVehicleNo] = useState("");
  const [shedNo, setShedNo] = useState("");
  const [batchNo, setBatchNo] = useState("");
  const [paperPrice, setPaperPrice] = useState("");
  const [discountPrice, setDiscountPrice] = useState("0");
  const [headerLocked, setHeaderLocked] = useState(false);

  // Weighing & Birds Entries
  const [entries, setEntries] = useState<WeightRow[]>([]);
  const [inputWeight, setInputWeight] = useState("");
  const [inputBirds, setInputBirds] = useState("");
  const [editingSerial, setEditingSerial] = useState<number | null>(null);
  const [weighingCompleted, setWeighingCompleted] = useState(false);

  // Manual override for total birds after Complete Bill
  const [manualTotalBirds, setManualTotalBirds] = useState("");

  // Payment Section ("Amount given = Yes or No" loop)
  const [amountGivenChoice, setAmountGivenChoice] = useState<"YES" | "NO" | null>(null);
  const [askMorePayment, setAskMorePayment] = useState(false);
  const [currentPayMode, setCurrentPayMode] = useState<
    "CASH" | "UPI" | "BANK_TRANSFER" | "CHEQUE"
  >("CASH");
  const [currentPayAmount, setCurrentPayAmount] = useState("");
  const [currentPayRef, setCurrentPayRef] = useState("");
  const [paymentEntries, setPaymentEntries] = useState<SplitPaymentEntry[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // Load branches & their farms on mount
  useEffect(() => {
    async function loadBranches() {
      try {
        const res = await fetch("/api/admin/branches");
        if (res.ok) {
          const data = await res.json();
          if (data.branches?.length) {
            setBranches(data.branches);
            const firstBranch: BranchOption = data.branches[0];
            setBranchId(firstBranch.id);
            setSelectedFarm(firstBranch.farms?.[0] || "");
          }
        }
      } catch {
        // Fallback handled on backend using session branchId
      }
    }
    loadBranches();
  }, []);

  // Live search registered customers
  useEffect(() => {
    if (customerMode !== "REGISTERED" || selectedCustomer) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/customers?q=${encodeURIComponent(searchQuery)}`);
        if (res.ok) {
          const data = await res.json();
          setSearchResults((data.customers || []).slice(0, 8));
        }
      } catch {
        // ignore transient errors
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery, customerMode, selectedCustomer]);

  const activeBranch = branches.find((b) => b.id === branchId);
  const availableFarms = activeBranch?.farms || [];

  // Derived Price Calculations
  const parsedPaper = parseFloat(paperPrice) || 0;
  const parsedDiscount = parseFloat(discountPrice) || 0;
  const billingPrice = Math.max(0, Number((parsedPaper - parsedDiscount).toFixed(2)));

  // Derived Weight & Birds Totals
  const sumWeightKg = Number(
    entries.reduce((acc, row) => acc + row.weightKg, 0).toFixed(2)
  );
  const sumBirdsFromRows = entries.reduce((acc, row) => acc + row.birds, 0);
  const finalTotalBirds = weighingCompleted
    ? parseInt(manualTotalBirds, 10) || sumBirdsFromRows
    : sumBirdsFromRows;
  const averageWeight =
    finalTotalBirds > 0 ? Number((sumWeightKg / finalTotalBirds).toFixed(3)) : 0;

  // Derived Billing & Payment Totals
  const todaysBillAmount = Number((sumWeightKg * billingPrice).toFixed(2));
  const previousBalance =
    customerMode === "REGISTERED" && selectedCustomer
      ? Number(selectedCustomer.currentBalance)
      : 0;
  const totalDue = Number((todaysBillAmount + previousBalance).toFixed(2));
  const totalAmountGiven = Number(
    paymentEntries.reduce((acc, p) => acc + p.amount, 0).toFixed(2)
  );
  const pendingBalance = Number((totalDue - totalAmountGiven).toFixed(2));

  // Header Save / Delete Handlers
  function handleSaveHeader(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (customerMode === "REGISTERED" && !selectedCustomer) {
      setError("Please search and select a customer first.");
      return;
    }
    if (customerMode === "WALK_IN" && !walkInName.trim()) {
      setError("Please enter the walk-in customer name.");
      return;
    }
    if (parsedPaper <= 0) {
      setError("Please enter a valid Paper Price greater than 0.");
      return;
    }
    setHeaderLocked(true);
  }

  function handleResetHeader() {
    setHeaderLocked(false);
    setSelectedCustomer(null);
    setSearchQuery("");
    setWalkInName("");
    setWalkInMobile("");
    setVehicleNo("");
    setShedNo("");
    setBatchNo("");
    setPaperPrice("");
    setDiscountPrice("0");
    setEntries([]);
    setWeighingCompleted(false);
    setAmountGivenChoice(null);
    setPaymentEntries([]);
  }

  // Weight Entry Handlers
  function handleAddOrUpdateEntry(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const w = parseFloat(inputWeight);
    const b = parseInt(inputBirds, 10) || 0;

    if (isNaN(w) || w <= 0) {
      setError("Enter a valid weight in kgs.");
      return;
    }

    if (editingSerial !== null) {
      setEntries((prev) =>
        prev.map((row) =>
          row.serial === editingSerial ? { ...row, weightKg: w, birds: b } : row
        )
      );
      setEditingSerial(null);
    } else {
      setEntries((prev) => [
        ...prev,
        { serial: prev.length + 1, weightKg: w, birds: b },
      ]);
    }

    setInputWeight("");
    setInputBirds("");
  }

  function handleEditEntry(row: WeightRow) {
    setEditingSerial(row.serial);
    setInputWeight(String(row.weightKg));
    setInputBirds(String(row.birds));
  }

  function handleDeleteEntry(serial: number) {
    setEntries((prev) =>
      prev
        .filter((row) => row.serial !== serial)
        .map((row, idx) => ({ ...row, serial: idx + 1 }))
    );
    if (editingSerial === serial) {
      setEditingSerial(null);
      setInputWeight("");
      setInputBirds("");
    }
  }

  function handleCompleteWeighing() {
    if (entries.length === 0) {
      setError("Add at least one weight entry before completing weighing.");
      return;
    }
    setError("");
    setManualTotalBirds(String(sumBirdsFromRows));
    setWeighingCompleted(true);
  }

  // Payment Loop Handlers
  function handleAddPaymentEntry() {
    const amt = parseFloat(currentPayAmount);
    if (isNaN(amt) || amt <= 0) {
      setError("Enter a valid payment amount greater than 0.");
      return;
    }
    setError("");
    setPaymentEntries((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random()}`,
        mode: currentPayMode,
        amount: amt,
        referenceNo: currentPayRef.trim(),
      },
    ]);
    setCurrentPayAmount("");
    setCurrentPayRef("");
    setAskMorePayment(true);
  }

  // Combine Farm + Shed detail cleanly for display & database storage
  const combinedFarmAndShed = [selectedFarm, shedNo.trim()]
    .filter(Boolean)
    .join(" - ");

  // Final Submit Handler (Save / Print Total / WhatsApp PDF)
  async function handleFinalizeBill(
    action: "SAVE_ONLY" | "PRINT_TOTAL" | "WHATSAPP_PDF"
  ) {
    setError("");
    setSubmitting(true);

    try {
      const res = await fetch("/api/bills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerMode,
          customerId: selectedCustomer?.id || null,
          walkInName: customerMode === "WALK_IN" ? walkInName.trim() : null,
          walkInPlace: customerMode === "WALK_IN" ? walkInPlace.trim() || "Walk-in" : null,
          walkInMobile: customerMode === "WALK_IN" ? walkInMobile.trim() : null,
          branchId: branchId || null,
          vehicleNo: vehicleNo.trim() || null,
          shedNo: combinedFarmAndShed || null,
          batchNo: batchNo.trim() || null,
          paperPrice: parsedPaper,
          discountAmount: parsedDiscount,
          billingPrice,
          entries,
          totalWeightKg: sumWeightKg,
          totalBirds: finalTotalBirds,
          averageWeightKg: averageWeight,
          totalBillAmount: todaysBillAmount,
          previousBalance,
          payments: paymentEntries,
          amountPaidNow: totalAmountGiven,
          closingTotalDue: pendingBalance,
          outputAction: action,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save bill.");
        setSubmitting(false);
        return;
      }

      const billId = data.bill.id;
      if (action === "PRINT_TOTAL") {
        router.push(`/bills/${billId}?print=1`);
      } else if (action === "WHATSAPP_PDF") {
        router.push(`/bills/${billId}?whatsapp=1`);
      } else {
        router.push(`/bills/${billId}`);
      }
    } catch {
      setError("Network error while saving bill.");
      setSubmitting(false);
    }
  }

  const selectedBranchName =
    activeBranch?.name || "Main Farm Branch";

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white">New Weighing &amp; Billing Slip</h1>
            <p className="text-sm text-slate-400">
              Select customer, enter trip &amp; rate details, weigh crates, and settle payment
            </p>
          </div>
          <button
            type="button"
            onClick={() => router.push("/dashboard")}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-medium text-white cursor-pointer"
          >
            &larr; Dashboard
          </button>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-sm">
            {error}
          </div>
        )}

        {/* SECTION 1: CUSTOMER & TRIP RATE HEADER */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={headerLocked}
                onClick={() => {
                  setCustomerMode("REGISTERED");
                  setSelectedCustomer(null);
                }}
                className={`px-4 py-2 rounded-xl text-sm font-bold cursor-pointer ${
                  customerMode === "REGISTERED"
                    ? "bg-amber-500 text-slate-950"
                    : "bg-slate-800 text-slate-300"
                }`}
              >
                Registered Customer
              </button>
              <button
                type="button"
                disabled={headerLocked}
                onClick={() => {
                  setCustomerMode("WALK_IN");
                  setSelectedCustomer(null);
                }}
                className={`px-4 py-2 rounded-xl text-sm font-bold cursor-pointer ${
                  customerMode === "WALK_IN"
                    ? "bg-amber-500 text-slate-950"
                    : "bg-slate-800 text-slate-300"
                }`}
              >
                Walk-in Customer
              </button>
            </div>

            {headerLocked && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setHeaderLocked(false)}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-400 text-xs font-bold cursor-pointer"
                >
                  Edit Header
                </button>
                <button
                  type="button"
                  onClick={handleResetHeader}
                  className="px-3.5 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-400 text-xs font-bold cursor-pointer"
                >
                  Delete / Reset
                </button>
              </div>
            )}
          </div>

          {!headerLocked ? (
            <form onSubmit={handleSaveHeader} className="space-y-4">
              {/* Customer Search or Walk-in Entry */}
              {customerMode === "REGISTERED" ? (
                <div className="relative">
                  <label className="block text-xs text-slate-400 mb-1">
                    Search Customer Name or Customer ID *
                  </label>
                  <input
                    type="text"
                    placeholder="Type name, village, or KPF-CUST ID..."
                    value={
                      selectedCustomer
                        ? `${selectedCustomer.name} (${selectedCustomer.uniqueCustomerId}) - ${selectedCustomer.place}`
                        : searchQuery
                    }
                    onChange={(e) => {
                      setSelectedCustomer(null);
                      setSearchQuery(e.target.value);
                    }}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />

                  {searchResults.length > 0 && !selectedCustomer && (
                    <div className="mt-1 bg-slate-950 border border-slate-700 rounded-xl overflow-hidden divide-y divide-slate-800">
                      {searchResults.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setSelectedCustomer(c);
                            setSearchResults([]);
                          }}
                          className="w-full px-4 py-2.5 text-left hover:bg-slate-800 flex items-center justify-between text-sm cursor-pointer"
                        >
                          <div>
                            <span className="font-semibold text-white">{c.name}</span>{" "}
                            <span className="text-xs text-amber-400 font-mono">
                              ({c.uniqueCustomerId})
                            </span>
                            <div className="text-xs text-slate-400">
                              Place: {c.place} &bull; {c.mobileDisplay}
                            </div>
                          </div>
                          <span className="text-xs font-bold text-rose-400">
                            Prev Due: ₹{c.currentBalance.toFixed(2)}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Walk-in Customer Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Enter buyer name"
                      value={walkInName}
                      onChange={(e) => setWalkInName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Place</label>
                    <input
                      type="text"
                      placeholder="Local / Walk-in"
                      value={walkInPlace}
                      onChange={(e) => setWalkInPlace(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      WhatsApp Mobile (for PDF)
                    </label>
                    <input
                      type="tel"
                      placeholder="Optional 10-digit mobile"
                      value={walkInMobile}
                      onChange={(e) => setWalkInMobile(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                    />
                  </div>
                </div>
              )}

              {/* Branch, Vehicle, Farm & Shed No, Batch */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Branch</label>
                  <select
                    value={branchId}
                    onChange={(e) => {
                      const nextBranchId = e.target.value;
                      setBranchId(nextBranchId);
                      const found = branches.find((b) => b.id === nextBranchId);
                      setSelectedFarm(found?.farms?.[0] || "");
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  >
                    {branches.length === 0 ? (
                      <option value="">Main Farm Branch</option>
                    ) : (
                      branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({b.branchCode})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Farm &amp; Shed No
                  </label>
                  <div className="flex gap-2">
                    {availableFarms.length > 0 && (
                      <select
                        value={selectedFarm}
                        onChange={(e) => setSelectedFarm(e.target.value)}
                        className="px-2.5 py-2.5 rounded-xl bg-slate-950 border border-amber-500/40 text-amber-300 font-semibold text-xs"
                      >
                        <option value="">Select Farm</option>
                        {availableFarms.map((farm) => (
                          <option key={farm} value={farm}>
                            {farm}
                          </option>
                        ))}
                      </select>
                    )}
                    <input
                      type="text"
                      placeholder="e.g. Shed-2"
                      value={shedNo}
                      onChange={(e) => setShedNo(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Vehicle No</label>
                  <input
                    type="text"
                    placeholder="AP 07 XX 1234"
                    value={vehicleNo}
                    onChange={(e) => setVehicleNo(e.target.value.toUpperCase())}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Batch No</label>
                  <input
                    type="text"
                    placeholder="e.g. B-14"
                    value={batchNo}
                    onChange={(e) => setBatchNo(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
              </div>

              {/* Paper Price, Discount Price, Billing Price */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Paper Price (₹/kg) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    placeholder="0.00"
                    value={paperPrice}
                    onChange={(e) => setPaperPrice(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Discount Price (₹/kg)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    value={discountPrice}
                    onChange={(e) => setDiscountPrice(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Billing Price (Paper - Discount)
                  </label>
                  <div className="px-3.5 py-2.5 rounded-xl bg-slate-950 border border-amber-500/40 text-amber-400 font-extrabold">
                    ₹{billingPrice.toFixed(2)} / kg
                  </div>
                </div>
              </div>

              <button
                type="submit"
                className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer"
              >
                Enter &amp; Lock Trip Details &rarr;
              </button>
            </form>
          ) : (
            /* Locked Summary View with Edit/Delete above */
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm bg-slate-950 p-4 rounded-xl border border-slate-800">
              <div>
                <span className="text-xs text-slate-400 block">Name</span>
                <span className="font-bold text-white">
                  {customerMode === "REGISTERED" ? selectedCustomer?.name : walkInName}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-400 block">Place</span>
                <span className="font-semibold text-slate-200">
                  {customerMode === "REGISTERED" ? selectedCustomer?.place : walkInPlace}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-400 block">Branch</span>
                <span className="font-semibold text-slate-200">{selectedBranchName}</span>
              </div>
              <div>
                <span className="text-xs text-slate-400 block">Vehicle No</span>
                <span className="font-semibold text-slate-200">{vehicleNo || "—"}</span>
              </div>
              <div>
                <span className="text-xs text-slate-400 block">Farm / Shed &amp; Batch</span>
                <span className="font-semibold text-slate-200">
                  {combinedFarmAndShed || "—"} / {batchNo || "—"}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-400 block">Paper Price</span>
                <span className="font-semibold text-slate-200">₹{parsedPaper.toFixed(2)}</span>
              </div>
              <div>
                <span className="text-xs text-slate-400 block">Discount Price</span>
                <span className="font-semibold text-slate-200">
                  ₹{parsedDiscount.toFixed(2)}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-400 block">Billing Price</span>
                <span className="font-extrabold text-amber-400">
                  ₹{billingPrice.toFixed(2)} / kg
                </span>
              </div>
            </div>
          )}
        </div>

        {/* SECTION 2: WEIGHT AND BIRDS DATA ENTRY + SIDE SUMMARY */}
        {headerLocked && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left 2 Columns: Crate Entry & Serial Table */}
            <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-white">
                  Weight &amp; Birds Entry (Serial #{editingSerial ?? entries.length + 1})
                </h2>
                {weighingCompleted && (
                  <button
                    type="button"
                    onClick={() => setWeighingCompleted(false)}
                    className="text-xs text-amber-400 underline cursor-pointer"
                  >
                    Re-open Weight Entries
                  </button>
                )}
              </div>

              {!weighingCompleted && (
                <form
                  onSubmit={handleAddOrUpdateEntry}
                  className="grid grid-cols-1 sm:grid-cols-3 gap-3"
                >
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Weight (in kgs) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.1"
                      required
                      placeholder="e.g. 42.50"
                      value={inputWeight}
                      onChange={(e) => setInputWeight(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Birds Count</label>
                    <input
                      type="number"
                      min="0"
                      placeholder="e.g. 20"
                      value={inputBirds}
                      onChange={(e) => setInputBirds(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="submit"
                      className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm cursor-pointer"
                    >
                      {editingSerial !== null
                        ? `Update #${editingSerial}`
                        : `+ Add Entry #${entries.length + 1}`}
                    </button>
                  </div>
                </form>
              )}

              {/* Recorded Serial Rows */}
              <div className="overflow-x-auto border border-slate-800 rounded-xl">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-950 text-slate-400 text-xs uppercase">
                    <tr>
                      <th className="px-4 py-2.5">S.No</th>
                      <th className="px-4 py-2.5 text-right">Weight (kg)</th>
                      <th className="px-4 py-2.5 text-right">Birds</th>
                      {!weighingCompleted && (
                        <th className="px-4 py-2.5 text-right">Actions</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {entries.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                          No weighments added yet. Enter weight and birds above.
                        </td>
                      </tr>
                    ) : (
                      entries.map((row) => (
                        <tr key={row.serial} className="hover:bg-slate-800/40">
                          <td className="px-4 py-2.5 font-mono text-amber-400">
                            #{row.serial}
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold text-white">
                            {row.weightKg.toFixed(2)} kg
                          </td>
                          <td className="px-4 py-2.5 text-right text-slate-300">
                            {row.birds}
                          </td>
                          {!weighingCompleted && (
                            <td className="px-4 py-2.5 text-right space-x-2">
                              <button
                                type="button"
                                onClick={() => handleEditEntry(row)}
                                className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-amber-400 text-xs cursor-pointer"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteEntry(row.serial)}
                                className="px-2.5 py-1 rounded bg-red-500/15 hover:bg-red-500/25 text-red-400 text-xs cursor-pointer"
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

              {!weighingCompleted && entries.length > 0 && (
                <button
                  type="button"
                  onClick={handleCompleteWeighing}
                  className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-sm cursor-pointer"
                >
                  Complete Weighing &amp; Proceed to Payment &rarr;
                </button>
              )}
            </div>

            {/* Right Column: Live Side Summary */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 h-fit">
              <h3 className="font-bold text-white border-b border-slate-800 pb-3">
                Live Weighing Totals
              </h3>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-400">Total Weight:</span>
                  <span className="font-extrabold text-white text-lg">
                    {sumWeightKg.toFixed(2)} kg
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Total Birds:</span>
                  <span className="font-extrabold text-white text-lg">
                    {finalTotalBirds}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Average Weight:</span>
                  <span className="font-bold text-amber-400">
                    {averageWeight.toFixed(3)} kg / bird
                  </span>
                </div>
                <div className="pt-3 border-t border-slate-800 flex justify-between">
                  <span className="text-slate-400">Estimated Bill:</span>
                  <span className="font-extrabold text-emerald-400 text-lg">
                    ₹{todaysBillAmount.toFixed(2)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* SECTION 3: FINAL TOTALS, PAYMENT LOOP, SIGNATURE & OUTPUT ACTIONS */}
        {weighingCompleted && (
          <div className="bg-slate-900 border border-amber-500/30 rounded-2xl p-6 space-y-6">
            <h2 className="text-lg font-bold text-white border-b border-slate-800 pb-3">
              Bill Calculation &amp; Settlement
            </h2>

            {/* Final Weight, Manual/Auto Birds, Average Weight */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 bg-slate-950 p-4 rounded-xl border border-slate-800">
              <div>
                <span className="block text-xs text-slate-400">Total Weight (kgs)</span>
                <span className="text-xl font-extrabold text-white">
                  {sumWeightKg.toFixed(2)} kg
                </span>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Total Birds (Auto or Manual)
                </label>
                <input
                  type="number"
                  min="0"
                  value={manualTotalBirds}
                  onChange={(e) => setManualTotalBirds(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white font-bold"
                />
              </div>
              <div>
                <span className="block text-xs text-slate-400">Average Weight</span>
                <span className="text-xl font-bold text-amber-400">
                  {averageWeight.toFixed(3)} kg
                </span>
              </div>
              <div>
                <span className="block text-xs text-slate-400">
                  Today&apos;s Bill Amount ({sumWeightKg} × ₹{billingPrice})
                </span>
                <span className="text-xl font-extrabold text-emerald-400">
                  ₹{todaysBillAmount.toFixed(2)}
                </span>
              </div>
            </div>

            {/* Previous Payment & Total Due */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-slate-950 p-4 rounded-xl border border-slate-800">
              <div>
                <span className="block text-xs text-slate-400">Today&apos;s Bill</span>
                <span className="text-lg font-bold text-white">
                  ₹{todaysBillAmount.toFixed(2)}
                </span>
              </div>
              <div>
                <span className="block text-xs text-slate-400">Previous Balance</span>
                <span className="text-lg font-bold text-rose-400">
                  ₹{previousBalance.toFixed(2)}
                </span>
              </div>
              <div>
                <span className="block text-xs text-slate-400">Total Due</span>
                <span className="text-2xl font-extrabold text-amber-400">
                  ₹{totalDue.toFixed(2)}
                </span>
              </div>
            </div>

            {/* Amount Given = Yes or No */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-4">
                <span className="text-sm font-bold text-white">Amount Given?</span>
                <button
                  type="button"
                  onClick={() => {
                    setAmountGivenChoice("YES");
                    setAskMorePayment(false);
                  }}
                  className={`px-5 py-2 rounded-xl text-sm font-bold cursor-pointer ${
                    amountGivenChoice === "YES"
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-800 text-slate-300"
                  }`}
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAmountGivenChoice("NO");
                    setAskMorePayment(false);
                  }}
                  className={`px-5 py-2 rounded-xl text-sm font-bold cursor-pointer ${
                    amountGivenChoice === "NO"
                      ? "bg-rose-600 text-white"
                      : "bg-slate-800 text-slate-300"
                  }`}
                >
                  No
                </button>
              </div>

              {amountGivenChoice === "YES" && !askMorePayment && (
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-950 p-4 rounded-xl border border-slate-800">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Payment Method
                    </label>
                    <select
                      value={currentPayMode}
                      onChange={(e) =>
                        setCurrentPayMode(
                          e.target.value as "CASH" | "UPI" | "BANK_TRANSFER" | "CHEQUE"
                        )
                      }
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
                    >
                      <option value="CASH">Cash</option>
                      <option value="UPI">UPI / PhonePe / GPay</option>
                      <option value="BANK_TRANSFER">Bank Transfer</option>
                      <option value="CHEQUE">Cheque</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Amount (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      placeholder="0.00"
                      value={currentPayAmount}
                      onChange={(e) => setCurrentPayAmount(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Ref / UTR (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="Optional"
                      value={currentPayRef}
                      onChange={(e) => setCurrentPayRef(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={handleAddPaymentEntry}
                      className="w-full py-2 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm cursor-pointer"
                    >
                      Add Amount
                    </button>
                  </div>
                </div>
              )}

              {askMorePayment && (
                <div className="p-4 rounded-xl bg-slate-950 border border-amber-500/30 flex flex-wrap items-center justify-between gap-4">
                  <span className="text-sm font-semibold text-white">
                    Amount added! Any more amount given (e.g. another mode)?
                  </span>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => setAskMorePayment(false)}
                      className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                    >
                      Yes, Add More
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAskMorePayment(false);
                        setAmountGivenChoice("NO");
                      }}
                      className="px-4 py-1.5 rounded-lg bg-slate-800 text-slate-200 text-xs font-bold cursor-pointer"
                    >
                      No, Done
                    </button>
                  </div>
                </div>
              )}

              {/* Added Payments List */}
              {paymentEntries.length > 0 && (
                <div className="space-y-1.5">
                  {paymentEntries.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between px-4 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs"
                    >
                      <span className="text-slate-300">
                        {p.mode} {p.referenceNo ? `(${p.referenceNo})` : ""}
                      </span>
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-emerald-400">
                          ₹{p.amount.toFixed(2)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setPaymentEntries((prev) =>
                              prev.filter((item) => item.id !== p.id)
                            )
                          }
                          className="text-red-400 underline cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Payment Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-950 p-4 rounded-xl border border-slate-800">
              <div>
                <span className="block text-xs text-slate-400">Total Amount Given</span>
                <span className="text-2xl font-extrabold text-emerald-400">
                  ₹{totalAmountGiven.toFixed(2)}
                </span>
              </div>
              <div>
                <span className="block text-xs text-slate-400">Pending Balance</span>
                <span className="text-2xl font-extrabold text-rose-400">
                  ₹{pendingBalance.toFixed(2)}
                </span>
              </div>
            </div>

            {/* Signature & Stamp Block */}
            <div className="grid grid-cols-2 gap-6 pt-4 border-t border-slate-800 text-xs text-slate-400">
              <div className="h-16 border border-dashed border-slate-700 rounded-xl flex items-end justify-center pb-2">
                Customer Signature
              </div>
              <div className="h-16 border border-dashed border-amber-500/40 rounded-xl flex items-end justify-center pb-2 text-amber-400">
                Authorized Signatory &amp; Farm Stamp
              </div>
            </div>

            {/* Final Action Buttons */}
            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleFinalizeBill("SAVE_ONLY")}
                className="px-5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm cursor-pointer"
              >
                Save Only (Today&apos;s Due)
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleFinalizeBill("PRINT_TOTAL")}
                className="px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer"
              >
                Save &amp; Print Total Bill
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleFinalizeBill("WHATSAPP_PDF")}
                className="px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm cursor-pointer"
              >
                Save &amp; Send Total PDF (WhatsApp)
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}