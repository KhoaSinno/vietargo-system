"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, ArrowDownCircle, History, MapPin, Package, Plus, Trash2 } from "lucide-react";

const PACKAGING_TYPE_LABELS: Record<string, string> = {
  CARTON: "Thùng Carton",
  PP_BAG: "Bao PP",
  KRAFT_BAG: "Bao Kraft",
  LINER: "Túi lót / Bạt",
  OTHER: "Khác",
};
import { apiFetch } from "@/lib/api-client";
import { Modal } from "@/components/ui/Modal";
import { ConfirmModal } from "@/components/ui/ConfirmModal";

interface LedgerEntryRow {
  id: string;
  entryType: "STOCK_IN" | "SHIPMENT_OUT" | "ADJUSTMENT";
  quantityDelta: number;
  shipmentCode: string | null;
  note: string | null;
  entryDate: string;
}

export interface PackagingSkuRow {
  id: string;
  skuCode: string;
  name: string;
  packagingType: string;
  warehouseNote: string | null;
  moqQty: number;
  lowStockAlert: number;
  defaultUnitPrice: string | number;
  currency: "USD" | "VND";
  stockIn: number;
  stockOut: number;
  balanceQty: number;
  isLowStock: boolean;
  ledgerEntries: LedgerEntryRow[];
}

