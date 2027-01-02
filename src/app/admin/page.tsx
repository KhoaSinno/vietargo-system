import React from "react";
import Link from "next/link";
import { Box, ChevronRight, Layers, Package, Truck, Users } from "lucide-react";
import { getServerSession } from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const session = await getServerSession();
  const dbReady = isDatabaseConfigured();

  let stats = { shipments: 0, users: 0, products: 0, suppliers: 0 };
  let dbError: string | null = null;

  if (dbReady) {
    try {
      const [shipments, users, products, suppliers] = await Promise.all([
        prisma.shipment.count(),
        prisma.user.count({ where: { role: { not: "SUPER_ADMIN" } } }),
        prisma.product.count(),
        prisma.supplier.count(),
      ]);
      stats = { shipments, users, products, suppliers };
    } catch {
      dbError =
        "Chưa thể kết nối PostgreSQL — hãy kiểm tra DATABASE_URL và chạy prisma migrate.";
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold tracking-tight text-[#0d1b2a]">
        Tổng quan
      </h1>

      {(!dbReady || dbError) && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
          <strong>Lưu ý cấu hình Database:</strong>{" "}
          {dbError ||
            "Chưa thiết lập DATABASE_URL trong .env. Xem .env.example để kết nối PostgreSQL 16."}
        </div>
      )}

      {/* High-Contrast Clickable KPI Cards */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
        <Link
          href="/admin/shipments"
          className="group rounded-2xl border border-[#d5cfc4] bg-white p-4 shadow-2xs transition hover:border-[#217d3d] hover:shadow-xs"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">Hồ sơ CONT</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#eef7f1] text-[#217d3d]">
              <Package className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2.5 font-mono text-3xl font-extrabold tabular-nums text-[#0d1b2a]">
            {stats.shipments}
          </div>
        </Link>

        <Link
          href="/admin/catalog"
          className="group rounded-2xl border border-[#d5cfc4] bg-white p-4 shadow-2xs transition hover:border-[#217d3d] hover:shadow-xs"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">Sản phẩm</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
              <Box className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2.5 font-mono text-3xl font-extrabold tabular-nums text-[#0d1b2a]">
            {stats.products}
          </div>
        </Link>

        <Link
          href="/admin/catalog"
          className="group rounded-2xl border border-[#d5cfc4] bg-white p-4 shadow-2xs transition hover:border-[#217d3d] hover:shadow-xs"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">Nhà cung cấp</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
              <Truck className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2.5 font-mono text-3xl font-extrabold tabular-nums text-[#0d1b2a]">
            {stats.suppliers}
          </div>
        </Link>

        <Link
          href="/admin/users"
          className="group rounded-2xl border border-[#d5cfc4] bg-white p-4 shadow-2xs transition hover:border-[#217d3d] hover:shadow-xs"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">Tài khoản</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2.5 font-mono text-3xl font-extrabold tabular-nums text-[#0d1b2a]">
            {stats.users}
          </div>
        </Link>
      </div>

      {/* Concise Quick-Access Tiles (zero filler paragraphs) */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          href="/container-packing"
          className="flex items-center justify-between gap-3 rounded-xl border border-[#d5cfc4] bg-white px-4 py-3.5 shadow-2xs transition hover:border-[#217d3d] hover:bg-[#eef7f1]/40"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#eef7f1] text-[#217d3d]">
              <Box className="h-4.5 w-4.5" />
            </span>
            <span className="text-sm font-bold text-[#0d1b2a]">Xếp Container 3D</span>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
        </Link>

        <Link
          href="/pallet-packing"
          className="flex items-center justify-between gap-3 rounded-xl border border-[#d5cfc4] bg-white px-4 py-3.5 shadow-2xs transition hover:border-[#217d3d] hover:bg-[#eef7f1]/40"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#eef7f1] text-[#217d3d]">
              <Layers className="h-4.5 w-4.5" />
            </span>
            <span className="text-sm font-bold text-[#0d1b2a]">Xếp Pallet 3D</span>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
        </Link>

        <Link
          href="/admin/shipments"
          className="flex items-center justify-between gap-3 rounded-xl border border-[#d5cfc4] bg-white px-4 py-3.5 shadow-2xs transition hover:border-[#217d3d] hover:bg-[#eef7f1]/40"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-orange-50 text-[#f26b1d]">
              <Package className="h-4.5 w-4.5" />
            </span>
            <span className="text-sm font-bold text-[#0d1b2a]">Hồ sơ CONT</span>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
        </Link>

        {session && hasPermission(session.role, "users:manage") && (
          <Link
            href="/admin/users"
            className="flex items-center justify-between gap-3 rounded-xl border border-[#d5cfc4] bg-white px-4 py-3.5 shadow-2xs transition hover:border-[#217d3d] hover:bg-[#eef7f1]/40"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[#0d1b2a]">
                <Users className="h-4.5 w-4.5" />
              </span>
              <span className="text-sm font-bold text-[#0d1b2a]">Tài khoản</span>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
          </Link>
        )}
      </div>
    </div>
  );
}
