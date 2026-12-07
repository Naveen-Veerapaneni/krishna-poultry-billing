"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

interface NavbarProps {
  fullName: string;
  role: "ADMIN" | "ACCOUNTS_MANAGER" | "BILLING_SUPERVISOR";
  staffId: string;
}

export default function Navbar({ fullName, role, staffId }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const isDashboard = pathname === "/dashboard";

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const navItems = [
    { href: "/dashboard", label: "Dashboard" },
    { href: "/billing/new", label: "+ New Weigh / Bill" },
    { href: "/customers", label: "Customers" },
    ...(role === "ADMIN" ? [{ href: "/admin", label: "Admin Setup" }] : []),
  ];

  return (
    <header className="bg-slate-900 border-b border-slate-800 sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-amber-500 text-slate-950 font-extrabold text-sm">
              KPF
            </span>
            <span className="font-bold text-white tracking-tight hidden sm:inline">
              KRISHNA POULTRY FARMS
            </span>
          </Link>

          {!isDashboard && (
            <nav className="flex items-center gap-1 sm:gap-2">
              {navItems.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`px-3 py-2 rounded-lg text-sm font-medium transition ${
                      active
                        ? "bg-amber-500/15 text-amber-400 border border-amber-500/30"
                        : "text-slate-300 hover:text-white hover:bg-slate-800"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          )}
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right hidden md:block">
            <p className="text-sm font-semibold text-white leading-tight">{fullName}</p>
            <p className="text-xs text-slate-400">
              {staffId} &bull; {role.replace("_", " ")}
            </p>
          </div>
          <button
            onClick={handleLogout}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-red-500/20 hover:text-red-300 border border-slate-700 text-slate-300 text-xs font-semibold transition cursor-pointer"
          >
            Logout
          </button>
        </div>
      </div>
    </header>
  );
}