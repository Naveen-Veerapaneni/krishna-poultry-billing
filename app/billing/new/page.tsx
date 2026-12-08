"use client";

import { useEffect, useRef, useState } from "react";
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

interface SavedDraft {
  id: string;
  updatedAt: string;
  customerMode: "REGISTERED" | "WALK_IN";
  selectedCustomer: CustomerOption | null;
  walkInName: string;
  walkInPlace: string;
  walkInMobile: string;
  entryDate: string;
  timeIn: string;
  billingDate: string;
  branchId: string;
  selectedFarm: string;
  vehicleNo: string;
  paperPrice: string;
  discountPrice: string;
  headerLocked: boolean;
  entries: WeightRow[];
  weighingCompleted: boolean;
  manualTotalBirds: string;
  amountGivenChoice: "YES" | "NO" | null;
  paymentEntries: SplitPaymentEntry[];
}

const DRAFTS_STORAGE_KEY = "kpf_billing_drafts_v1";
const ACTIVE_DRAFT_ID_KEY = "kpf_active_draft_id_v1";

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getCurrentTimeString(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export default function NewBillPage() {
  const router = useRouter();
  const weightInputRef = useRef<HTMLInputElement | null>(null);

  // Draft Management
  const [draftId, setDraftId] = useState<string>(() => `draft-${Date.now()}`);
  const [savedDrafts, setSavedDrafts] = useState<SavedDraft[]>([]);
  const [draftRestored, setDraftRestored] = useState(false);

  // Customer Mode: REGISTERED vs WALK_IN
  const [customerMode, setCustomerMode] = useState<"REGISTERED" | "WALK_IN">("REGISTERED");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<CustomerOption[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerOption | null>(null);

  // Walk-in fields
  const [walkInName, setWalkInName] = useState("");
  const [walkInPlace, setWalkInPlace] = useState("Walk-in");
  const [walkInMobile, setWalkInMobile] = useState("");

  // Date, Time In, Billing Date
  const [entryDate, setEntryDate] = useState<string>(getTodayDateString);
  const [timeIn, setTimeIn] = useState<string>(getCurrentTimeString);
  const [billingDate, setBillingDate] = useState<string>(getTodayDateString);

  // Branches & Farms assigned to Supervisor
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [branchId, setBranchId] = useState("");
  const [selectedFarm, setSelectedFarm] = useState("");

  // Vehicle & Rate Header Fields
  const [vehicleNo, setVehicleNo] = useState("");
  const [paperPrice, setPaperPrice] = useState("");
  const [discountPrice, setDiscountPrice] = useState("0");
  const [headerLocked, setHeaderLocked] = useState(false);

  // Weighing & Birds Entries
  const [entries, setEntries] = useState<WeightRow[]>([]);
  const [inputWeight, setInputWeight] = useState("");
  const [inputBirds, setInputBirds] = useState("");
  const [editingSerial, setEditingSerial] = useState<number | null>(null);
  const [weighingCompleted, setWeighingCompleted] = useState(false);

  // Manual override for total birds after Complete Weighing
  const [manualTotalBirds, setManualTotalBirds] = useState("");

  // Payment Section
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

  // Restore saved drafts from localStorage on mount (protects against Back button / refresh)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFTS_STORAGE_KEY);
      const list: SavedDraft[] = raw ? JSON.parse(raw) : [];
      setSavedDrafts(list);

      const activeId = localStorage.getItem(ACTIVE_DRAFT_ID_KEY);
      const toRestore = activeId
        ? list.find((d) => d.id === activeId)
        : list[0];

      if (toRestore) {
        applyDraftToForm(toRestore);
      }
    } catch {
      // ignore corrupted storage
    } finally {
      setDraftRestored(true);
    }
  }, []);

  function applyDraftToForm(d: SavedDraft) {
    setDraftId(d.id);
    setCustomerMode(d.customerMode);
    setSelectedCustomer(d.selectedCustomer);
    setSearchQuery("");
    setWalkInName(d.walkInName);
    setWalkInPlace(d.walkInPlace);
    setWalkInMobile(d.walkInMobile);
    setEntryDate(d.entryDate || getTodayDateString());
    setTimeIn(d.timeIn || getCurrentTimeString());
    setBillingDate(d.billingDate || getTodayDateString());
    if (d.branchId) setBranchId(d.branchId);
    setSelectedFarm(d.selectedFarm || "");
    setVehicleNo(d.vehicleNo || "");
    setPaperPrice(d.paperPrice || "");
    setDiscountPrice(d.discountPrice || "0");
    setHeaderLocked(Boolean(d.headerLocked));
    setEntries(d.entries || []);
    setWeighingCompleted(Boolean(d.weighingCompleted));
    setManualTotalBirds(d.manualTotalBirds || "");
    setAmountGivenChoice(d.amountGivenChoice || null);
    setPaymentEntries(d.paymentEntries || []);
    localStorage.setItem(ACTIVE_DRAFT_ID_KEY, d.id);
  }

  // Load branches assigned to logged-in supervisor
  useEffect(() => {
    async function loadBranches() {
      try {
        const res = await fetch("/api/bills/meta");
        if (res.ok) {
          const data = await res.json();
          const list: BranchOption[] = data.branches || [];
          setBranches(list);
          if (list.length > 0) {
            setBranchId((prev) => {
              const valid = list.find((b) => b.id === prev);
              const target = valid || list[0];
              setSelectedFarm((prevFarm) =>
                prevFarm && target.farms.includes(prevFarm)
                  ? prevFarm
                  : target.farms?.[0] || ""
              );
              return target.id;
            });
          }
        }
      } catch {
        // Fallback handled on backend
      }
    }
    loadBranches();
  }, []);

  // Auto-save current form state into localStorage whenever anything changes
  useEffect(() => {
    if (!draftRestored) return;

    const hasMeaningfulData =
      Boolean(selectedCustomer) ||
      walkInName.trim().length > 0 ||
      vehicleNo.trim().length > 0 ||
      paperPrice.trim().length > 0 ||
      entries.length > 0;

    if (!hasMeaningfulData) return;

    const currentDraft: SavedDraft = {
      id: draftId,
      updatedAt: new Date().toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
      }),
      customerMode,
      selectedCustomer,
      walkInName,
      walkInPlace,
      walkInMobile,
      entryDate,
      timeIn,
      billingDate,
      branchId,
      selectedFarm,
      vehicleNo,
      paperPrice,
      discountPrice,
      headerLocked,
      entries,
      weighingCompleted,
      manualTotalBirds,
      amountGivenChoice,
      paymentEntries,
    };

    try {
      const raw = localStorage.getItem(DRAFTS_STORAGE_KEY);
      const existing: SavedDraft[] = raw ? JSON.parse(raw) : [];
      const filtered = existing.filter((item) => item.id !== draftId);
      const updated = [currentDraft, ...filtered].slice(0, 10);
      localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(updated));
      localStorage.setItem(ACTIVE_DRAFT_ID_KEY, draftId);
      setSavedDrafts(updated);
    } catch {
      // ignore storage quota errors
    }
  }, [
    draftRestored,
    draftId,
    customerMode,
    selectedCustomer,
    walkInName,
    walkInPlace,
    walkInMobile,
    entryDate,
    timeIn,
    billingDate,
    branchId,
    selectedFarm,
    vehicleNo,
    paperPrice,
    discountPrice,
    headerLocked,
    entries,
    weighingCompleted,
    manualTotalBirds,
    amountGivenChoice,
    paymentEntries,
  ]);

  function handleStartFreshDraft() {
    const newId = `draft-${Date.now()}`;
    setDraftId(newId);
    localStorage.setItem(ACTIVE_DRAFT_ID_KEY, newId);
    setCustomerMode("REGISTERED");
    setSelectedCustomer(null);
    setSearchQuery("");
    setSearchResults([]);
    setWalkInName("");
    setWalkInPlace("Walk-in");
    setWalkInMobile("");
    setEntryDate(getTodayDateString());
    setTimeIn(getCurrentTimeString());
    setBillingDate(getTodayDateString());
    if (branches.length > 0) {
      setBranchId(branches[0].id);
      setSelectedFarm(branches[0].farms?.[0] || "");
    }
    setVehicleNo("");
    setPaperPrice("");
    setDiscountPrice("0");
    setHeaderLocked(false);
    setEntries([]);
    setWeighingCompleted(false);
    setManualTotalBirds("");
    setAmountGivenChoice(null);
    setPaymentEntries([]);
    setError("");
  }

  function handleDeleteDraft(targetId: string) {
    try {
      const updated = savedDrafts.filter((d) => d.id !== targetId);
      localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(updated));
      setSavedDrafts(updated);
      if (targetId === draftId) {
        localStorage.removeItem(ACTIVE_DRAFT_ID_KEY);
        handleStartFreshDraft();
      }
    } catch {
      // ignore
    }
  }

  // Live search registered customers ONLY when user actually types something
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (customerMode !== "REGISTERED" || selectedCustomer || trimmed.length === 0) {
      setSearchResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/customers?q=${encodeURIComponent(trimmed)}`);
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

  // Derived Weight & Birds Totals (NO Labour Charge)
  const sumWeightKg = Number(
    entries.reduce((acc, row) => acc + row.weightKg, 0).toFixed(2)
  );
  const sumBirdsFromRows = entries.reduce((acc, row) => acc + row.birds, 0);
  const finalTotalBirds = weighingCompleted
    ? parseInt(manualTotalBirds, 10) || sumBirdsFromRows
    : sumBirdsFromRows;
  const averageWeight =
    finalTotalBirds > 0 ? Number((sumWeightKg / finalTotalBirds).toFixed(3)) : 0;

  // Derived Billing & Payment Totals (Labour charge removed)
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

  // Move to next input on Enter key inside Header Form
  function handleHeaderKeyDown(e: React.KeyboardEvent<HTMLFormElement>) {
    if (e.key !== "Enter") return;
    const target = e.target as HTMLElement;
    if (target.tagName !== "INPUT" && target.tagName !== "SELECT") return;

    const form = e.currentTarget;
    const focusables = Array.from(
      form.querySelectorAll<HTMLElement>(
        'input:not([disabled]):not([type="hidden"]), select:not([disabled]), button[type="submit"]'
      )
    );
    const idx = focusables.indexOf(target);
    if (idx > -1 && idx < focusables.length - 1) {
      const next = focusables[idx + 1];
      if (next.tagName !== "BUTTON") {
        e.preventDefault();
        next.focus();
      }
    }
  }

  // Header Save / Lock Handler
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
    if (branches.length > 0 && !branchId) {
      setError("Please select an assigned branch.");
      return;
    }
    if (parsedPaper <= 0) {
      setError("Please enter a valid Paper Price greater than 0.");
      return;
    }
    setHeaderLocked(true);
    setTimeout(() => weightInputRef.current?.focus(), 50);
  }

  function handleResetHeader() {
    handleDeleteDraft(draftId);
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
    weightInputRef.current?.focus();
  }

  function handleEditEntry(row: WeightRow) {
    setEditingSerial(row.serial);
    setInputWeight(String(row.weightKg));
    setInputBirds(String(row.birds));
    weightInputRef.current?.focus();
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

  // Final Submit Handler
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
          walkInPlace:
            customerMode === "WALK_IN" ? walkInPlace.trim() || "Walk-in" : null,
          walkInMobile: customerMode === "WALK_IN" ? walkInMobile.trim() : null,
          entryDate,
          timeIn,
          billingDate,
          branchId: branchId || null,
          shedNo: selectedFarm || null,
          vehicleNo: vehicleNo.trim() || null,
          paperPrice: parsedPaper,
          discountAmount: parsedDiscount,
          billingPrice,
          entries,
          totalWeightKg: sumWeightKg,
          totalBirds: finalTotalBirds,
          averageWeightKg: averageWeight,
          labourCharge: 0,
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

      // Remove completed draft from localStorage
      const remaining = savedDrafts.filter((d) => d.id !== draftId);
      localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(remaining));
      localStorage.removeItem(ACTIVE_DRAFT_ID_KEY);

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

  const selectedBranchName = activeBranch?.name || "Main Farm Branch";

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white">
              New Weighing &amp; Billing Slip
            </h1>
            <p className="text-sm text-slate-400">
              Auto-saves draft automatically while typing &bull; Select customer, branch &amp; farm, weigh crates, and settle
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleStartFreshDraft}
              className="px-4 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-sm font-semibold cursor-pointer"
            >
              + New Blank Slip
            </button>
            <button
              type="button"
              onClick={() => router.push("/dashboard")}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-medium text-white cursor-pointer"
            >
              &larr; Dashboard
            </button>
          </div>
        </div>

        {/* AUTO-SAVED DRAFTS BAR (EDIT / RESUME / DELETE) */}
        {savedDrafts.length > 0 && (
          <div className="bg-slate-900/90 border border-amber-500/30 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                Auto-Saved Drafts ({savedDrafts.length})
              </span>
              <span className="text-[11px] text-slate-400">
                Data stays safe even if you go back or refresh
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {savedDrafts.map((d) => {
                const label =
                  d.customerMode === "REGISTERED"
                    ? d.selectedCustomer?.name || "Unsaved Customer"
                    : d.walkInName || "Walk-In Draft";
                const isCurrent = d.id === draftId;
                return (
                  <div
                    key={d.id}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs ${
                      isCurrent
                        ? "bg-amber-500/15 border-amber-500 text-white"
                        : "bg-slate-950 border-slate-800 text-slate-300"
                    }`}
                  >
                    <span className="font-semibold">{label}</span>
                    <span className="text-slate-400">
                      ({d.entries.length} rows &bull; {d.updatedAt})
                    </span>
                    {!isCurrent && (
                      <button
                        type="button"
                        onClick={() => applyDraftToForm(d)}
                        className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
                      >
                        Edit
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteDraft(d.id)}
                      className="px-2 py-0.5 rounded bg-red-500/20 hover:bg-red-500/30 text-red-300 font-bold cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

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
                  setSearchQuery("");
                  setSearchResults([]);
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
                  setSearchQuery("");
                  setSearchResults([]);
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
                  Delete Draft
                </button>
              </div>
            )}
          </div>

          {!headerLocked ? (
            <form
              onSubmit={handleSaveHeader}
              onKeyDown={handleHeaderKeyDown}
              className="space-y-4"
            >
              {/* Customer Search (Only shows dropdown when typing; Prev Due hidden) or Walk-in Entry */}
              {customerMode === "REGISTERED" ? (
                <div className="relative">
                  <label className="block text-xs text-slate-400 mb-1">
                    Search Customer Name or Customer ID *
                  </label>
                  <input
                    type="text"
                    placeholder="Start typing customer name, village, or ID..."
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

                  {searchQuery.trim().length > 0 &&
                    searchResults.length > 0 &&
                    !selectedCustomer && (
                      <div className="mt-1 bg-slate-950 border border-slate-700 rounded-xl overflow-hidden divide-y divide-slate-800">
                        {searchResults.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              setSelectedCustomer(c);
                              setSearchResults([]);
                              setSearchQuery("");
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

              {/* Row 1: Date, Time In, Billing Date */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={entryDate}
                    onChange={(e) => setEntryDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Time In *</label>
                  <input
                    type="time"
                    required
                    value={timeIn}
                    onChange={(e) => setTimeIn(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Billing Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={billingDate}
                    onChange={(e) => setBillingDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
              </div>

              {/* Row 2: Assigned Branch, Farm Number (from Branch), Vehicle Number */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Branch *</label>
                  <select
                    required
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
                      <option value="">No Assigned Branch</option>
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
                    Farm Number
                  </label>
                  <select
                    value={selectedFarm}
                    onChange={(e) => setSelectedFarm(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  >
                    {availableFarms.length === 0 ? (
                      <option value="">No farms configured for branch</option>
                    ) : (
                      availableFarms.map((farm) => (
                        <option key={farm} value={farm}>
                          {farm}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Vehicle Number
                  </label>
                  <input
                    type="text"
                    placeholder="AP 07 XX 1234"
                    value={vehicleNo}
                    onChange={(e) => setVehicleNo(e.target.value.toUpperCase())}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
              </div>

              {/* Row 3: Paper Price, Discount Price, Billing Price */}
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
            /* Locked Summary View with Edit / Delete above */
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm bg-slate-950 p-4 rounded-xl border border-slate-800">
              <div>
                <span className="text-xs text-slate-400 block">Customer</span>
                <span className="font-bold text-white">
                  {customerMode === "REGISTERED" ? selectedCustomer?.name : walkInName}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-400 block">Date &amp; Time In</span>
                <span className="font-semibold text-slate-200">
                  {entryDate} &bull; {timeIn}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-400 block">Billing Date</span>
                <span className="font-semibold text-slate-200">{billingDate}</span>
              </div>
              <div>
                <span className="text-xs text-slate-400 block">Branch &amp; Farm</span>
                <span className="font-semibold text-slate-200">
                  {selectedBranchName} {selectedFarm ? `(${selectedFarm})` : ""}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-400 block">Vehicle No</span>
                <span className="font-semibold text-slate-200">{vehicleNo || "—"}</span>
              </div>
              <div>
                <span className="text-xs text-slate-400 block">Paper Price</span>
                <span className="font-semibold text-slate-200">
                  ₹{parsedPaper.toFixed(2)}
                </span>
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
                      ref={weightInputRef}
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
                    <label className="block text-xs text-slate-400 mb-1">
                      Birds Count
                    </label>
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

        {/* SECTION 3: FINAL TOTALS (NO LABOUR CHARGE), PAYMENT LOOP & OUTPUT ACTIONS */}
        {weighingCompleted && (
          <div className="bg-slate-900 border border-amber-500/30 rounded-2xl p-6 space-y-6">
            <h2 className="text-lg font-bold text-white border-b border-slate-800 pb-3">
              Bill Calculation &amp; Settlement
            </h2>

            {/* Final Weight, Manual/Auto Birds, Average Weight, Today's Bill */}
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
                  Today&apos;s Bill ({sumWeightKg} × ₹{billingPrice})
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