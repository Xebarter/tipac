"use client";

import { useState, useEffect } from "react";
import { Menu, X, Shield, ShieldCheck } from "lucide-react";
import { SidebarContent } from "./Sidebar";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function Header() {
  const [isOpen, setIsOpen] = useState(false);
  const pathname = usePathname();
  const onVerifyPage = pathname?.startsWith("/admin/verify");

  // Lock body scroll when drawer is open
  useEffect(() => {
    document.body.style.overflow = isOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  // Close drawer on route change
  useEffect(() => {
    setIsOpen(false);
  }, [pathname]);

  return (
    <>
      {/* Mobile-only sticky top bar */}
      <header className="lg:hidden sticky top-0 z-50 flex items-center justify-between gap-2 px-3 h-14 bg-gradient-to-r from-[hsl(270,76%,22%)] to-[hsl(270,76%,30%)] shadow-lg pt-[env(safe-area-inset-top)]">
        <Link href="/admin/verify" className="flex min-w-0 items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/15">
            <Shield className="h-4 w-4 text-white" />
          </div>
          <span className="truncate text-base font-bold tracking-tight text-white">
            TIPAC <span className="text-xs font-medium uppercase text-white/60">Admin</span>
          </span>
        </Link>

        <div className="flex shrink-0 items-center gap-1.5">
          <Link
            href="/admin/verify"
            className={`inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition-colors active:scale-[0.98] ${
              onVerifyPage
                ? "bg-white text-[hsl(270,76%,22%)]"
                : "bg-emerald-500 text-white shadow-md shadow-emerald-900/30 hover:bg-emerald-400"
            }`}
            aria-label="Verify ticket"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>Verify</span>
          </Link>
          <button
            type="button"
            onClick={() => setIsOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            aria-expanded={isOpen}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-white/80 transition-colors hover:bg-white/10 hover:text-white"
          >
            {isOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </header>

      {/* Backdrop */}
      {isOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/50 backdrop-blur-sm"
          style={{ top: 56 }}
          onClick={() => setIsOpen(false)}
        />
      )}

      {/* Slide-in navigation drawer */}
      <div
        className={`lg:hidden fixed left-0 z-50 w-[min(18rem,86vw)] bg-gradient-to-b from-[hsl(270,76%,22%)] to-[hsl(270,76%,16%)] transition-transform duration-300 ease-in-out ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
        style={{ top: 56, height: "calc(100dvh - 56px)" }}
      >
        <SidebarContent onNavClick={() => setIsOpen(false)} />
      </div>

      {/* Mobile bottom priority bar — Verify Ticket first */}
      <nav
        className="lg:hidden fixed inset-x-0 bottom-0 z-40 border-t border-gray-200/80 bg-white/95 backdrop-blur-md shadow-[0_-8px_30px_rgba(15,23,42,0.08)]"
        aria-label="Mobile quick actions"
      >
        <div className="mx-auto flex max-w-lg items-stretch gap-1 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2">
          <Link
            href="/admin/verify"
            className={`flex flex-[1.35] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2.5 text-center transition-colors active:scale-[0.98] ${
              onVerifyPage
                ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/25"
                : "bg-emerald-500 text-white shadow-md shadow-emerald-500/20"
            }`}
          >
            <ShieldCheck className="h-5 w-5" />
            <span className="text-[11px] font-bold leading-none">Verify Ticket</span>
          </Link>
          <Link
            href="/admin/dashboard"
            className={`flex flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2.5 text-center transition-colors ${
              pathname === "/admin/dashboard" ? "bg-purple-50 text-purple-700" : "text-gray-600 hover:bg-gray-50"
            }`}
          >
            <Shield className="h-5 w-5" />
            <span className="text-[11px] font-semibold leading-none">Home</span>
          </Link>
          <Link
            href="/admin/tickets"
            className={`flex flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2.5 text-center transition-colors ${
              pathname?.startsWith("/admin/tickets")
                ? "bg-amber-50 text-amber-700"
                : "text-gray-600 hover:bg-gray-50"
            }`}
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z"
              />
            </svg>
            <span className="text-[11px] font-semibold leading-none">Tickets</span>
          </Link>
          <Link
            href="/admin/events"
            className={`flex flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2.5 text-center transition-colors ${
              pathname?.startsWith("/admin/events")
                ? "bg-violet-50 text-violet-700"
                : "text-gray-600 hover:bg-gray-50"
            }`}
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
              />
            </svg>
            <span className="text-[11px] font-semibold leading-none">Events</span>
          </Link>
        </div>
      </nav>
    </>
  );
}
