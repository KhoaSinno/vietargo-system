"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Box,
  Boxes,
  Database,
  FileSignature,
  FolderArchive,
  Layers,
  LayoutDashboard,
  LogOut,
  MoreHorizontal,
  Package,
  ShieldAlert,
  Ship,
  Users,
  X,
} from "lucide-react";
import type { SessionPayload } from "@/lib/auth";
import { ROLE_LABELS_VI } from "@/lib/rbac";
import { apiFetch } from "@/lib/api-client";
import { getAdminNavItems, type AdminNavIconKey } from "@/lib/admin-nav";

const ICON_MAP: Record<AdminNavIconKey, React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  shipments: Package,
  documents: FolderArchive,
  commercial: FileSignature,
  packaging: Boxes,
  approvals: ShieldAlert,
  catalog: Database,
  users: Users,
};

interface MobileBottomNavProps {
  session: SessionPayload;
}

export function MobileBottomNav({ session }: MobileBottomNavProps) {
  const pathname = usePathname() || "";
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const allItems = getAdminNavItems(session.role);
  const primaryItems = allItems.filter((i) => i.primaryMobile).slice(0, 4);
  const secondaryItems = allItems.filter(
    (i) => !primaryItems.some((p) => p.href === i.href)
  );

  useEffect(() => {
    if (!drawerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [drawerOpen]);

  const handleLogout = async () => {
    setDrawerOpen(false);
    await apiFetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  const isRouteActive = (href: string) =>
    href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);

  const isSecondaryActive = secondaryItems.some((item) =>
    isRouteActive(item.href)
  );

  return (
    <>
      {/* Fixed Bottom Navigation Bar (< lg only, hidden on print & when virtual keyboard shrinks viewport) */}
      <nav
        aria-label="Điều hướng Quản trị Mobile"
        className="mobile-keyboard-hide fixed inset-x-0 bottom-0 z-40 border-t border-[#e9e2d5] bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(0,0,0,0.06)] backdrop-blur-md lg:hidden print:hidden"
      >
        <div className="mx-auto grid h-16 max-w-lg grid-cols-5 items-center px-1">
          {primaryItems.map((item) => {
            const Icon = ICON_MAP[item.icon];
            const active = isRouteActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-bold transition ${
                  active
                    ? "text-[#217d3d]"
                    : "text-slate-500 active:bg-stone-100"
                }`}
              >
                <span
                  className={`flex h-7 w-11 items-center justify-center rounded-full transition ${
                    active ? "bg-[#eef7f1] text-[#217d3d]" : ""
                  }`}
                >
                  <Icon className="h-4.5 w-4.5" />
                </span>
                <span className="truncate leading-tight">{item.shortLabel}</span>
              </Link>
            );
          })}

          {/* If STAFF has only 3 primary items, add quick 3D Container tab in slot 4 */}
          {primaryItems.length < 4 && (
            <Link
              href="/container-packing"
              className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-bold text-slate-500 transition active:bg-stone-100"
            >
              <span className="flex h-7 w-11 items-center justify-center rounded-full">
                <Box className="h-4.5 w-4.5" />
              </span>
              <span className="truncate leading-tight">Xếp 3D</span>
            </Link>
          )}

          {/* Slot 5: "Thêm" Sheet Trigger */}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-expanded={drawerOpen}
            aria-label="Mở thêm menu quản trị"
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-bold transition ${
              drawerOpen || isSecondaryActive
                ? "text-[#217d3d]"
                : "text-slate-500 active:bg-stone-100"
            }`}
          >
            <span
              className={`flex h-7 w-11 items-center justify-center rounded-full transition ${
                drawerOpen || isSecondaryActive
                  ? "bg-[#eef7f1] text-[#217d3d]"
                  : ""
              }`}
            >
              <MoreHorizontal className="h-5 w-5" />
            </span>
            <span className="truncate leading-tight">Thêm</span>
          </button>
        </div>
      </nav>

      {/* Bottom Sheet "Thêm" Drawer */}
      {drawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menu quản trị VietArgo"
          onClick={() => setDrawerOpen(false)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#0d1b2a]/55 backdrop-blur-[2px] lg:hidden print:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-[#e9e2d5] bg-white shadow-2xl"
          >
            <div className="flex justify-center bg-[#fffbf6] pt-2" aria-hidden="true">
              <div className="h-1.5 w-10 rounded-full bg-stone-300" />
            </div>

            {/* User Profile Header */}
            <div className="flex items-center justify-between gap-3 border-b border-[#e9e2d5] bg-[#fffbf6] px-4 py-3">
              <div className="min-w-0">
                <div className="truncate text-sm font-extrabold text-[#0d1b2a]">
                  {session.fullName}
                </div>
                <div className="truncate text-xs text-slate-500">
                  {session.email}
                </div>
                <span className="mt-1 inline-block rounded-full bg-[#eef7f1] px-2.5 py-0.5 text-[11px] font-bold text-[#217d3d]">
                  {ROLE_LABELS_VI[session.role]}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Đóng menu"
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-stone-200/70"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
              {secondaryItems.length > 0 && (
                <div>
                  <div className="mb-2 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                    Quản trị mở rộng
                  </div>
                  <div className="space-y-1">
                    {secondaryItems.map((item) => {
                      const Icon = ICON_MAP[item.icon];
                      const active = isRouteActive(item.href);
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setDrawerOpen(false)}
                          className={`flex min-h-[48px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                            active
                              ? "bg-[#217d3d] text-white"
                              : "bg-[#fffbf6] text-[#0d1b2a] hover:bg-stone-100"
                          }`}
                        >
                          <Icon className="h-4.5 w-4.5 shrink-0" />
                          <span>{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Quick Public Logistics Tools */}
              <div>
                <div className="mb-2 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                  Công cụ 3D &amp; Tra cứu
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <Link
                    href="/container-packing"
                    onClick={() => setDrawerOpen(false)}
                    className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-xl border border-[#e9e2d5] bg-[#fffbf6] px-2 py-2 text-center text-xs font-bold text-[#0d1b2a] active:bg-stone-100"
                  >
                    <Box className="h-4 w-4 text-[#217d3d]" />
                    Xếp Cont
                  </Link>
                  <Link
                    href="/pallet-packing"
                    onClick={() => setDrawerOpen(false)}
                    className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-xl border border-[#e9e2d5] bg-[#fffbf6] px-2 py-2 text-center text-xs font-bold text-[#0d1b2a] active:bg-stone-100"
                  >
                    <Layers className="h-4 w-4 text-[#217d3d]" />
                    Xếp Pallet
                  </Link>
                  <Link
                    href="/tracking"
                    onClick={() => setDrawerOpen(false)}
                    className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-xl border border-[#e9e2d5] bg-[#fffbf6] px-2 py-2 text-center text-xs font-bold text-[#0d1b2a] active:bg-stone-100"
                  >
                    <Ship className="h-4 w-4 text-[#217d3d]" />
                    Tracking
                  </Link>
                </div>
              </div>

              {/* Logout */}
              <button
                type="button"
                onClick={handleLogout}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-bold text-red-700 transition active:bg-red-100"
              >
                <LogOut className="h-4 w-4" />
                Đăng xuất tài khoản
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
