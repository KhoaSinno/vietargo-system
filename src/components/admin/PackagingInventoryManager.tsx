"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, ArrowDownCircle, History, Package, Plus, Trash2 } from "lucide-react";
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
  const [skuCode, setSkuCode] = useState("");
  const [name, setName] = useState("");
  const [packagingType, setPackagingType] = useState("CARTON");
  const [warehouseNote, setWarehouseNote] = useState("");
  const [moqQty, setMoqQty] = useState("5000");
  const [lowStockAlert, setLowStockAlert] = useState("1000");
  const [defaultUnitPrice, setDefaultUnitPrice] = useState("12000");
  const [initialStockInQty, setInitialStockInQty] = useState("5000");
  const [saving, setSaving] = useState(false);

  // Stock-in / Adjustment modal
  const [ledgerSku, setLedgerSku] = useState<PackagingSkuRow | null>(null);
  const [ledgerType, setLedgerType] = useState<"STOCK_IN" | "ADJUSTMENT">("STOCK_IN");
  const [ledgerQty, setLedgerQty] = useState("5000");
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
          skuCode: skuCode.trim().toUpperCase(),
          name: name.trim(),
          packagingType,
          warehouseNote: warehouseNote.trim() || null,
          moqQty: Number(moqQty) || 5000,
          lowStockAlert: Number(lowStockAlert) || 1000,
          defaultUnitPrice: Number(defaultUnitPrice) || 0,
          currency: "VND",
          initialStockInQty: Number(initialStockInQty) || 0,
        }),
      });
      if (!res.ok) {
        setErr(res.error || "Không thể tạo mã bao bì.");
        return;
      }
      setCreateOpen(false);
      setSkuCode("");
      setName("");
      setWarehouseNote("");
      setMsg("Đã thêm mã bao bì mới vào Kho Bao bì.");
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
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {skus.map((s) => (
            <div
              key={s.id}
              className={`rounded-xl border bg-white p-4 ${
                s.isLowStock ? "border-amber-300 ring-1 ring-amber-200" : "border-[#e9e2d5]"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <Package className="h-4 w-4 text-[#217d3d]" />
                    <span className="font-mono text-xs font-bold text-[#217d3d]">{s.skuCode}</span>
                    {s.isLowStock && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                        <AlertTriangle className="h-3 w-3" /> Sắp hết
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-sm font-bold text-[#0d1b2a]">{s.name}</div>
                  {s.warehouseNote && (
                    <div className="text-[11px] text-slate-500">{s.warehouseNote}</div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteSku(s)}
                  className="rounded border border-red-200 p-1 text-red-600 hover:bg-red-50"
                  title="Xóa mã bao bì"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-[#faf6ef] p-2.5 text-center text-xs">
                <div>
                  <div className="text-[10px] text-slate-500">Tổng nhập</div>
                  <div className="font-mono font-bold text-slate-800">
                    +{s.stockIn.toLocaleString("vi-VN")}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">Đã xuất CONT</div>
                  <div className="font-mono font-bold text-[#f26b1d]">
                    -{s.stockOut.toLocaleString("vi-VN")}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">Tồn hiện tại</div>
                  <div className="font-mono text-sm font-extrabold text-[#217d3d]">
                    {s.balanceQty.toLocaleString("vi-VN")}
                  </div>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[11px] text-slate-500">
                  Đơn giá mặc định:{" "}
                  <strong>{Math.round(Number(s.defaultUnitPrice)).toLocaleString("vi-VN")} ₫</strong>
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setLedgerSku(s);
                      setLedgerType("STOCK_IN");
                      setLedgerQty(String(s.moqQty));
                      setLedgerNote(`Nhập lô in mới (MOQ ${s.moqQty.toLocaleString("vi-VN")})`);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#217d3d] bg-[#eef7f1] px-2.5 py-1 text-[11px] font-semibold text-[#217d3d] hover:bg-[#dcf0e3]"
                  >
                    <ArrowDownCircle className="h-3.5 w-3.5" />
                    Nhập / Kiểm kê
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistorySku(s)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <History className="h-3.5 w-3.5" />
                    Thẻ kho ({s.ledgerEntries.length})
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Packaging SKU Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Khai báo Mã Bao bì mới"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleCreateSku} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Mã bao bì *</label>
              <input
                value={skuCode}
                onChange={(e) => setSkuCode(e.target.value.toUpperCase())}
                required
                placeholder="PKG-CTN-10KG"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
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
            <label className="mb-1 block text-xs font-semibold text-slate-700">Tên bao bì *</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              placeholder="Thùng carton 10kg Shisha (In logo khách Riyadh)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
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
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">MOQ lô in</label>
              <input
                type="number"
                value={moqQty}
                onChange={(e) => setMoqQty(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Nhập ban đầu
              </label>
              <input
                type="number"
                value={initialStockInQty}
                onChange={(e) => setInitialStockInQty(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Cảnh báo tồn
              </label>
              <input
                type="number"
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
              {saving ? "Đang lưu..." : "Lưu mã bao bì"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Stock-in / Adjustment Modal */}
      <Modal
        open={Boolean(ledgerSku)}
        onClose={() => setLedgerSku(null)}
        title={`Cập nhật tồn kho · ${ledgerSku?.skuCode || ""}`}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleLedgerSubmit} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Loại giao dịch</label>
            <select
              value={ledgerType}
              onChange={(e) => setLedgerType(e.target.value as "STOCK_IN" | "ADJUSTMENT")}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="STOCK_IN">Nhập kho lô in mới (+)</option>
              <option value="ADJUSTMENT">Kiểm kê điều chỉnh (+/-)</option>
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