export function PackagingInventoryManager() {
  const [skus, setSkus] = useState<PackagingSkuRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Create SKU modal
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [packagingType, setPackagingType] = useState("CARTON");
  const [warehouseNote, setWarehouseNote] = useState("");
  const [lowStockAlert, setLowStockAlert] = useState("500");
  const [defaultUnitPrice, setDefaultUnitPrice] = useState("12000");
  const [initialStockInQty, setInitialStockInQty] = useState("0");
  const [saving, setSaving] = useState(false);

  // Stock-in / Adjustment modal
  const [ledgerSku, setLedgerSku] = useState<PackagingSkuRow | null>(null);
  const [ledgerType, setLedgerType] = useState<"STOCK_IN" | "ADJUSTMENT">("STOCK_IN");
  const [ledgerQty, setLedgerQty] = useState("0");
  const [ledgerNote, setLedgerNote] = useState("");

  // History modal
  const [historySku, setHistorySku] = useState<PackagingSkuRow | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ skus: PackagingSkuRow[] }>("/api/admin/packaging");
      if (res.ok && res.data) setSkus(res.data.skus || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreateSku = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErr(null);
    setMsg(null);
    try {
      const res = await apiFetch("/api/admin/packaging", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          packagingType,
          warehouseNote: warehouseNote.trim() || null,
          lowStockAlert: Number(lowStockAlert) || 0,
          defaultUnitPrice: Number(defaultUnitPrice) || 0,
          currency: "VND",
          initialStockInQty: Number(initialStockInQty) || 0,
        }),
      });
      if (!res.ok) {
        setErr(res.error || "Không thể tạo bao bì.");
        return;
      }
      setCreateOpen(false);
      setName("");
      setWarehouseNote("");
      setInitialStockInQty("0");
      setMsg("Đã thêm bao bì mới vào Kho Bao bì.");
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleLedgerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ledgerSku) return;
    setSaving(true);
    setErr(null);
    try {
      const res = await apiFetch(`/api/admin/packaging/${ledgerSku.id}/ledger`, {
        method: "POST",
        body: JSON.stringify({
          entryType: ledgerType,
          quantity: Number(ledgerQty),
          note: ledgerNote.trim() || null,
        }),
      });
      if (!res.ok) {
        setErr(res.error || "Không thể cập nhật sổ kho.");
        return;
      }
      setLedgerSku(null);
      setLedgerNote("");
      setMsg("Đã ghi nhận biến động tồn kho bao bì.");
      await load();
    } finally {
      setSaving(false);
    }
  };

  const [deletingSku, setDeletingSku] = useState<PackagingSkuRow | null>(null);
  const [deletingSkuBusy, setDeletingSkuBusy] = useState(false);

  const handleDeleteSku = (sku: PackagingSkuRow) => {
    setDeletingSku(sku);
  };

  const confirmDeleteSku = async () => {
    if (!deletingSku) return;
    const sku = deletingSku;
    setDeletingSkuBusy(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await apiFetch<{ pendingApproval?: boolean; message?: string }>(
        `/api/admin/packaging/${sku.id}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        setErr(res.error || "Không thể xóa mã bao bì.");
        return;
      }
      if (res.data?.pendingApproval) {
        setMsg(res.data.message || "Đã gửi yêu cầu duyệt xóa cho Admin.");
        return;
      }
      setMsg(`Đã xóa "${sku.skuCode}".`);
      await load();
    } finally {
      setDeletingSkuBusy(false);
      setDeletingSku(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-[#0d1b2a]">
            Kho Bao bì
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#217d3d] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#196330]"
        >
          <Plus className="h-3.5 w-3.5" />
          Thêm Mã Bao bì
        </button>
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
          {err}
        </div>
      )}

      {loading ? (
        <div className="py-10 text-center text-sm text-slate-500">Đang tải tồn kho bao bì...</div>
      ) : skus.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white py-12 text-center text-sm text-slate-500">
          Chưa có mã bao bì nào. Bấm &ldquo;Thêm Mã Bao bì&rdquo; để khai báo lô in MOQ 5.000 đầu tiên.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {skus.map((s) => {
            const pctLeft =
              s.stockIn > 0
                ? Math.max(0, Math.min(100, Math.round((s.balanceQty / s.stockIn) * 100)))
                : s.balanceQty > 0
                  ? 100
                  : 0;
            return (
              <div
                key={s.id}
                className={`flex flex-col justify-between rounded-2xl border bg-white p-4 shadow-2xs transition hover:shadow-xs ${
                  s.isLowStock
                    ? "border-amber-400 ring-1 ring-amber-200"
                    : "border-[#d5cfc4]"
                }`}
              >
                {/* Card Header */}
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#eef7f1] px-2 py-0.5 font-mono text-xs font-bold text-[#217d3d]">
                        <Package className="h-3.5 w-3.5" />
                        {s.skuCode}
                      </span>
                      <span className="rounded-md bg-[#f5f2ec] px-2 py-0.5 text-xs font-semibold text-slate-700">
                        {PACKAGING_TYPE_LABELS[s.packagingType] || s.packagingType}
                      </span>
                      {s.isLowStock && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">
                          <AlertTriangle className="h-3 w-3" /> Sắp hết
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteSku(s)}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-red-200 bg-white text-red-600 transition hover:bg-red-50"
                      title="Xóa mã bao bì"
                      aria-label={`Xóa ${s.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <h3 className="mt-2.5 text-base font-extrabold leading-snug text-[#0d1b2a]">
                    {s.name}
                  </h3>
                  {s.warehouseNote && (
                    <div className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>{s.warehouseNote}</span>
                    </div>
                  )}
                </div>

                {/* Hero Stock Metric + Progress Bar */}
                <div className="mt-3.5 rounded-xl border border-[#e3ddd2] bg-[#f5f2ec] p-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-600">
                      Tồn hiện tại
                    </span>
                    <span
                      className={`font-mono text-2xl font-extrabold tabular-nums ${
                        s.isLowStock ? "text-amber-700" : "text-[#217d3d]"
                      }`}
                    >
                      {s.balanceQty.toLocaleString("vi-VN")}
                    </span>
                  </div>

                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#e2dcd0]">
                    <div
                      className={`h-full rounded-full transition-all ${
                        s.isLowStock ? "bg-[#f26b1d]" : "bg-[#217d3d]"
                      }`}
                      style={{ width: `${pctLeft}%` }}
                    />
                  </div>

                  <div className="mt-2 flex items-center justify-between text-xs font-semibold">
                    <span className="text-slate-700">
                      Nhập:{" "}
                      <strong className="font-mono text-[#0d1b2a]">
                        +{s.stockIn.toLocaleString("vi-VN")}
                      </strong>
                    </span>
                    <span className="text-slate-700">
                      Xuất CONT:{" "}
                      <strong className="font-mono text-[#f26b1d]">
                        -{s.stockOut.toLocaleString("vi-VN")}
                      </strong>
                    </span>
                  </div>
                </div>

                {/* Price & Concise Actions */}
                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#e8e3d9] pt-3">
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">Đơn giá</div>
                    <div className="font-mono text-sm font-extrabold text-[#0d1b2a]">
                      {Math.round(Number(s.defaultUnitPrice)).toLocaleString("vi-VN")} ₫
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setLedgerSku(s);
                        setLedgerType("STOCK_IN");
                        setLedgerQty("");
                        setLedgerNote("");
                      }}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#217d3d] bg-[#eef7f1] px-3 py-1.5 text-xs font-bold text-[#217d3d] transition hover:bg-[#217d3d] hover:text-white"
                    >
                      <ArrowDownCircle className="h-3.5 w-3.5" />
                      Điều chỉnh
                    </button>
                    <button
                      type="button"
                      onClick={() => setHistorySku(s)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#d5cfc4] bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-[#f5f2ec]"
                    >
                      <History className="h-3.5 w-3.5" />
                      Thẻ kho ({s.ledgerEntries.length})
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Packaging SKU Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Thêm bao bì mới"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleCreateSku} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">Tên bao bì *</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="VD: Thùng carton 10kg Shisha"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Loại</label>
              <select
                value={packagingType}
                onChange={(e) => setPackagingType(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                <option value="CARTON">Thùng Carton</option>
                <option value="PP_BAG">Bao PP</option>
                <option value="KRAFT_BAG">Bao giấy Kraft</option>
                <option value="LINER">Túi lót / Bạt</option>
                <option value="OTHER">Khác</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Vị trí gửi kho / Xưởng giữ bao bì
            </label>
            <input
              value={warehouseNote}
              onChange={(e) => setWarehouseNote(e.target.value)}
              placeholder="VD: Gửi tại Lò than Hậu Giang"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Số lượng ban đầu
              </label>
              <input
                type="number"
                min={0}
                value={initialStockInQty}
                onChange={(e) => setInitialStockInQty(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Cảnh báo tồn thấp
              </label>
              <input
                type="number"
                min={0}
                value={lowStockAlert}
                onChange={(e) => setLowStockAlert(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Đơn giá (VNĐ)
              </label>
              <input
                type="number"
                min={0}
                value={defaultUnitPrice}
                onChange={(e) => setDefaultUnitPrice(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#217d3d] px-4 py-2 text-xs font-semibold text-white"
            >
              {saving ? "Đang lưu..." : "Lưu bao bì"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Stock-in / Adjustment Modal */}
      <Modal
        open={Boolean(ledgerSku)}
        onClose={() => setLedgerSku(null)}
        title={`Điều chỉnh số lượng · ${ledgerSku?.skuCode || ""}`}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleLedgerSubmit} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Thao tác</label>
            <select
              value={ledgerType}
              onChange={(e) => setLedgerType(e.target.value as "STOCK_IN" | "ADJUSTMENT")}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="STOCK_IN">Nhập thêm (+)</option>
              <option value="ADJUSTMENT">Điều chỉnh tăng/giảm (+/-)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Số lượng {ledgerType === "ADJUSTMENT" ? "(âm nếu hao hụt/xưởng đếm thiếu)" : ""}
            </label>
            <input
              type="number"
              required
              value={ledgerQty}
              onChange={(e) => setLedgerQty(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Ghi chú</label>
            <input
              value={ledgerNote}
              onChange={(e) => setLedgerNote(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={() => setLedgerSku(null)}
              className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#217d3d] px-4 py-2 text-xs font-semibold text-white"
            >
              {saving ? "Đang lưu..." : "Xác nhận"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Ledger History Modal */}
      <Modal
        open={Boolean(historySku)}
        onClose={() => setHistorySku(null)}
        title={`Thẻ kho · ${historySku?.skuCode || ""} (${historySku?.name || ""})`}
        maxWidthClass="max-w-xl"
      >
        <div className="max-h-96 space-y-2 overflow-y-auto text-xs">
          {(historySku?.ledgerEntries || []).map((e) => (
            <div
              key={e.id}
              className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2"
            >
              <div>
                <div className="font-semibold text-slate-800">
                  {e.entryType === "STOCK_IN"
                    ? "Nhập kho"
                    : e.entryType === "SHIPMENT_OUT"
                      ? `Xuất CONT ${e.shipmentCode || ""}`
                      : "Kiểm kê điều chỉnh"}
                </div>
                <div className="text-[11px] text-slate-500">
                  {new Date(e.entryDate).toLocaleDateString("vi-VN")}
                  {e.note ? ` · ${e.note}` : ""}
                </div>
              </div>
              <div
                className={`font-mono text-sm font-bold ${
                  e.quantityDelta >= 0 ? "text-[#217d3d]" : "text-[#f26b1d]"
                }`}
              >
                {e.quantityDelta >= 0 ? "+" : ""}
                {e.quantityDelta.toLocaleString("vi-VN")}
              </div>
            </div>
          ))}
        </div>
      </Modal>

      <ConfirmModal
        open={Boolean(deletingSku)}
        title="Xóa mã bao bì"
        message={`Xóa mã bao bì "${deletingSku ? `${deletingSku.skuCode} - ${deletingSku.name}` : ""}"?`}
        confirmLabel="Xóa"
        loading={deletingSkuBusy}
        onConfirm={confirmDeleteSku}
        onCancel={() => setDeletingSku(null)}
      />
    </div>
  );
}
