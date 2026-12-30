import React from "react";
import Link from "next/link";
import { ArrowRight, Camera, Package, Plus } from "lucide-react";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { SeedDemoShipmentsButton } from "@/components/admin/SeedDemoShipmentsButton";

export const dynamic = "force-dynamic";

const STAGE_BADGES: Record<string, { label: string; cls: string }> = {
  PLANNING: { label: "GĐ 1 · Dự toán", cls: "bg-sky-100 text-sky-900" },
  LOADING: { label: "Đang đóng hàng", cls: "bg-amber-100 text-amber-900" },
  EXPORTED: { label: "GĐ 2 · Đã xuất", cls: "bg-[#eef7f1] text-[#217d3d]" },
  IN_TRANSIT: {
    label: "Đang vận chuyển",
    cls: "bg-indigo-100 text-indigo-900",
  },
  DELIVERED: { label: "Đã giao hàng", cls: "bg-emerald-200 text-emerald-950" },
};

export default async function AdminShipmentsPage() {
  const dbReady = isDatabaseConfigured();
  const shipments = dbReady
    ? await prisma.shipment.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          shippingLine: { select: { name: true } },
          loadingLocation: { select: { name: true } },
          containers: {
            select: {
              id: true,
              seqNo: true,
              _count: { select: { photos: true } },
            },
          },
        },
      })
    : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0d1b2a]">
            Hồ sơ Container
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SeedDemoShipmentsButton />
          <Link
            href="/admin/shipments/new"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#217d3d] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#1a6531]"
          >
            <Plus className="h-4 w-4" />
            Khởi tạo CONT mới (GĐ 1)
          </Link>
        </div>
      </div>

      {shipments.length === 0 ? (
        <div className="rounded-xl border border-[#e9e2d5] bg-white p-8 text-center">
          <Package className="mx-auto mb-2 h-8 w-8 text-slate-300" />
          <div className="text-sm font-bold text-[#0d1b2a]">
            Chưa có hồ sơ CONT nào
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Bấm &ldquo;Khởi tạo CONT mới&rdquo; để tạo lô hàng đầu tiên kèm sẵn
            17 dòng chi phí nội địa Excel và tỷ giá USD/VND.
          </p>
        </div>
      ) : (
        <>
          {/* Mobile Cards (< md) */}
          <div className="space-y-3 md:hidden">
            {shipments.map((s) => {
              const badge = STAGE_BADGES[s.stage] || {
                label: s.stage,
                cls: "bg-stone-100 text-slate-700",
              };
              const totalPhotos = s.containers.reduce(
                (acc, c) => acc + c._count.photos,
                0,
              );
              const expectedPhotos = s.containerCount * 6;
              return (
                <Link
                  key={s.id}
                  href={`/admin/shipments/${s.id}`}
                  className="block rounded-xl border border-[#e9e2d5] bg-white p-4 transition hover:border-[#217d3d]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-extrabold text-[#0d1b2a]">
                        {s.code}
                      </div>
                      <div className="truncate text-xs text-slate-600">
                        {s.buyerName}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-2.5 text-xs text-slate-600">
                    <span className="font-bold text-[#0d1b2a]">
                      {s.containerCount} × {s.containerType}
                    </span>
                    <span>
                      {s.shippingLine?.name || "Chưa chọn hãng"} ·{" "}
                      {s.polPort || "HCM"} → {s.podPort || "—"}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
                      <Camera className="h-3.5 w-3.5 text-slate-400" />
                      {totalPhotos}/{expectedPhotos} ảnh
                    </span>
                    <span className="inline-flex items-center gap-1 font-bold text-[#217d3d]">
                      Chi tiết
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>

          {/* Desktop Table (md+) */}
          <div className="hidden overflow-x-auto rounded-xl border border-[#e9e2d5] bg-white md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#e9e2d5] bg-[#fffbf6] text-xs font-semibold text-slate-600">
                  <th className="px-4 py-3">Mã lô / Khách hàng</th>
                  <th className="px-3 py-3">Trạng thái</th>
                  <th className="px-3 py-3">Container</th>
                  <th className="px-3 py-3">Hãng tàu / Tuyến</th>
                  <th className="px-3 py-3">Ảnh đóng CONT</th>
                  <th className="px-4 py-3 text-right">Mở hồ sơ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {shipments.map((s) => {
                  const badge = STAGE_BADGES[s.stage] || {
                    label: s.stage,
                    cls: "bg-stone-100 text-slate-700",
                  };
                  const totalPhotos = s.containers.reduce(
                    (acc, c) => acc + c._count.photos,
                    0,
                  );
                  const expectedPhotos = s.containerCount * 6;
                  return (
                    <tr key={s.id} className="hover:bg-stone-50/70">
                      <td className="px-4 py-3">
                        <div className="font-bold text-[#0d1b2a]">{s.code}</div>
                        <div className="text-xs text-slate-600">
                          {s.buyerName}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 font-semibold text-[#0d1b2a]">
                        {s.containerCount} × {s.containerType}
                      </td>
                      <td className="px-3 py-3 text-xs text-slate-600">
                        <div className="font-semibold text-[#0d1b2a]">
                          {s.shippingLine?.name || "Chưa chọn hãng"}
                        </div>
                        <div>
                          {s.polPort || "HCM"} → {s.podPort || "—"}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-xs">
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                          <Camera className="h-3.5 w-3.5 text-slate-400" />
                          {totalPhotos}/{expectedPhotos} ảnh
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <Link
                          href={`/admin/shipments/${s.id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#d6cfc2] px-3 py-1.5 text-xs font-bold text-[#0d1b2a] hover:bg-stone-100"
                        >
                          Chi tiết
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
