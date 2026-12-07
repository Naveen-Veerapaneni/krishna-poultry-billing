"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

interface CustomerRow {
  id: string;
  uniqueCustomerId: string;
  name: string;
  place: string;
  category: "WHOLESALE_TRADER" | "LOCAL_SHOP" | "WALK_IN";
  profilePictureUrl: string | null;
  mobileDisplay: string;
  whatsappDisplay: string;
  currentBalance: number;
  isVerifiedProfile: boolean;
}

interface WalkInBillRow {
  id: string;
  billNumber: string;
  walkInName: string;
  walkInPlace: string;
  walkInMobile: string;
  totalWeightKg: number;
  totalBillAmount: number;
  closingTotalDue: number;
  billedAt: string;
}

export default function CustomersPage() {
  const router = useRouter();
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [walkInBills, setWalkInBills] = useState<WalkInBillRow[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  const [showAddForm, setShowAddForm] = useState(false);
  const [name, setName] = useState("");
  const [place, setPlace] = useState("");
  const [customCustomerId, setCustomCustomerId] = useState("");
  const [category, setCategory] = useState<"WHOLESALE_TRADER" | "LOCAL_SHOP" | "WALK_IN">(
    "LOCAL_SHOP"
  );
  const [mobile, setMobile] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [openingBalance, setOpeningBalance] = useState("0");
  const [profilePhoto, setProfilePhoto] = useState<File | null>(null);
  const [linkWalkInBillId, setLinkWalkInBillId] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  async function fetchCustomers(q: string) {
    setLoading(true);
    try {
      const res = await fetch(`/api/customers?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      setCustomers(data.customers || []);
      setWalkInBills(data.walkInBills || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchCustomers(search);
    }, 200);
    return () => clearTimeout(timer);
  }, [search]);

  function openConvertWalkIn(w: WalkInBillRow) {
    setName(w.walkInName);
    setPlace(w.walkInPlace || "Local");
    setMobile(w.walkInMobile || "");
    setWhatsapp(w.walkInMobile || "");
    setOpeningBalance(String(w.closingTotalDue));
    setCategory("WALK_IN");
    setLinkWalkInBillId(w.id);
    setShowAddForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleCreateCustomer(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    setSaving(true);

    try {
      const formData = new FormData();
      formData.append("name", name);
      formData.append("place", place);
      if (customCustomerId.trim()) formData.append("uniqueCustomerId", customCustomerId.trim());
      formData.append("category", category);
      formData.append("mobile", mobile);
      if (whatsapp.trim()) formData.append("whatsapp", whatsapp.trim());
      formData.append("openingBalance", openingBalance || "0");
      if (linkWalkInBillId) formData.append("linkWalkInBillId", linkWalkInBillId);
      if (profilePhoto) formData.append("profilePhoto", profilePhoto);

      const res = await fetch("/api/customers", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "Failed to register customer.");
        setSaving(false);
        return;
      }

      setName("");
      setPlace("");
      setCustomCustomerId("");
      setMobile("");
      setWhatsapp("");
      setOpeningBalance("0");
      setProfilePhoto(null);
      setLinkWalkInBillId("");
      setShowAddForm(false);
      setSaving(false);
      fetchCustomers(search);
    } catch {
      setFormError("Network error while registering customer.");
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white">Customer Profiles &amp; Ledgers</h1>
            <p className="text-sm text-slate-400">
              Unique verified customer profiles, monthly weights, billing records, and payments
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => router.push("/dashboard")}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-medium text-white cursor-pointer"
            >
              &larr; Dashboard
            </button>
            <button
              onClick={() => {
                setLinkWalkInBillId("");
                setShowAddForm((prev) => !prev);
              }}
              className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer"
            >
              {showAddForm ? "Close Form" : "+ Add Customer Profile"}
            </button>
          </div>
        </div>

        {showAddForm && (
          <form
            onSubmit={handleCreateCustomer}
            className="bg-slate-900 border border-amber-500/30 rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-white">
                {linkWalkInBillId
                  ? "Convert Walk-in Customer to Permanent Profile"
                  : "Register New Customer Profile"}
              </h2>
              {linkWalkInBillId && (
                <span className="text-xs px-2.5 py-1 rounded bg-emerald-500/15 text-emerald-400">
                  Walk-in bill will be linked automatically
                </span>
              )}
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-sm">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Full / Shop Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Sri Venkateswara Chicken Center"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Place / Village *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Guntur"
                  value={place}
                  onChange={(e) => setPlace(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Customer ID (Optional — Auto if blank)
                </label>
                <input
                  type="text"
                  placeholder="e.g. KPF-CUST-0001"
                  value={customCustomerId}
                  onChange={(e) => setCustomCustomerId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Mobile Number (10-digit) *
                </label>
                <input
                  type="tel"
                  required
                  placeholder="9876543210"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  WhatsApp Number *
                </label>
                <input
                  type="tel"
                  required
                  placeholder="9876543210"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) =>
                    setCategory(
                      e.target.value as "WHOLESALE_TRADER" | "LOCAL_SHOP" | "WALK_IN"
                    )
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                >
                  <option value="LOCAL_SHOP">Local Chicken Shop</option>
                  <option value="WHOLESALE_TRADER">Wholesale Trader</option>
                  <option value="WALK_IN">Regular Walk-in</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Customer Profile Photo
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setProfilePhoto(e.target.files?.[0] || null)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Initial Pending Balance (₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={openingBalance}
                  onChange={(e) => setOpeningBalance(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold text-sm cursor-pointer"
            >
              {saving ? "Saving Profile..." : "Save Customer Profile"}
            </button>
          </form>
        )}

        {/* Search Input */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <input
            type="text"
            placeholder="Search unique customer profiles by name, place, Customer ID, or mobile..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-800 text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
          />
        </div>

        {/* Customer Profile Cards Grid */}
        {loading ? (
          <div className="text-center py-10 text-slate-400">Loading customer profiles...</div>
        ) : customers.length === 0 ? (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-slate-500">
            No customer profiles found. Click &ldquo;+ Add Customer Profile&rdquo; above to create one.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {customers.map((c) => (
              <Link
                key={c.id}
                href={`/customers/${c.id}`}
                className="bg-slate-900 border border-slate-800 hover:border-amber-500/50 rounded-2xl p-5 flex flex-col justify-between gap-4 transition"
              >
                <div className="flex items-center gap-3.5">
                  {c.profilePictureUrl ? (
                    <img
                      src={c.profilePictureUrl}
                      alt={c.name}
                      className="w-12 h-12 rounded-full object-cover border border-slate-700"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 font-extrabold text-lg">
                      {c.name.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <span className="font-mono text-xs text-amber-400 block">
                      {c.uniqueCustomerId}
                    </span>
                    <h2 className="font-bold text-white truncate">{c.name}</h2>
                    <p className="text-xs text-slate-400 truncate">
                      {c.place} &bull; {c.mobileDisplay}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-800">
                  <div>
                    <span className="text-[11px] uppercase text-slate-500 block">
                      Pending Balance
                    </span>
                    <span
                      className={`font-extrabold text-base ${
                        c.currentBalance > 0 ? "text-rose-400" : "text-emerald-400"
                      }`}
                    >
                      ₹{c.currentBalance.toFixed(2)}
                    </span>
                  </div>
                  <span className="px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-semibold text-white">
                    Open Profile &rarr;
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}

        {/* Walk-in Bills Section (Convert Walk-in to Customer Database) */}
        {walkInBills.length > 0 && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-800">
              <h2 className="font-bold text-white">
                Unlinked Walk-in Customer Bills ({walkInBills.length})
              </h2>
              <p className="text-xs text-slate-400">
                Add any walk-in customer to the permanent database and attach their bills to their profile
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-950/60 text-slate-400 text-xs uppercase border-b border-slate-800">
                  <tr>
                    <th className="px-6 py-3">Bill No</th>
                    <th className="px-6 py-3">Walk-in Name</th>
                    <th className="px-6 py-3">Place / Mobile</th>
                    <th className="px-6 py-3 text-right">Weight</th>
                    <th className="px-6 py-3 text-right">Due</th>
                    <th className="px-6 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {walkInBills.map((w) => (
                    <tr key={w.id} className="hover:bg-slate-800/40">
                      <td className="px-6 py-3 font-mono text-amber-400">{w.billNumber}</td>
                      <td className="px-6 py-3 font-semibold text-white">{w.walkInName}</td>
                      <td className="px-6 py-3 text-slate-400">
                        {w.walkInPlace} {w.walkInMobile ? `• ${w.walkInMobile}` : ""}
                      </td>
                      <td className="px-6 py-3 text-right text-slate-200">
                        {w.totalWeightKg.toFixed(2)} kg
                      </td>
                      <td className="px-6 py-3 text-right font-bold text-rose-400">
                        ₹{w.closingTotalDue.toFixed(2)}
                      </td>
                      <td className="px-6 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openConvertWalkIn(w)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                        >
                          + Save to Customer Profile
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}