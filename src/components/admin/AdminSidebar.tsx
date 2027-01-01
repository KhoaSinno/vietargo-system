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
    <aside className="hidden rounded-xl border border-[#e9e2d5] bg-white p-4 lg:block print:hidden">
      {/* User identity bar */}
      <div className="mb-4 border-b border-[#e9e2d5] pb-3">
        <div className="min-w-0">
          <div className="truncate text-sm font-bold text-[#0d1b2a]">
            {session.fullName}
          </div>
          <div className="truncate text-xs text-slate-500">{session.email}</div>
          <span className="mt-1 inline-block rounded-full bg-[#eef7f1] px-2.5 py-0.5 text-[11px] font-bold text-[#217d3d]">
            {ROLE_LABELS_VI[session.role]}
          </span>
        </div>
      </div>

      {/* Desktop vertical nav links */}
      <nav className="space-y-1">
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
              className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition ${
                active
                  ? "bg-[#217d3d] text-white"
                  : "text-slate-700 hover:bg-stone-100"
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* Desktop footer links */}
      <div className="mt-4 border-t border-[#e9e2d5] pt-3">
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-50"
        >
          <LogOut className="h-4 w-4" />
          Đăng xuất
        </button>
      </div>
    </aside>
  );
}
