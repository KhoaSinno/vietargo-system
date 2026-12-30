"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Box,
  Database,
  LayoutDashboard,
  LogOut,
  Package,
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
    <aside className="rounded-xl border border-[#e9e2d5] bg-white p-4 print:hidden">
      <div className="mb-4 border-b border-[#e9e2d5] pb-3">
        <div className="text-sm font-bold text-[#0d1b2a]">
          {session.fullName}
        </div>
        <div className="text-xs text-slate-500">{session.email}</div>
        <span className="mt-1.5 inline-block rounded-full bg-[#eef7f1] px-2.5 py-0.5 text-[11px] font-bold text-[#217d3d]">
          {ROLE_LABELS_VI[session.role]}
        </span>
      </div>

      <nav className="space-y-1">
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
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-semibold transition ${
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

      <div className="mt-4 border-t border-[#e9e2d5] pt-3">
        <Link
          href="/xep-container"
          className="mb-2 flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-stone-100"
        >
          <Box className="h-3.5 w-3.5" />
          Mở công cụ 3D Container
        </Link>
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
