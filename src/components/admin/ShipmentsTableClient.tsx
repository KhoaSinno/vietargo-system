"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Camera, Package, Search, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { Modal } from "@/components/ui/Modal";

export interface ShipmentListItem {
  id: string;
  code: string;
  buyerName: string;
  stage: string;
  containerCount: number;
  containerType: string;
  bookingNumber: string | null;
  billOfLading: string | null;
  polPort: string | null;
  podPort: string | null;
  shippingLineName: string | null;
  totalPhotos: number;
}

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

const STAGE_FILTERS = [
  { id: "ALL", label: "Tất cả" },
  { id: "PLANNING", label: "GĐ 1 · Dự toán" },
  { id: "LOADING", label: "Đang đóng" },
  { id: "EXPORTED", label: "Đã xuất" },
  { id: "IN_TRANSIT", label: "Đang vận chuyển" },
  { id: "DELIVERED", label: "Đã giao" },
];

export function ShipmentsTableClient({
  initialShipments,
  canDelete,
}: {
  initialShipments: ShipmentListItem[];
  canDelete: boolean;
}) {
  const router = useRouter();
  const [shipments, setShipments] = useState<ShipmentListItem[]>(initialShipments);
  const [query, setQuery] = useState("");
  const [stageFilter, setStageFilter] = useState("ALL");
  const [deleteTarget, setDeleteTarget] = useState<ShipmentListItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return shipments.filter((s) => {
      if (stageFilter !== "ALL" && s.stage !== stageFilter) return false;
      if (!q) return true;
      return (
        s.code.toLowerCase().includes(q) ||
        s.buyerName.toLowerCase().includes(q) ||
        (s.bookingNumber || "").toLowerCase().includes(q) ||
        (s.billOfLading || "").toLowerCase().includes(q) ||
        (s.podPort || "").toLowerCase().includes(q)
      );
    });
  }, [shipments, query, stageFilter]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      const res = await apiFetch(`/api/admin/shipments/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        setError(res.error || "Không thể xóa hồ sơ CONT");
        return;
      }
      setShipments((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      setDeleteTarget(null);
      router.refresh();
    } finally {
      setDeleting(false);
    }
  };

  if (shipments.length === 0) {
    return (
      <div className="rounded-xl border border-[#e9e2d5] bg-white p-8 text-center">
        <Package className="mx-auto mb-2 h-8 w-8 text-slate-300" />
        <div className="text-sm font-bold text-[#0d1b2a]">
          Chưa có hồ sơ CONT nào
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Bấm &ldquo;Khởi tạo CONT mới&rdquo; hoặc &ldquo;Tạo 3 hồ sơ mẫu&rdquo; để bắt đầu.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-800">
          {error}
        </div>
      )}

      {/* Search & Stage Filter Bar */}
      <div className="flex flex-col gap-2.5 rounded-xl border border-[#e9e2d5] bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm mã lô, khách hàng, Booking..."
            className="w-full rounded-lg border border-[#d6cfc2] bg-[#fffbf6] py-1.5 pl-9 pr-3 text-xs font-medium text-[#0d1b2a] focus:border-[#217d3d] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0">
          {STAGE_FILTERS.map((st) => {
            const active = stageFilter === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => setStageFilter(st.id)}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold transition ${
                  active
                    ? "bg-[#217d3d] text-white"
                    : "border border-[#e9e2d5] bg-[#fffbf6] text-slate-600 hover:border-[#217d3d] hover:text-[#217d3d]"
                }`}
              >
                {st.label}
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#e9e2d5] bg-white p-6 text-center text-xs text-slate-500">
          Không có hồ sơ CONT nào khớp bộ lọc hiện tại.
        </div>
      ) : (
        <>
          {/* Mobile Cards (< md) */}
          <div className="space-y-3 md:hidden">
            {filtered.map((s) => {
              const badge = STAGE_BADGES[s.stage] || {
                label: s.stage,
                cls: "bg-stone-100 text-slate-700",
              };
              const expectedPhotos = s.containerCount * 6;
              return (
                <div
                  key={s.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => router.push(`/admin/shipments/${s.id}`)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      router.push(`/admin/shipments/${s.id}`);
                    }
                  }}
                  className="cursor-pointer rounded-xl border border-[#e9e2d5] bg-white p-4 transition hover:border-[#217d3d] hover:bg-[#fffbf6]/40"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="font-extrabold text-[#0d1b2a]">{s.code}</div>
                      <div className="truncate text-xs text-slate-600">{s.buyerName}</div>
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
                      {s.shippingLineName || "Chưa chọn hãng"} · {s.polPort || "HCM"} →{" "}
                      {s.podPort || "—"}
                    </span>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
                      <Camera className="h-3.5 w-3.5 text-slate-400" />
                      {s.totalPhotos}/{expectedPhotos} ảnh
                    </span>
                    <div className="flex items-center gap-2">
                      {canDelete && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteTarget(s);
                          }}
                          className="rounded-lg border border-red-200 px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                          aria-label={`Xóa ${s.code}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <span className="inline-flex items-center gap-1 font-bold text-[#217d3d]">
                        Chi tiết
                        <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </div>
                </div>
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
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filtered.map((s) => {
                  const badge = STAGE_BADGES[s.stage] || {
                    label: s.stage,
                    cls: "bg-stone-100 text-slate-700",
                  };
                  const expectedPhotos = s.containerCount * 6;
                  return (
                    <tr
                      key={s.id}
                      onClick={() => router.push(`/admin/shipments/${s.id}`)}
                      className="cursor-pointer transition hover:bg-[#eef7f1]/50"
                    >
                      <td className="px-4 py-3">
                        <div className="font-bold text-[#0d1b2a]">{s.code}</div>
                        <div className="text-xs text-slate-600">{s.buyerName}</div>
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
                          {s.shippingLineName || "Chưa chọn hãng"}
                        </div>
                        <div>
                          {s.polPort || "HCM"} → {s.podPort || "—"}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-xs">
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                          <Camera className="h-3.5 w-3.5 text-slate-400" />
                          {s.totalPhotos}/{expectedPhotos} ảnh
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-[#217d3d]">
                            Mở
                            <ArrowRight className="h-3.5 w-3.5" />
                          </span>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeleteTarget(s);
                              }}
                              title={`Xóa hồ sơ ${s.code}`}
                              className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Xác nhận xóa hồ sơ CONT"
      >
        {deleteTarget && (
          <div className="space-y-4 text-sm">
            <p className="text-slate-700">
              Bạn có chắc chắn muốn xóa hồ sơ{" "}
              <strong className="text-[#0d1b2a]">{deleteTarget.code}</strong> (
              {deleteTarget.buyerName})? Toàn bộ dữ liệu chi phí, sản lượng và danh sách ảnh
              liên quan sẽ bị xóa vĩnh viễn.
            </p>
            <div className="flex justify-end gap-2 border-t border-[#e9e2d5] pt-3">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-full border border-[#d6cfc2] px-4 py-2 text-xs font-bold text-slate-600 hover:bg-stone-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="rounded-full bg-red-600 px-5 py-2 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {deleting ? "Đang xóa..." : "Xóa vĩnh viễn"}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
