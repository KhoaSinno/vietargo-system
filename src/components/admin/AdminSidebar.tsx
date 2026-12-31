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
import { hasPermission, ROLE_LABELS_VI } from "@/lib/rbac";

interface AdminSidebarProps {
  session: SessionPayload;
}

export function AdminSidebar({ session }: AdminSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  const navItems = [
    { href: "/admin", label: "Tổng quan", icon: LayoutDashboard, show: true },
    {
      href: "/admin/shipments",
      label: "Hồ sơ CONT",
      icon: Package,
      show: true,
    },
    {
      href: "/admin/documents",
      label: "Kho chứng từ",
      icon: FolderArchive,
      show: true,
    },
    {
      href: "/admin/commercial",
      label: "Hợp đồng & Hóa đơn",
      icon: FileSignature,
      show: hasPermission(session.role, "costing:read"),
    },
    {
      href: "/admin/packaging",
      label: "Kho Bao bì",
      icon: Boxes,
      show: hasPermission(session.role, "packaging:manage"),
    },
    {
      href: "/admin/approvals",
      label: "Duyệt yêu cầu xóa",
      icon: ShieldAlert,
      show:
        hasPermission(session.role, "approval:review") ||
        session.role === "ACCOUNTANT",
    },
    {
      href: "/admin/catalog",
      label: "Danh mục",
      icon: Database,
      show: hasPermission(session.role, "catalog:manage"),
    },
    {
      href: "/admin/users",
      label: "Tài khoản",
      icon: Users,
      show: hasPermission(session.role, "users:manage"),
    },
  ].filter((i) => i.show);

  return (
    <aside className="rounded-xl border border-[#e9e2d5] bg-white p-3 lg:p-4 print:hidden">
      {/* User identity bar — compact inline on mobile, stacked on lg+ */}
      <div className="mb-3 flex items-center justify-between gap-2 border-b border-[#e9e2d5] pb-2.5 lg:mb-4 lg:block lg:pb-3">
        <div className="min-w-0">
          <div className="truncate text-sm font-bold text-[#0d1b2a]">
            {session.fullName}
          </div>
          <div className="truncate text-xs text-slate-500">{session.email}</div>
          <span className="mt-1 inline-block rounded-full bg-[#eef7f1] px-2.5 py-0.5 text-[11px] font-bold text-[#217d3d]">
            {ROLE_LABELS_VI[session.role]}
          </span>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 lg:hidden"
        >
          <LogOut className="h-3.5 w-3.5" />
          Thoát
        </button>
      </div>

      {/* Nav links — horizontal scroll pills on mobile, vertical list on lg+ */}
      <nav className="flex gap-1.5 overflow-x-auto pb-0.5 lg:block lg:space-y-1 lg:overflow-visible lg:pb-0">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/admin"
              ? pathname === "/admin"
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition lg:py-2 lg:text-sm ${
                active
                  ? "bg-[#217d3d] text-white"
                  : "border border-[#e9e2d5] text-slate-700 hover:bg-stone-100 lg:border-0"
              }`}
            >
              <Icon className="h-3.5 w-3.5 lg:h-4 lg:w-4" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* Desktop footer links */}
      <div className="mt-4 hidden border-t border-[#e9e2d5] pt-3 lg:block">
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
