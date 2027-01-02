"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Boxes,
  Database,
  FileSignature,
  FolderArchive,
  LayoutDashboard,
  LogOut,
  Package,
  ShieldAlert,
  Users,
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

interface AdminSidebarProps {
  session: SessionPayload;
}

export function AdminSidebar({ session }: AdminSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = async () => {
    await apiFetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  const navItems = getAdminNavItems(session.role);

  return (
    <aside className="hidden rounded-2xl border border-[#1f3b2d] bg-[#14261d] p-4 text-white shadow-sm lg:block print:hidden">
      {/* User identity card */}
      <div className="mb-4 rounded-xl border border-white/10 bg-white/5 p-3">
        <div className="min-w-0">
          <div className="truncate text-sm font-bold text-white">
            {session.fullName}
          </div>
          <div className="truncate text-xs text-emerald-100/70">{session.email}</div>
          <span className="mt-2 inline-block rounded-full border border-emerald-400/30 bg-[#217d3d]/45 px-2.5 py-0.5 text-[11px] font-bold text-emerald-100">
            {ROLE_LABELS_VI[session.role]}
          </span>
        </div>
      </div>

      {/* Desktop vertical nav links */}
      <nav aria-label="Điều hướng quản trị" className="space-y-1">
        {navItems.map((item) => {
          const Icon = ICON_MAP[item.icon];
          const active =
            item.href === "/admin"
              ? pathname === "/admin"
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                active
                  ? "bg-[#217d3d] text-white shadow-xs ring-1 ring-emerald-400/35"
                  : "text-emerald-50/85 hover:bg-white/10 hover:text-white"
              }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${active ? "text-white" : "text-emerald-300/80"}`} />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Desktop footer links */}
      <div className="mt-4 border-t border-white/10 pt-3">
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-red-300 transition hover:bg-red-500/15 hover:text-red-200"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          Đăng xuất
        </button>
      </div>
    </aside>
  );
}
