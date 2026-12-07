"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

interface BranchItem {
  id: string;
  branchCode: string;
  name: string;
  place: string;
  contactNo: string | null;
  farms: string[];
  isActive: boolean;
}

interface StaffUser {
  id: string;
  staffId: string;
  fullName: string;
  role: "ADMIN" | "ACCOUNTS_MANAGER" | "BILLING_SUPERVISOR";
  pin?: string | null;
  isActive: boolean;
  assignedBranchIds: string[];
  canSeeSensitiveData: boolean;
  canEditConfirmed: boolean;
}

interface CustomerPrivacyItem {
  id: string;
  uniqueCustomerId: string;
  name: string;
  place: string;
  hideFromAccounts: boolean;
}

export default function AdminSetupPage() {
  const router = useRouter();
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [branches, setBranches] = useState<BranchItem[]>([]);
  const [customers, setCustomers] = useState<CustomerPrivacyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // New Branch Form
  const [newBranchCode, setNewBranchCode] = useState("");
  const [newBranchName, setNewBranchName] = useState("");
  const [newBranchPlace, setNewBranchPlace] = useState("");
  const [newBranchContact, setNewBranchContact] = useState("");
  const [newBranchFarms, setNewBranchFarms] = useState("Farm 1, Farm 2");
  const [savingBranch, setSavingBranch] = useState(false);

  // Edit Branch Inline State
  const [editingBranchId, setEditingBranchId] = useState<string | null>(null);
  const [editBranchCode, setEditBranchCode] = useState("");
  const [editBranchName, setEditBranchName] = useState("");
  const [editBranchPlace, setEditBranchPlace] = useState("");
  const [editBranchContact, setEditBranchContact] = useState("");
  const [newFarmInputs, setNewFarmInputs] = useState<Record<string, string>>({});

  // New Staff Form
  const [staffId, setStaffId] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<"BILLING_SUPERVISOR" | "ACCOUNTS_MANAGER">(
    "BILLING_SUPERVISOR"
  );
  const [password, setPassword] = useState("");
  const [selectedBranches, setSelectedBranches] = useState<string[]>([]);
  const [creatingStaff, setCreatingStaff] = useState(false);

  // PIN visibility & inline reset state
  const [revealedPins, setRevealedPins] = useState<Record<string, boolean>>({});
  const [resetPinInputs, setResetPinInputs] = useState<Record<string, string>>({});
  const [editingPinUserId, setEditingPinUserId] = useState<string | null>(null);

  // Admin Self Account Security Form
  const [adminStaffId, setAdminStaffId] = useState("");
  const [adminFullName, setAdminFullName] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newAdminPassword, setNewAdminPassword] = useState("");
  const [savingAdminAccount, setSavingAdminAccount] = useState(false);

  async function loadAdminData() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/users");
      const text = await res.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        setError(`Server returned status ${res.status}. Verify app/api/admin/users/route.ts.`);
        setLoading(false);
        return;
      }

      if (!res.ok) {
        setError(data.error || `Error ${res.status}: Admin access denied.`);
      } else {
        const loadedUsers: StaffUser[] = data.users || [];
        setUsers(loadedUsers);
        setBranches(data.branches || []);
        setCustomers(data.customers || []);

        const currentAdmin = loadedUsers.find((u) => u.role === "ADMIN");
        if (currentAdmin) {
          setAdminStaffId(currentAdmin.staffId);
          setAdminFullName(currentAdmin.fullName);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load admin settings.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAdminData();
  }, []);

  async function handleCreateBranch(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");
    setSavingBranch(true);
    try {
      const farmsList = newBranchFarms
        .split(",")
        .map((f) => f.trim())
        .filter(Boolean);

      const res = await fetch("/api/admin/branches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchCode: newBranchCode,
          name: newBranchName,
          place: newBranchPlace,
          contactNo: newBranchContact,
          farms: farmsList,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to add branch.");
      } else {
        setMessage(`Branch "${data.branch.name}" added.`);
        setNewBranchCode("");
        setNewBranchName("");
        setNewBranchPlace("");
        setNewBranchContact("");
        setNewBranchFarms("Farm 1, Farm 2");
        await loadAdminData();
      }
    } catch {
      setError("Network error adding branch.");
    } finally {
      setSavingBranch(false);
    }
  }

  function startEditBranch(b: BranchItem) {
    setEditingBranchId(b.id);
    setEditBranchCode(b.branchCode);
    setEditBranchName(b.name);
    setEditBranchPlace(b.place);
    setEditBranchContact(b.contactNo || "");
  }

  async function handleSaveBranchEdit(branchId: string) {
    setError("");
    setMessage("");
    const res = await fetch("/api/admin/branches", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: branchId,
        branchCode: editBranchCode,
        name: editBranchName,
        place: editBranchPlace,
        contactNo: editBranchContact,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to update branch.");
    } else {
      setEditingBranchId(null);
      setMessage("Branch updated.");
      await loadAdminData();
    }
  }

  async function handleAddFarmToBranch(branch: BranchItem) {
    const farmName = (newFarmInputs[branch.id] || "").trim();
    if (!farmName) return;
    if (branch.farms.includes(farmName)) {
      setError(`"${farmName}" already exists under ${branch.name}.`);
      return;
    }

    setError("");
    const res = await fetch("/api/admin/branches", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: branch.id,
        farms: [...branch.farms, farmName],
      }),
    });
    if (res.ok) {
      setNewFarmInputs((prev) => ({ ...prev, [branch.id]: "" }));
      setMessage(`Added "${farmName}" to ${branch.name}.`);
      await loadAdminData();
    }
  }

  async function handleRemoveFarmFromBranch(branch: BranchItem, farmToRemove: string) {
    setError("");
    const res = await fetch("/api/admin/branches", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: branch.id,
        farms: branch.farms.filter((f) => f !== farmToRemove),
      }),
    });
    if (res.ok) {
      setMessage(`Removed "${farmToRemove}" from ${branch.name}.`);
      await loadAdminData();
    }
  }

  async function handleDeleteBranch(branch: BranchItem) {
    if (!window.confirm(`Delete branch "${branch.name}" (${branch.branchCode})?`)) {
      return;
    }
    setError("");
    setMessage("");
    const res = await fetch(`/api/admin/branches?id=${branch.id}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to delete branch.");
    } else {
      setMessage(`Branch "${branch.name}" deleted.`);
      await loadAdminData();
    }
  }

  function toggleNewBranch(branchId: string) {
    setSelectedBranches((prev) =>
      prev.includes(branchId) ? prev.filter((id) => id !== branchId) : [...prev, branchId]
    );
  }

  async function handleCreateStaff(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");
    setCreatingStaff(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          staffId,
          fullName,
          role,
          password,
          assignedBranchIds: role === "BILLING_SUPERVISOR" ? selectedBranches : [],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to create user.");
      } else {
        setMessage(`Staff account ${data.user.staffId} created.`);
        setStaffId("");
        setFullName("");
        setPassword("");
        setSelectedBranches([]);
        await loadAdminData();
      }
    } catch {
      setError("Network error creating staff account.");
    } finally {
      setCreatingStaff(false);
    }
  }

  async function updateStaffPermission(
    userId: string,
    payload: Record<string, unknown>
  ) {
    setError("");
    setMessage("");
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, ...payload }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to update permission.");
    } else {
      setMessage("Staff settings updated.");
      await loadAdminData();
    }
  }

  async function handleSaveNewPin(userId: string) {
    const newPin = (resetPinInputs[userId] || "").trim();
    if (!newPin) {
      setError("Enter a new PIN before saving.");
      return;
    }
    await updateStaffPermission(userId, { newPin });
    setEditingPinUserId(null);
    setResetPinInputs((prev) => ({ ...prev, [userId]: "" }));
    setRevealedPins((prev) => ({ ...prev, [userId]: true }));
  }

  async function handleDeleteStaff(u: StaffUser) {
    if (!window.confirm(`Delete staff user "${u.fullName}" (${u.staffId})?`)) return;
    setError("");
    const res = await fetch(`/api/admin/users?userId=${u.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to delete staff.");
    } else {
      setMessage(`Staff "${u.staffId}" deleted.`);
      await loadAdminData();
    }
  }

  async function toggleCustomerEncryption(customerId: string, hideFromAccounts: boolean) {
    setError("");
    setMessage("");
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        target: "CUSTOMER_VISIBILITY",
        customerId,
        hideFromAccounts,
      }),
    });
    if (res.ok) {
      setMessage("Customer encryption setting updated.");
      await loadAdminData();
    }
  }

  async function handleUpdateAdminAccount(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");
    setSavingAdminAccount(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: "SELF_ACCOUNT",
          staffId: adminStaffId,
          fullName: adminFullName,
          currentPassword,
          newPassword: newAdminPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to update Admin credentials.");
      } else {
        setMessage(data.message || "Admin credentials updated. Redirecting to login...");
        setCurrentPassword("");
        setNewAdminPassword("");
        setTimeout(async () => {
          await fetch("/api/auth/logout", { method: "POST" });
          router.push("/login");
          router.refresh();
        }, 1200);
      }
    } catch {
      setError("Network error updating Admin credentials.");
    } finally {
      setSavingAdminAccount(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center">
        Loading Admin Setup...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">
              Admin Setup &amp; Branch / Farm Management
            </h1>
            <p className="text-sm text-slate-400">
              Manage branches &amp; farms (for bill shed selection), supervisor branch access, and encryption permissions
            </p>
          </div>
          <button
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
        {message && (
          <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm">
            {message}
          </div>
        )}

        {/* SECTION 1: BRANCHES & FARMS MANAGEMENT */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-6">
          <div>
            <h2 className="text-lg font-bold text-white">
              1. Branches &amp; Farms Setup
            </h2>
            <p className="text-xs text-slate-400">
              Add farms (e.g. Farm 1, Farm 2) under each branch so they appear automatically when entering Shed / Farm details on a bill
            </p>
          </div>

          <form
            onSubmit={handleCreateBranch}
            className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-4"
          >
            <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400">
              + Add New Branch
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
              <input
                type="text"
                required
                placeholder="Code (e.g. KPF-1)"
                value={newBranchCode}
                onChange={(e) => setNewBranchCode(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm text-white uppercase"
              />
              <input
                type="text"
                required
                placeholder="Branch Name"
                value={newBranchName}
                onChange={(e) => setNewBranchName(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm text-white"
              />
              <input
                type="text"
                required
                placeholder="Place / Town"
                value={newBranchPlace}
                onChange={(e) => setNewBranchPlace(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm text-white"
              />
              <input
                type="text"
                placeholder="Contact No (Optional)"
                value={newBranchContact}
                onChange={(e) => setNewBranchContact(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm text-white"
              />
              <input
                type="text"
                placeholder="Farms (Farm 1, Farm 2)"
                value={newBranchFarms}
                onChange={(e) => setNewBranchFarms(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm text-white"
              />
            </div>
            <button
              type="submit"
              disabled={savingBranch}
              className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer"
            >
              {savingBranch ? "Saving Branch..." : "Add Branch"}
            </button>
          </form>

          <div className="space-y-4">
            {branches.length === 0 ? (
              <p className="text-sm text-slate-500">
                No branches configured yet. Use the form above to add your first branch.
              </p>
            ) : (
              branches.map((b) => (
                <div
                  key={b.id}
                  className="border border-slate-800 rounded-xl p-5 bg-slate-950/50 space-y-4"
                >
                  {editingBranchId === b.id ? (
                    <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-center">
                      <input
                        type="text"
                        value={editBranchCode}
                        onChange={(e) => setEditBranchCode(e.target.value)}
                        className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white uppercase"
                      />
                      <input
                        type="text"
                        value={editBranchName}
                        onChange={(e) => setEditBranchName(e.target.value)}
                        className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
                      />
                      <input
                        type="text"
                        value={editBranchPlace}
                        onChange={(e) => setEditBranchPlace(e.target.value)}
                        className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
                      />
                      <input
                        type="text"
                        placeholder="Contact No"
                        value={editBranchContact}
                        onChange={(e) => setEditBranchContact(e.target.value)}
                        className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleSaveBranchEdit(b.id)}
                          className="px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingBranchId(null)}
                          className="px-3 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <span className="font-mono text-xs px-2 py-0.5 rounded bg-amber-500/15 text-amber-400 mr-2">
                          {b.branchCode}
                        </span>
                        <span className="font-bold text-white text-base">{b.name}</span>
                        <span className="text-xs text-slate-400 ml-2">
                          &bull; {b.place} {b.contactNo ? `• Ph: ${b.contactNo}` : ""}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => startEditBranch(b)}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-400 text-xs font-semibold cursor-pointer"
                        >
                          Edit Branch
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteBranch(b)}
                          className="px-3 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-400 text-xs font-semibold cursor-pointer"
                        >
                          Delete Branch
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-400 mr-1">
                      Farms under {b.name}:
                    </span>
                    {b.farms.length === 0 ? (
                      <span className="text-xs text-slate-500 italic">No farms added yet</span>
                    ) : (
                      b.farms.map((farm) => (
                        <span
                          key={farm}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-900 border border-slate-700 text-xs font-semibold text-emerald-300"
                        >
                          {farm}
                          <button
                            type="button"
                            onClick={() => handleRemoveFarmFromBranch(b, farm)}
                            title="Remove Farm"
                            className="text-slate-400 hover:text-red-400 font-bold cursor-pointer"
                          >
                            &times;
                          </button>
                        </span>
                      ))
                    )}

                    <div className="inline-flex items-center gap-1.5 ml-auto">
                      <input
                        type="text"
                        placeholder="e.g. Farm 3"
                        value={newFarmInputs[b.id] || ""}
                        onChange={(e) =>
                          setNewFarmInputs((prev) => ({
                            ...prev,
                            [b.id]: e.target.value,
                          }))
                        }
                        className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white w-32"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddFarmToBranch(b)}
                        className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                      >
                        + Add Farm
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* SECTION 2: CREATE SUPERVISOR OR ACCOUNTS USER */}
        <form
          onSubmit={handleCreateStaff}
          className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4"
        >
          <h2 className="text-lg font-bold text-white">
            2. Create Supervisor or Accounts Manager Login
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Staff ID *</label>
              <input
                type="text"
                required
                placeholder="e.g. SUP-01"
                value={staffId}
                onChange={(e) => setStaffId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white uppercase"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Full Name *</label>
              <input
                type="text"
                required
                placeholder="Supervisor / Accountant Name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Role *</label>
              <select
                value={role}
                onChange={(e) =>
                  setRole(e.target.value as "BILLING_SUPERVISOR" | "ACCOUNTS_MANAGER")
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
              >
                <option value="BILLING_SUPERVISOR">Supervisor (Multi-Branch Billing)</option>
                <option value="ACCOUNTS_MANAGER">Accounts Manager (Read-Only)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">
                {role === "BILLING_SUPERVISOR" ? "Supervisor PIN *" : "Password *"}
              </label>
              <input
                type="text"
                required
                placeholder={role === "BILLING_SUPERVISOR" ? "e.g. 1234" : "Set password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
              />
            </div>
          </div>

          {role === "BILLING_SUPERVISOR" && branches.length > 0 && (
            <div>
              <span className="block text-xs text-slate-400 mb-2">
                Assign Multiple Branches to this Supervisor:
              </span>
              <div className="flex flex-wrap gap-2">
                {branches.map((b) => {
                  const checked = selectedBranches.includes(b.id);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => toggleNewBranch(b.id)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                        checked
                          ? "bg-amber-500 text-slate-950 border-amber-500"
                          : "bg-slate-950 text-slate-300 border-slate-800"
                      }`}
                    >
                      {checked ? "✓ " : "+ "}
                      {b.name} ({b.branchCode})
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={creatingStaff}
            className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer"
          >
            {creatingStaff ? "Creating..." : "Create Staff Account"}
          </button>
        </form>

        {/* SECTION 3: STAFF MULTI-BRANCH, PIN VIEW & PERMISSION TOGGLES */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-800">
            <h2 className="font-bold text-white">
              3. Staff Branch Access, PINs &amp; Decryption / Write Overrides
            </h2>
          </div>
          <div className="divide-y divide-slate-800">
            {users.map((u) => (
              <div
                key={u.id}
                className="p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-white">{u.fullName}</span>
                    <span className="font-mono text-xs text-amber-400">({u.staffId})</span>
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-[11px] font-semibold text-slate-300">
                      {u.role}
                    </span>

                    {u.role === "BILLING_SUPERVISOR" && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-slate-950 border border-slate-800">
                        <span className="text-[11px] text-slate-400">PIN:</span>
                        <span className="font-mono text-xs font-bold text-amber-400">
                          {revealedPins[u.id]
                            ? u.pin || "Click Reset PIN"
                            : "••••"}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedPins((prev) => ({
                              ...prev,
                              [u.id]: !prev[u.id],
                            }))
                          }
                          className="text-[11px] px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                        >
                          {revealedPins[u.id] ? "Hide" : "Show"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setEditingPinUserId(
                              editingPinUserId === u.id ? null : u.id
                            )
                          }
                          className="text-[11px] px-2 py-0.5 rounded bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 cursor-pointer"
                        >
                          Reset PIN
                        </button>
                      </div>
                    )}
                  </div>

                  {editingPinUserId === u.id && (
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        placeholder="Enter new PIN (e.g. 1234)"
                        value={resetPinInputs[u.id] || ""}
                        onChange={(e) =>
                          setResetPinInputs((prev) => ({
                            ...prev,
                            [u.id]: e.target.value,
                          }))
                        }
                        className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white font-mono w-44"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveNewPin(u.id)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                      >
                        Save PIN
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingPinUserId(null)}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}

                  {u.role === "BILLING_SUPERVISOR" && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {branches.map((b) => {
                        const assigned = u.assignedBranchIds.includes(b.id);
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => {
                              const nextBranches = assigned
                                ? u.assignedBranchIds.filter((id) => id !== b.id)
                                : [...u.assignedBranchIds, b.id];
                              updateStaffPermission(u.id, {
                                assignedBranchIds: nextBranches,
                              });
                            }}
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                              assigned
                                ? "bg-emerald-600/20 text-emerald-400 border border-emerald-500/40"
                                : "bg-slate-950 text-slate-500 border border-slate-800"
                            }`}
                          >
                            {assigned ? "✓ " : "+ "}
                            {b.name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {u.role !== "ADMIN" && (
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        updateStaffPermission(u.id, {
                          canSeeSensitiveData: !u.canSeeSensitiveData,
                        })
                      }
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                        u.canSeeSensitiveData
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-800 text-slate-300"
                      }`}
                    >
                      {u.canSeeSensitiveData
                        ? "Decrypted Access: ON"
                        : "Encrypted (Masked): ON"}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        updateStaffPermission(u.id, {
                          canEditConfirmed: !u.canEditConfirmed,
                        })
                      }
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                        u.canEditConfirmed
                          ? "bg-amber-500 text-slate-950"
                          : "bg-slate-800 text-slate-300"
                      }`}
                    >
                      {u.canEditConfirmed ? "Write/Edit Override: ON" : "Write Override: OFF"}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteStaff(u)}
                      className="px-3 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-400 text-xs font-bold cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* SECTION 4: CUSTOMER PRIVACY LOCK */}
        {customers.length > 0 && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-800">
              <h2 className="font-bold text-white">
                4. Customer Data Encryption Lock (Hide from Accounts Manager)
              </h2>
            </div>
            <div className="divide-y divide-slate-800">
              {customers.map((c) => (
                <div
                  key={c.id}
                  className="px-6 py-3.5 flex items-center justify-between text-sm"
                >
                  <div>
                    <span className="font-semibold text-white">{c.name}</span>{" "}
                    <span className="font-mono text-xs text-amber-400">
                      ({c.uniqueCustomerId})
                    </span>
                    <span className="text-xs text-slate-400 ml-2">&bull; {c.place}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleCustomerEncryption(c.id, !c.hideFromAccounts)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                      c.hideFromAccounts
                        ? "bg-rose-600 text-white"
                        : "bg-slate-800 text-slate-300"
                    }`}
                  >
                    {c.hideFromAccounts
                      ? "Encrypted from Accounts"
                      : "Visible to Accounts"}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SECTION 5: ADMIN OWN USERNAME & PASSWORD SETTINGS */}
        <form
          onSubmit={handleUpdateAdminAccount}
          className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4"
        >
          <div>
            <h2 className="text-lg font-bold text-white">
              5. Admin Account Security (Change Own Username &amp; Password)
            </h2>
            <p className="text-xs text-slate-400">
              Update your Admin Staff ID (login username), display name, or password. You will be signed out automatically after saving.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Admin Username (Staff ID) *
              </label>
              <input
                type="text"
                required
                value={adminStaffId}
                onChange={(e) => setAdminStaffId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white uppercase font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Admin Full Name *
              </label>
              <input
                type="text"
                required
                value={adminFullName}
                onChange={(e) => setAdminFullName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Current Password *
              </label>
              <input
                type="password"
                required
                placeholder="Required to confirm"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">
                New Password (Optional)
              </label>
              <input
                type="password"
                placeholder="Leave blank to keep same"
                value={newAdminPassword}
                onChange={(e) => setNewAdminPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingAdminAccount}
            className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer"
          >
            {savingAdminAccount ? "Updating..." : "Update Admin Username & Password"}
          </button>
        </form>
      </div>
    </div>
  );
}