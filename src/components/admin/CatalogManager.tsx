"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, MapPin, Package, Pencil, Plus, RefreshCw, Ship, Trash2, Truck, Users } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { Modal } from "@/components/ui/Modal";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { CustomersTab } from "./CustomersTab";

interface SupplierRow {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
  warehouseMapUrl?: string | null;
  weighbridgeMapUrl?: string | null;
}
interface ShippingLineRow {
  id: string;
  name: string;
  scacCode: string | null;
  trackingUrl: string | null;
}
interface LocationRow {
  id: string;
  name: string;
  province: string | null;
  address: string | null;
  warehouseMapUrl?: string | null;
  weighbridgeMapUrl?: string | null;
}
interface CategoryRow {
  id: string;
  name: string;
  commodityType: string;
  products: {
    id: string;
    name: string;
    variants: {
      id: string;
      name: string;
      packagingType: string;
      lengthMm: number;
      widthMm: number;
      heightMm: number;
      netWeightKg: string;
      isDeformable: boolean;
    }[];
  }[];
}

type TabId = "customers" | "suppliers" | "products" | "shippingLines" | "locations";

export function CatalogManager({
  initialData,
}: {
  initialData?: {
    suppliers?: SupplierRow[];
    shippingLines?: ShippingLineRow[];
    locations?: LocationRow[];
    categories?: CategoryRow[];
  };
} = {}) {
  const router = useRouter();
  const [tab, setTab] = useState<TabId>("shippingLines");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!initialData);
  const [msg, setMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [suppliers, setSuppliers] = useState<SupplierRow[]>(initialData?.suppliers ?? []);
  const [shippingLines, setShippingLines] = useState<ShippingLineRow[]>(
    initialData?.shippingLines ?? []
  );
  const [locations, setLocations] = useState<LocationRow[]>(initialData?.locations ?? []);
  const [categories, setCategories] = useState<CategoryRow[]>(initialData?.categories ?? []);

  // Forms
  const [supName, setSupName] = useState("");
  const [supPhone, setSupPhone] = useState("");
  const [supAddress, setSupAddress] = useState("");
  const [supWarehouseMap, setSupWarehouseMap] = useState("");
  const [supWeighbridgeMap, setSupWeighbridgeMap] = useState("");

  const [lineName, setLineName] = useState("");
  const [lineScac, setLineScac] = useState("");

  const [locName, setLocName] = useState("");
  const [locProvince, setLocProvince] = useState("");
  const [locWarehouseMap, setLocWarehouseMap] = useState("");
  const [locWeighbridgeMap, setLocWeighbridgeMap] = useState("");

  const copyZaloMaps = async (
    label: string,
    warehouseMapUrl?: string | null,
    weighbridgeMapUrl?: string | null,
    address?: string | null,
  ) => {
    const lines = [
      `📍 ĐỊA ĐIỂM ĐÓNG HÀNG: ${label}`,
      ...(address ? [`- Địa chỉ: ${address}`] : []),
      ...(warehouseMapUrl ? [`- Vị trí kho đóng hàng: ${warehouseMapUrl}`] : []),
      ...(weighbridgeMapUrl ? [`- Vị trí trạm cân: ${weighbridgeMapUrl}`] : []),
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setMsg(`Đã copy link Google Maps của "${label}" để dán gửi Zalo tài xế.`);
    } catch {
      setErrorMsg("Trình duyệt không cho phép copy tự động.");
    }
  };

  const [catId, setCatId] = useState(initialData?.categories?.[0]?.id ?? "");
  const [prodName, setProdName] = useState("Than đòn");
  const [varName, setVarName] = useState("");
  const [pkgType, setPkgType] = useState("CARTON_10KG");
  const [dimL, setDimL] = useState(600);
  const [dimW, setDimW] = useState(400);
  const [dimH, setDimH] = useState(300);
  const [netKg, setNetKg] = useState(10);
  const [isDeformable, setIsDeformable] = useState(false);

  const loadData = async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const res = await apiFetch<{
        suppliers?: SupplierRow[];
        shippingLines?: ShippingLineRow[];
        locations?: LocationRow[];
        categories?: CategoryRow[];
      }>("/api/admin/catalog");
      if (res.ok && res.data) {
        setSuppliers(res.data.suppliers || []);
        setShippingLines(res.data.shippingLines || []);
        setLocations(res.data.locations || []);
        setCategories(res.data.categories || []);
        if (!catId && res.data.categories?.[0]?.id) {
          setCatId(res.data.categories[0].id);
        }
      }
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    if (initialData) return;
    loadData(true);
  }, []);

  const handleSync19Lines = async () => {
    setMsg(null);
    const res = await apiFetch<{ synced: number; total: number }>(
      "/api/admin/catalog/seed-shipping-lines",
      { method: "POST" },
    );
    if (res.ok && res.data) {
      setMsg(
        `Đã đồng bộ đủ ${res.data.synced} hãng tàu tại Việt Nam (tổng ${res.data.total} hãng).`,
      );
      await loadData(false);
      router.refresh();
    } else {
      setMsg(res.error || "Không thể đồng bộ hãng tàu");
    }
  };

  const postItem = async (payload: object, reset: () => void) => {
    setMsg(null);
    setErrorMsg(null);
    setModalError(null);
    const res = await apiFetch("/api/admin/catalog", {
      method: editingId ? "PATCH" : "POST",
      body: JSON.stringify(editingId ? { ...payload, id: editingId } : payload),
    });
    if (res.ok) {
      reset();
      setEditingId(null);
      setModalOpen(false);
      await loadData(false);
      router.refresh();
      setMsg(editingId ? "Đã cập nhật thành công." : "Đã lưu thành công.");
    } else {
      setModalError(res.error || "Lỗi khi lưu dữ liệu");
    }
  };

  const [pendingDelete, setPendingDelete] = useState<{
    entity: "supplier" | "shippingLine" | "location" | "productVariant";
    id: string;
    label: string;
  } | null>(null);
  const [deletingItem, setDeletingItem] = useState(false);

  const deleteItem = (
    entity: "supplier" | "shippingLine" | "location" | "productVariant",
    id: string,
    label: string,
  ) => {
    setPendingDelete({ entity, id, label });
  };

  const confirmDeleteItem = async () => {
    if (!pendingDelete) return;
    const { entity, id, label } = pendingDelete;
    setDeletingItem(true);
    setMsg(null);
    setErrorMsg(null);
    try {
      const res = await apiFetch("/api/admin/catalog", {
        method: "DELETE",
        body: JSON.stringify({ entity, id }),
      });
      if (res.ok) {
        await loadData(false);
        router.refresh();
        setMsg(`Đã xóa "${label}".`);
      } else {
        setErrorMsg(res.error || "Không thể xóa mục này");
      }
    } finally {
      setDeletingItem(false);
      setPendingDelete(null);
    }
  };

  // Realtime modal validation rules
  const lineNameErr = lineName.trim().length < 2 ? "Tên hãng tàu tối thiểu 2 ký tự" : null;
  const lineScacErr =
    lineScac.trim().length > 0 && !/^[A-Za-z]{4}$/.test(lineScac.trim())
      ? "Mã SCAC gồm đúng 4 chữ cái (vd: MAEU)"
      : null;
  const supNameErr = supName.trim().length < 2 ? "Tên nhà cung cấp tối thiểu 2 ký tự" : null;
  const supPhoneErr =
    supPhone.trim().length > 0 && !/^[0-9+\-\s().]{8,18}$/.test(supPhone.trim())
      ? "Số điện thoại chưa đúng định dạng"
      : null;
  const prodValid =
    prodName.trim().length >= 2 &&
    varName.trim().length >= 2 &&
    dimL > 0 &&
    dimW > 0 &&
    dimH > 0 &&
    netKg > 0;
  const locNameErr = locName.trim().length < 2 ? "Tên kho tối thiểu 2 ký tự" : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0d1b2a]">
            Danh mục dữ liệu
          </h1>
        </div>
      </div>

      {msg && (
        <div className="rounded-lg border border-[#cbe3d4] bg-[#eef7f1] px-4 py-2.5 text-xs font-semibold text-[#1f5c3a]">
          {msg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-800">
          {errorMsg}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["customers", "Khách hàng", Users],
            ["shippingLines", `Hãng tàu (${shippingLines.length})`, Ship],
            ["suppliers", `Nhà cung cấp (${suppliers.length})`, Truck],
            ["products", "Sản phẩm & Biến thể", Package],
            ["locations", `Kho đóng hàng (${locations.length})`, MapPin],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
              tab === id
                ? "bg-[#217d3d] text-white"
                : "border border-[#d6cfc2] bg-white text-[#0d1b2a] hover:bg-stone-50"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-xl border border-[#e9e2d5] bg-white p-6 text-sm text-slate-500">
          Đang tải dữ liệu...
        </div>
      ) : (
        <>
          {/* TAB: CUSTOMERS (Phase 9) */}
          {tab === "customers" && (
            <div className="rounded-xl border border-[#e9e2d5] bg-white p-5">
              <CustomersTab />
            </div>
          )}

          {/* TAB: SHIPPING LINES */}
          {tab === "shippingLines" && (
            <div className="space-y-4 rounded-xl border border-[#e9e2d5] bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[#0d1b2a]">
                  Danh sách Hãng tàu
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSync19Lines}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#217d3d] bg-[#eef7f1] px-3.5 py-1.5 text-xs font-bold text-[#217d3d] hover:bg-[#217d3d] hover:text-white"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Đồng bộ
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(null);
                      setLineName("");
                      setLineScac("");
                      setModalError(null);
                      setModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-full bg-[#217d3d] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#1a6531]"
                  >
                    <Plus className="h-4 w-4" /> Thêm hãng tàu
                  </button>
                </div>
              </div>

              <Modal
                open={modalOpen && tab === "shippingLines"}
                onClose={() => {
                  setEditingId(null);
                  setModalError(null);
                  setModalOpen(false);
                }}
                title={editingId ? "Cập nhật hãng tàu" : "Thêm hãng tàu mới"}
              >
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (lineNameErr || lineScacErr) return;
                    postItem(
                      {
                        entity: "shippingLine",
                        name: lineName.trim(),
                        scacCode: lineScac.trim().toUpperCase(),
                      },
                      () => {
                        setLineName("");
                        setLineScac("");
                      },
                    );
                  }}
                  noValidate
                  className="space-y-3.5"
                >
                  {modalError && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">
                      {modalError}
                    </div>
                  )}
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600">
                      Tên hãng tàu
                    </label>
                    <input
                      type="text"
                      placeholder="VD: Maersk Line"
                      value={lineName}
                      onChange={(e) => setLineName(e.target.value)}
                      className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none ${
                        lineName.length > 0 && lineNameErr
                          ? "border-red-400 bg-red-50/40"
                          : "border-[#d6cfc2] focus:border-[#217d3d]"
                      }`}
                    />
                    {lineName.length > 0 && lineNameErr && (
                      <p className="mt-1 text-[11px] font-medium text-red-600">{lineNameErr}</p>
                    )}
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600">
                      Mã SCAC (tuỳ chọn)
                    </label>
                    <input
                      type="text"
                      placeholder="VD: MAEU"
                      maxLength={4}
                      value={lineScac}
                      onChange={(e) => setLineScac(e.target.value.toUpperCase())}
                      className={`w-full rounded-lg border px-3 py-2 font-mono text-sm uppercase focus:outline-none ${
                        lineScacErr ? "border-red-400 bg-red-50/40" : "border-[#d6cfc2] focus:border-[#217d3d]"
                      }`}
                    />
                    {lineScacErr && (
                      <p className="mt-1 text-[11px] font-medium text-red-600">{lineScacErr}</p>
                    )}
                  </div>
                  <div className="flex justify-end gap-2 border-t border-[#e9e2d5] pt-3">
                    <button
                      type="button"
                      onClick={() => setModalOpen(false)}
                      className="rounded-full border border-[#d6cfc2] px-4 py-2 text-xs font-bold text-slate-600"
                    >
                      Hủy
                    </button>
                    <button
                      type="submit"
                      disabled={Boolean(lineNameErr || lineScacErr)}
                      className="inline-flex items-center gap-1 rounded-full bg-[#217d3d] px-5 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Plus className="h-4 w-4" /> Lưu hãng tàu
                    </button>
                  </div>
                </form>
              </Modal>

              {/* Mobile Cards: Hãng tàu */}
              <div className="space-y-2 md:hidden">
                {shippingLines.map((l, idx) => (
                  <div
                    key={l.id}
                    className="rounded-lg border border-[#e9e2d5] bg-[#fffbf6]/60 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#0d1b2a]">
                        {idx + 1}. {l.name}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-stone-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-600">
                          {l.scacCode || "—"}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(l.id);
                            setLineName(l.name);
                            setLineScac(l.scacCode || "");
                            setModalError(null);
                            setModalOpen(true);
                          }}
                          className="rounded border border-[#d6cfc2] bg-white p-1 text-slate-600 hover:text-[#217d3d]"
                          aria-label="Sửa hãng tàu"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteItem("shippingLine", l.id, l.name)}
                          className="rounded border border-red-200 bg-white p-1 text-red-600 hover:bg-red-50"
                          aria-label="Xóa hãng tàu"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    {l.trackingUrl && (
                      <div className="mt-1 truncate text-[11px] text-slate-500">
                        {l.trackingUrl}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Desktop Table: Hãng tàu */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#e9e2d5] text-xs font-semibold text-slate-500">
                      <th className="py-2 pr-3">#</th>
                      <th className="px-3 py-2">Tên hãng tàu</th>
                      <th className="px-3 py-2">SCAC</th>
                      <th className="px-3 py-2">Link Tracking</th>
                      <th className="py-2 pl-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {shippingLines.map((l, idx) => (
                      <tr key={l.id}>
                        <td className="py-2 pr-3 text-xs text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-2 font-semibold">{l.name}</td>
                        <td className="px-3 py-2 font-mono text-xs text-slate-600">
                          {l.scacCode || "—"}
                        </td>
                        <td className="max-w-[260px] truncate px-3 py-2 text-xs text-slate-500">
                          {l.trackingUrl || "—"}
                        </td>
                        <td className="whitespace-nowrap py-2 pl-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(l.id);
                                setLineName(l.name);
                                setLineScac(l.scacCode || "");
                                setModalError(null);
                                setModalOpen(true);
                              }}
                              className="rounded border border-[#d6cfc2] p-1 text-slate-600 hover:border-[#217d3d] hover:text-[#217d3d]"
                              title="Sửa"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteItem("shippingLine", l.id, l.name)}
                              className="rounded border border-red-200 p-1 text-red-600 hover:bg-red-50"
                              title="Xóa"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB: SUPPLIERS */}
          {tab === "suppliers" && (
            <div className="space-y-4 rounded-xl border border-[#e9e2d5] bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[#0d1b2a]">
                  Nhà cung cấp (Lò than / Xưởng)
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setSupName("");
                    setSupPhone("");
                    setSupAddress("");
                    setSupWarehouseMap("");
                    setSupWeighbridgeMap("");
                    setModalError(null);
                    setModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-[#217d3d] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#1a6531]"
                >
                  <Plus className="h-4 w-4" /> Thêm NCC
                </button>
              </div>

              <Modal
                open={modalOpen && tab === "suppliers"}
                onClose={() => {
                  setEditingId(null);
                  setModalOpen(false);
                }}
                title={editingId ? "Cập nhật nhà cung cấp" : "Thêm nhà cung cấp mới"}
              >
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    postItem(
                      {
                        entity: "supplier",
                        name: supName,
                        phone: supPhone,
                        address: supAddress,
                        warehouseMapUrl: supWarehouseMap.trim() || null,
                        weighbridgeMapUrl: supWeighbridgeMap.trim() || null,
                      },
                      () => {
                        setSupName("");
                        setSupPhone("");
                        setSupAddress("");
                        setSupWarehouseMap("");
                        setSupWeighbridgeMap("");
                      },
                    );
                  }}
                  className="space-y-3.5"
                >
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600">
                      Tên nhà cung cấp
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="VD: Lò than Hậu Giang"
                      value={supName}
                      onChange={(e) => setSupName(e.target.value)}
                      className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600">
                      Số điện thoại
                    </label>
                    <input
                      type="text"
                      placeholder="09xx xxx xxx"
                      value={supPhone}
                      onChange={(e) => setSupPhone(e.target.value)}
                      className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600">
                      Địa chỉ / Tỉnh
                    </label>
                    <input
                      type="text"
                      placeholder="Hậu Giang / Bến Tre..."
                      value={supAddress}
                      onChange={(e) => setSupAddress(e.target.value)}
                      className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600">
                      Google Maps — Vị trí kho đóng hàng
                    </label>
                    <input
                      type="url"
                      placeholder="https://maps.app.goo.gl/..."
                      value={supWarehouseMap}
                      onChange={(e) => setSupWarehouseMap(e.target.value)}
                      className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600">
                      Google Maps — Vị trí trạm cân
                    </label>
                    <input
                      type="url"
                      placeholder="https://maps.app.goo.gl/..."
                      value={supWeighbridgeMap}
                      onChange={(e) => setSupWeighbridgeMap(e.target.value)}
                      className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="flex justify-end gap-2 border-t border-[#e9e2d5] pt-3">
                    <button
                      type="button"
                      onClick={() => setModalOpen(false)}
                      className="rounded-full border border-[#d6cfc2] px-4 py-2 text-xs font-bold text-slate-600"
                    >
                      Hủy
                    </button>
                    <button
                      type="submit"
                      disabled={Boolean(supNameErr || supPhoneErr)}
                      className="inline-flex items-center gap-1 rounded-full bg-[#217d3d] px-5 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Plus className="h-4 w-4" /> Lưu NCC
                    </button>
                  </div>
                </form>
              </Modal>

              {/* Mobile Cards: Nhà cung cấp */}
              <div className="space-y-2 md:hidden">
                {suppliers.map((s) => (
                  <div
                    key={s.id}
                    className="rounded-lg border border-[#e9e2d5] bg-[#fffbf6]/60 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#0d1b2a]">{s.name}</span>
                      <div className="flex items-center gap-1">
                        {(s.warehouseMapUrl || s.weighbridgeMapUrl) && (
                          <button
                            type="button"
                            onClick={() =>
                              copyZaloMaps(
                                s.name,
                                s.warehouseMapUrl,
                                s.weighbridgeMapUrl,
                                s.address,
                              )
                            }
                            className="inline-flex items-center gap-1 rounded border border-[#217d3d] bg-[#eef7f1] px-1.5 py-0.5 text-[10px] font-semibold text-[#217d3d]"
                          >
                            <Copy className="h-2.5 w-2.5" /> Zalo
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(s.name).catch(() => {});
                            setMsg(`Đã sao chép "${s.name}"`);
                          }}
                          className="rounded border border-slate-200 bg-white p-1 text-slate-600"
                          title="Sao chép tên NCC"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(s.id);
                            setSupName(s.name);
                            setSupPhone(s.phone || "");
                            setSupAddress(s.address || "");
                            setSupWarehouseMap(s.warehouseMapUrl || "");
                            setSupWeighbridgeMap(s.weighbridgeMapUrl || "");
                            setModalError(null);
                            setModalOpen(true);
                          }}
                          className="rounded border border-[#d6cfc2] bg-white p-1 text-slate-600"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteItem("supplier", s.id, s.name)}
                          className="rounded border border-red-200 bg-white p-1 text-red-600"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    <div className="mt-1 flex flex-wrap justify-between gap-2 text-slate-600">
                      <span>{s.phone || "—"}</span>
                      <span>{s.address || "—"}</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table: Nhà cung cấp */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#e9e2d5] text-xs font-semibold text-slate-500">
                      <th className="py-2 pr-3">Tên NCC</th>
                      <th className="px-3 py-2">Điện thoại</th>
                      <th className="px-3 py-2">Địa chỉ</th>
                      <th className="py-2 pl-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {suppliers.map((s) => (
                      <tr key={s.id}>
                        <td className="py-2 pr-3 font-semibold">{s.name}</td>
                        <td className="px-3 py-2 text-slate-600">
                          {s.phone || "—"}
                        </td>
                        <td className="px-3 py-2 text-slate-600">
                          {s.address || "—"}
                        </td>
                        <td className="whitespace-nowrap py-2 pl-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(s.name).catch(() => {});
                                setMsg(`Đã sao chép "${s.name}"`);
                              }}
                              className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100"
                              title="Sao chép tên NCC"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                            {(s.warehouseMapUrl || s.weighbridgeMapUrl) && (
                              <button
                                type="button"
                                onClick={() =>
                                  copyZaloMaps(
                                    s.name,
                                    s.warehouseMapUrl,
                                    s.weighbridgeMapUrl,
                                    s.address,
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded border border-[#217d3d] bg-[#eef7f1] px-2 py-1 text-[11px] font-semibold text-[#217d3d] hover:bg-[#dcf0e3]"
                                title="Copy link Maps gửi Zalo tài xế"
                              >
                                <Copy className="h-3 w-3" /> Zalo
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(s.id);
                                setSupName(s.name);
                                setSupPhone(s.phone || "");
                                setSupAddress(s.address || "");
                                setSupWarehouseMap(s.warehouseMapUrl || "");
                                setSupWeighbridgeMap(s.weighbridgeMapUrl || "");
                                setModalError(null);
                                setModalOpen(true);
                              }}
                              className="rounded border border-[#d6cfc2] p-1 text-slate-600 hover:border-[#217d3d] hover:text-[#217d3d]"
                              title="Sửa"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteItem("supplier", s.id, s.name)}
                              className="rounded border border-red-200 p-1 text-red-600 hover:bg-red-50"
                              title="Xóa"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB: PRODUCTS & VARIANTS */}
          {tab === "products" && (
            <div className="space-y-4 rounded-xl border border-[#e9e2d5] bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[#0d1b2a]">
                  Sản phẩm &amp; Biến thể
                </h2>
                <button
                  type="button"
                  onClick={() => setModalOpen(true)}
                  className="inline-flex items-center gap-1 rounded-full bg-[#217d3d] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#1a6531]"
                >
                  <Plus className="h-4 w-4" /> Thêm biến thể
                </button>
              </div>

              <Modal
                open={modalOpen && tab === "products"}
                onClose={() => setModalOpen(false)}
                title="Thêm sản phẩm & biến thể mới"
                maxWidthClass="max-w-xl"
              >
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    postItem(
                      {
                        entity: "productVariant",
                        categoryId: catId,
                        productName: prodName,
                        variantName: varName,
                        packagingType: pkgType,
                        lengthMm: dimL,
                        widthMm: dimW,
                        heightMm: dimH,
                        netWeightKg: netKg,
                        grossWeightKg: Number((netKg + 0.5).toFixed(2)),
                        isDeformable,
                        bulgePct: isDeformable ? 3 : 0,
                      },
                      () => setVarName(""),
                    );
                  }}
                  className="space-y-3.5"
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600">
                        Ngành hàng
                      </label>
                      <select
                        value={catId}
                        onChange={(e) => setCatId(e.target.value)}
                        className="w-full rounded-lg border border-[#d6cfc2] bg-white px-2.5 py-2 text-sm font-semibold"
                      >
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600">
                        Quy cách đóng gói
                      </label>
                      <select
                        value={pkgType}
                        onChange={(e) => {
                          setPkgType(e.target.value);
                          setIsDeformable(e.target.value.startsWith("PP_BAG"));
                        }}
                        className="w-full rounded-lg border border-[#d6cfc2] bg-white px-2.5 py-2 text-sm"
                      >
                        <option value="CARTON_10KG">Thùng 10kg</option>
                        <option value="CARTON_15KG">Thùng 15kg</option>
                        <option value="PP_BAG_5KG">Bao PP 5kg</option>
                        <option value="PP_BAG_10KG">Bao PP 10kg</option>
                        <option value="PP_BAG_20KG">Bao PP 20kg</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600">
                        Nhóm sản phẩm
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="VD: Than đòn"
                        value={prodName}
                        onChange={(e) => setProdName(e.target.value)}
                        className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600">
                        Tên biến thể
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="VD: Sì ke 15kg"
                        value={varName}
                        onChange={(e) => setVarName(e.target.value)}
                        className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600">
                        Dài (mm)
                      </label>
                      <input
                        type="number"
                        value={dimL}
                        onChange={(e) => setDimL(Number(e.target.value))}
                        className="w-full rounded-lg border border-[#d6cfc2] px-2.5 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600">
                        Rộng (mm)
                      </label>
                      <input
                        type="number"
                        value={dimW}
                        onChange={(e) => setDimW(Number(e.target.value))}
                        className="w-full rounded-lg border border-[#d6cfc2] px-2.5 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600">
                        Cao (mm)
                      </label>
                      <input
                        type="number"
                        value={dimH}
                        onChange={(e) => setDimH(Number(e.target.value))}
                        className="w-full rounded-lg border border-[#d6cfc2] px-2.5 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600">
                        Kg / đơn vị
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={netKg}
                        onChange={(e) => setNetKg(Number(e.target.value))}
                        className="w-full rounded-lg border border-[#d6cfc2] px-2.5 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 border-t border-[#e9e2d5] pt-3">
                    <button
                      type="button"
                      onClick={() => setModalOpen(false)}
                      className="rounded-full border border-[#d6cfc2] px-4 py-2 text-xs font-bold text-slate-600"
                    >
                      Hủy
                    </button>
                    <button
                      type="submit"
                      disabled={!prodValid}
                      className="inline-flex items-center gap-1 rounded-full bg-[#217d3d] px-5 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Plus className="h-4 w-4" /> Lưu biến thể
                    </button>
                  </div>
                </form>
              </Modal>

              <div className="space-y-3">
                {categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="rounded-lg border border-[#e9e2d5] p-3"
                  >
                    <div className="text-xs font-bold uppercase tracking-wide text-[#217d3d]">
                      {cat.name} ({cat.commodityType})
                    </div>
                    {cat.products.length === 0 ? (
                      <p className="mt-1 text-xs text-slate-400">
                        Chưa có sản phẩm nào.
                      </p>
                    ) : (
                      <div className="mt-2 space-y-2">
                        {cat.products.map((p) => (
                          <div key={p.id}>
                            <div className="text-sm font-bold text-[#0d1b2a]">
                              {p.name}
                            </div>
                            <div className="mt-1 flex flex-wrap gap-1.5">
                              {p.variants.map((v) => (
                                <span
                                  key={v.id}
                                  className="inline-flex items-center gap-1.5 rounded-md border border-[#e9e2d5] bg-[#fffbf6] px-2.5 py-1 text-xs"
                                >
                                  <span>
                                    <strong>{v.name}</strong> · {v.lengthMm}×
                                    {v.widthMm}×{v.heightMm}mm · {v.netWeightKg}kg
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingId(v.id);
                                      setCatId(cat.id);
                                      setProdName(p.name);
                                      setVarName(v.name);
                                      setPkgType(v.packagingType);
                                      setDimL(v.lengthMm);
                                      setDimW(v.widthMm);
                                      setDimH(v.heightMm);
                                      setNetKg(Number(v.netWeightKg));
                                      setIsDeformable(v.isDeformable);
                                      setModalError(null);
                                      setModalOpen(true);
                                    }}
                                    className="text-slate-400 hover:text-[#217d3d]"
                                    title="Sửa biến thể"
                                  >
                                    <Pencil className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      deleteItem("productVariant", v.id, v.name)
                                    }
                                    className="text-slate-400 hover:text-red-600"
                                    title="Xóa biến thể"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </span>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB: LOCATIONS */}
          {tab === "locations" && (
            <div className="space-y-4 rounded-xl border border-[#e9e2d5] bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[#0d1b2a]">
                  Địa điểm đóng hàng (Kho / Bãi)
                </h2>
                <button
                  type="button"
                  onClick={() => setModalOpen(true)}
                  className="inline-flex items-center gap-1 rounded-full bg-[#217d3d] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#1a6531]"
                >
                  <Plus className="h-4 w-4" /> Thêm kho đóng hàng
                </button>
              </div>

              <Modal
                open={modalOpen && tab === "locations"}
                onClose={() => setModalOpen(false)}
                title="Thêm địa điểm đóng hàng mới"
              >
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    postItem(
                      {
                        entity: "location",
                        name: locName,
                        province: locProvince,
                        warehouseMapUrl: locWarehouseMap.trim() || null,
                        weighbridgeMapUrl: locWeighbridgeMap.trim() || null,
                      },
                      () => {
                        setLocName("");
                        setLocProvince("");
                        setLocWarehouseMap("");
                        setLocWeighbridgeMap("");
                      },
                    );
                  }}
                  className="space-y-3.5"
                >
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600">
                      Tên kho / địa điểm đóng hàng
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="VD: Kho Hậu Giang"
                      value={locName}
                      onChange={(e) => setLocName(e.target.value)}
                      className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600">
                      Tỉnh / Thành phố
                    </label>
                    <input
                      type="text"
                      placeholder="VD: Hậu Giang / TP.HCM"
                      value={locProvince}
                      onChange={(e) => setLocProvince(e.target.value)}
                      className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600">
                      Google Maps — Vị trí kho đóng hàng
                    </label>
                    <input
                      type="url"
                      placeholder="https://maps.app.goo.gl/..."
                      value={locWarehouseMap}
                      onChange={(e) => setLocWarehouseMap(e.target.value)}
                      className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600">
                      Google Maps — Vị trí trạm cân
                    </label>
                    <input
                      type="url"
                      placeholder="https://maps.app.goo.gl/..."
                      value={locWeighbridgeMap}
                      onChange={(e) => setLocWeighbridgeMap(e.target.value)}
                      className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="flex justify-end gap-2 border-t border-[#e9e2d5] pt-3">
                    <button
                      type="button"
                      onClick={() => setModalOpen(false)}
                      className="rounded-full border border-[#d6cfc2] px-4 py-2 text-xs font-bold text-slate-600"
                    >
                      Hủy
                    </button>
                    <button
                      type="submit"
                      disabled={Boolean(locNameErr)}
                      className="inline-flex items-center gap-1 rounded-full bg-[#217d3d] px-5 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Plus className="h-4 w-4" /> Lưu địa điểm
                    </button>
                  </div>
                </form>
              </Modal>

              <ul className="divide-y divide-stone-100 text-sm">
                {locations.map((loc) => (
                  <li
                    key={loc.id}
                    className="flex items-center justify-between gap-2 py-2.5"
                  >
                    <div>
                      <span className="font-semibold text-[#0d1b2a]">
                        {loc.name}
                      </span>
                      {loc.province && (
                        <span className="ml-2 text-xs text-slate-500">
                          · {loc.province}
                        </span>
                      )}
                    </div>
                    <div className="inline-flex items-center gap-1">
                      {(loc.warehouseMapUrl || loc.weighbridgeMapUrl) && (
                        <button
                          type="button"
                          onClick={() =>
                            copyZaloMaps(
                              loc.name,
                              loc.warehouseMapUrl,
                              loc.weighbridgeMapUrl,
                              loc.province,
                            )
                          }
                          className="inline-flex items-center gap-1 rounded border border-[#217d3d] bg-[#eef7f1] px-2 py-1 text-[11px] font-semibold text-[#217d3d] hover:bg-[#dcf0e3]"
                          title="Copy link Maps gửi Zalo tài xế"
                        >
                          <Copy className="h-3 w-3" /> Zalo
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(loc.id);
                          setLocName(loc.name);
                          setLocProvince(loc.province || "");
                          setLocWarehouseMap(loc.warehouseMapUrl || "");
                          setLocWeighbridgeMap(loc.weighbridgeMapUrl || "");
                          setModalError(null);
                          setModalOpen(true);
                        }}
                        className="rounded border border-[#d6cfc2] p-1 text-slate-600 hover:border-[#217d3d] hover:text-[#217d3d]"
                        title="Sửa kho"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteItem("location", loc.id, loc.name)}
                        className="rounded border border-red-200 p-1 text-red-600 hover:bg-red-50"
                        title="Xóa kho"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Xác nhận xóa"
        message={`Xác nhận xóa "${pendingDelete?.label ?? ""}"?`}
        confirmLabel="Xóa"
        loading={deletingItem}
        onConfirm={confirmDeleteItem}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
