import React from "react";
import Link from "next/link";
import { Box, Layers, Package, ShieldCheck, Users } from "lucide-react";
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
      <div>
        <h1 className="text-2xl font-extrabold text-[#0d1b2a]">Dashboard</h1>
      </div>

      {(!dbReady || dbError) && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
          <strong>Lưu ý cấu hình Database:</strong>{" "}
          {dbError ||
            "Chưa thiết lập DATABASE_URL trong .env. Xem .env.example để kết nối PostgreSQL 16."}
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-[#e9e2d5] bg-white p-4">
          <div className="text-xs text-slate-500">Hồ sơ CONT</div>
          <div className="mt-1 text-2xl font-extrabold text-[#0d1b2a]">
            {stats.shipments}
          </div>
        </div>
        <div className="rounded-xl border border-[#e9e2d5] bg-white p-4">
          <div className="text-xs text-slate-500">Sản phẩm / Biến thể</div>
          <div className="mt-1 text-2xl font-extrabold text-[#0d1b2a]">
            {stats.products}
          </div>
        </div>
        <div className="rounded-xl border border-[#e9e2d5] bg-white p-4">
          <div className="text-xs text-slate-500">Nhà cung cấp</div>
          <div className="mt-1 text-2xl font-extrabold text-[#0d1b2a]">
            {stats.suppliers}
          </div>
        </div>
        <div className="rounded-xl border border-[#e9e2d5] bg-white p-4">
          <div className="text-xs text-slate-500">Tài khoản nội bộ</div>
          <div className="mt-1 text-2xl font-extrabold text-[#0d1b2a]">
            {stats.users}
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Link
          href="/container-packing"
          className="flex items-start gap-3 rounded-xl border border-[#e9e2d5] bg-white p-4 transition hover:border-[#217d3d]"
        >
          <Box className="mt-0.5 h-5 w-5 text-[#217d3d]" />
          <div>
            <div className="text-sm font-bold text-[#0d1b2a]">
              Công cụ Xếp Container 3D
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Tính toán & mô phỏng 3D xếp hàng đa SKU chuẩn CTU Code.
            </p>
          </div>
        </Link>

        <Link
          href="/pallet-packing"
          className="flex items-start gap-3 rounded-xl border border-[#e9e2d5] bg-white p-4 transition hover:border-[#217d3d]"
        >
          <Layers className="mt-0.5 h-5 w-5 text-[#217d3d]" />
          <div>
            <div className="text-sm font-bold text-[#0d1b2a]">
              Công cụ Xếp Pallet 3D
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              So sánh 6 chuẩn pallet ISO, ISPM 15 và kiểm tra nén McKee/ECT.
            </p>
          </div>
        </Link>

        <Link
          href="/admin/shipments"
          className="flex items-start gap-3 rounded-xl border border-[#e9e2d5] bg-white p-4 transition hover:border-[#217d3d]"
        >
          <Package className="mt-0.5 h-5 w-5 text-[#f26b1d]" />
          <div>
            <div className="text-sm font-bold text-[#0d1b2a]">
              Hồ sơ CONT
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Khởi tạo CONT GĐ 1, cập nhật thực xuất GĐ 2, chi phí FOB/CFR/CIF &amp; 6
              ảnh.
            </p>
          </div>
        </Link>

        {session && hasPermission(session.role, "users:manage") && (
          <Link
            href="/admin/users"
            className="flex items-start gap-3 rounded-xl border border-[#e9e2d5] bg-white p-4 transition hover:border-[#217d3d]"
          >
            <Users className="mt-0.5 h-5 w-5 text-[#0d1b2a]" />
            <div>
              <div className="text-sm font-bold text-[#0d1b2a]">
                Quản lý Tài khoản
              </div>
              <p className="mt-0.5 text-xs text-slate-600">
                Cấp và quản lý tài khoản Admin và Nhân viên vận hành.
              </p>
            </div>
          </Link>
        )}
      </div>
    </div>
  );
}
