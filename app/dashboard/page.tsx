import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/security/session";
import Navbar from "@/components/Navbar";

export default async function DashboardPage() {
  const session = await getServerSession();
  if (!session) {
    redirect("/login");
  }

  const isAdmin = session.role === "ADMIN";
  const isAccountsOrAdmin =
    session.role === "ADMIN" || session.role === "ACCOUNTS_MANAGER";

  const actions = [
    {
      title: "New Weighing & Bill",
      description: "Weigh bird crates, apply daily paper rate, and generate slip",
      href: "/billing/new",
      badge: "Primary",
      highlight: true,
      visible: true,
    },
    {
      title: "Customers & Payment Entry",
      description: "Search shops & traders, view individual ledger, or record payment",
      href: "/customers",
      badge: "Ledger",
      highlight: false,
      visible: true,
    },
    {
      title: "All Bills & Pending Rates",
      description: "Search past slips, reprint receipts, or finalize pending-rate bills",
      href: "/bills",
      badge: "Slips",
      highlight: false,
      visible: true,
    },
    {
      title: "Financial Reports & Totals",
      description: "Restricted summary of daily sales, collections, and total dues",
      href: "/reports",
      badge: "Restricted",
      highlight: false,
      visible: isAccountsOrAdmin,
    },
    {
      title: "Admin & Rate Setup",
      description: "Update daily paper rate, branches, labour charges, and staff logins",
      href: "/admin",
      badge: "Admin",
      highlight: false,
      visible: isAdmin,
    },
  ].filter((item) => item.visible);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Navbar
        fullName={session.fullName}
        role={session.role}
        staffId={session.staffId}
      />

      <main className="max-w-5xl mx-auto py-10 px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Clean Welcome Header (No sensitive figures) */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
              Krishna Poultry Farms &bull; Operations Console
            </p>
            <h1 className="text-2xl font-bold text-white mt-1">
              Welcome, {session.fullName}
            </h1>
            <p className="text-sm text-slate-400 mt-0.5">
              Select an action below to start billing, manage customers, or record payments.
            </p>
          </div>

          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300 self-start sm:self-center">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span>{session.staffId}</span>
            <span>&bull;</span>
            <span>{session.role.replace("_", " ")}</span>
          </div>
        </div>

        {/* Action Button Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          {actions.map((action) => (
            <Link
              key={action.href}
              href={action.href}
              className={`group rounded-2xl p-6 border transition flex flex-col justify-between gap-4 ${
                action.highlight
                  ? "bg-amber-500 border-amber-400 text-slate-950 hover:bg-amber-400"
                  : "bg-slate-900 border-slate-800 text-white hover:border-amber-500/50 hover:bg-slate-900/80"
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-md ${
                    action.highlight
                      ? "bg-slate-950/15 text-slate-950"
                      : "bg-slate-800 text-amber-400"
                  }`}
                >
                  {action.badge}
                </span>
                <span
                  className={`text-lg font-bold transition-transform group-hover:translate-x-1 ${
                    action.highlight ? "text-slate-950" : "text-slate-400"
                  }`}
                >
                  &rarr;
                </span>
              </div>

              <div>
                <h2
                  className={`text-xl font-extrabold ${
                    action.highlight ? "text-slate-950" : "text-white"
                  }`}
                >
                  {action.title}
                </h2>
                <p
                  className={`text-sm mt-1 ${
                    action.highlight ? "text-slate-900 font-medium" : "text-slate-400"
                  }`}
                >
                  {action.description}
                </p>
              </div>
            </Link>
          ))}
        </div>
      </main>
    </div>
  );
}