"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { MapPin, Package, Plus, RefreshCw, Ship, Truck } from "lucide-react";
import { apiFetch } from "@/lib/api-client";

interface SupplierRow {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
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

type TabId = "suppliers" | "products" | "shippingLines" | "locations";

export function CatalogManager() {
  const router = useRouter();
  const [tab, setTab] = useState<TabId>("shippingLines");
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);

  const [suppliers, setSuppliers] = useState<SupplierRow[]>([]);
  const [shippingLines, setShippingLines] = useState<ShippingLineRow[]>([]);
  const [locations, setLocations] = useState<LocationRow[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);

  // Forms
  const [supName, setSupName] = useState("");
  const [supPhone, setSupPhone] = useState("");
  const [supAddress, setSupAddress] = useState("");

  const [lineName, setLineName] = useState("");
  const [lineScac, setLineScac] = useState("");

  const [locName, setLocName] = useState("");
  const [locProvince, setLocProvince] = useState("");

  const [catId, setCatId] = useState("");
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
    loadData(true);
  }, []);

  const handleSync19Lines = async () => {
    setMsg(null);
    const res = await apiFetch<{ synced: number; total: number }>(
      "/api/admin/catalog/seed-shipping-lines",
      { method: "POST" }
    );
    if (res.ok && res.data) {
      setMsg(`Đã đồng bộ đủ ${res.data.synced} hãng tàu tại Việt Nam (tổng ${res.data.total} hãng).`);
      await loadData(false);
      router.refresh();
    } else {
      setMsg(res.error || "Không thể đồng bộ hãng tàu");
    }
  };

  const postItem = async (payload: object, reset: () => void) => {
    setMsg(null);
    const res = await apiFetch("/api/admin/catalog", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      reset();
      await loadData(false);
      router.refresh();
      setMsg("Đã lưu thành công.");
    } else {
      setMsg(res.error || "Lỗi khi lưu");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0d1b2a]">
            Danh mục Master Data
          </h1>
          <p className="text-sm text-slate-600">
            Quản lý 19 hãng tàu VN, Nhà cung cấp lò than, Sản phẩm/Biến thể (Than &amp; Trái cây) và Địa điểm đóng hàng.
          </p>
        </div>
      </div>

      {msg && (
        <div className="rounded-lg border border-[#cbe3d4] bg-[#eef7f1] px-4 py-2.5 text-xs font-semibold text-[#1f5c3a]">
          {msg}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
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
          {/* TAB: SHIPPING LINES */}
          {tab === "shippingLines" && (
            <div className="space-y-4 rounded-xl border border-[#e9e2d5] bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[#0d1b2a]">Danh sách Hãng tàu</h2>
                <button
                  type="button"
                  onClick={handleSync19Lines}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#217d3d] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#1a6531]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Đồng bộ 19 hãng tàu VN
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  postItem(
                    { entity: "shippingLine", name: lineName, scacCode: lineScac },
                    () => {
                      setLineName("");
                      setLineScac("");
                    }
                  );
                }}
                className="flex flex-wrap gap-2"
              >
                <input
                  type="text"
                  required
                  placeholder="Tên hãng tàu mới..."
                  value={lineName}
                  onChange={(e) => setLineName(e.target.value)}
                  className="flex-1 rounded-lg border border-[#d6cfc2] px-3 py-1.5 text-sm"
                />
                <input
                  type="text"
                  placeholder="Mã SCAC (vd: MAEU)"
                  value={lineScac}
                  onChange={(e) => setLineScac(e.target.value)}
                  className="w-40 rounded-lg border border-[#d6cfc2] px-3 py-1.5 text-sm"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-lg bg-[#0d1b2a] px-3.5 py-1.5 text-xs font-bold text-white"
                >
                  <Plus className="h-4 w-4" /> Thêm
                </button>
              </form>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#e9e2d5] text-xs font-semibold text-slate-500">
                      <th className="py-2 pr-3">#</th>
                      <th className="px-3 py-2">Tên hãng tàu</th>
                      <th className="px-3 py-2">SCAC</th>
                      <th className="py-2 pl-3">Link Tracking</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {shippingLines.map((l, idx) => (
                      <tr key={l.id}>
                        <td className="py-2 pr-3 text-xs text-slate-400">{idx + 1}</td>
                        <td className="px-3 py-2 font-semibold">{l.name}</td>
                        <td className="px-3 py-2 font-mono text-xs text-slate-600">
                          {l.scacCode || "—"}
                        </td>
                        <td className="py-2 pl-3 text-xs text-slate-500 truncate max-w-[260px]">
                          {l.trackingUrl || "—"}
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
              <h2 className="text-base font-bold text-[#0d1b2a]">Nhà cung cấp (Lò than / Xưởng)</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  postItem(
                    { entity: "supplier", name: supName, phone: supPhone, address: supAddress },
                    () => {
                      setSupName("");
                      setSupPhone("");
                      setSupAddress("");
                    }
                  );
                }}
                className="grid gap-2 sm:grid-cols-4"
              >
                <input
                  type="text"
                  required
                  placeholder="Tên nhà cung cấp"
                  value={supName}
                  onChange={(e) => setSupName(e.target.value)}
                  className="rounded-lg border border-[#d6cfc2] px-3 py-1.5 text-sm"
                />
                <input
                  type="text"
                  placeholder="Số điện thoại"
                  value={supPhone}
                  onChange={(e) => setSupPhone(e.target.value)}
                  className="rounded-lg border border-[#d6cfc2] px-3 py-1.5 text-sm"
                />
                <input
                  type="text"
                  placeholder="Địa chỉ / Tỉnh"
                  value={supAddress}
                  onChange={(e) => setSupAddress(e.target.value)}
                  className="rounded-lg border border-[#d6cfc2] px-3 py-1.5 text-sm"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#217d3d] px-3.5 py-1.5 text-xs font-bold text-white"
                >
                  <Plus className="h-4 w-4" /> Thêm NCC
                </button>
              </form>

              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#e9e2d5] text-xs font-semibold text-slate-500">
                    <th className="py-2 pr-3">Tên NCC</th>
                    <th className="px-3 py-2">Điện thoại</th>
                    <th className="py-2 pl-3">Địa chỉ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {suppliers.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2 pr-3 font-semibold">{s.name}</td>
                      <td className="px-3 py-2 text-slate-600">{s.phone || "—"}</td>
                      <td className="py-2 pl-3 text-slate-600">{s.address || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB: PRODUCTS & VARIANTS */}
          {tab === "products" && (
            <div className="space-y-4 rounded-xl border border-[#e9e2d5] bg-white p-5">
              <h2 className="text-base font-bold text-[#0d1b2a]">
                Sản phẩm &amp; Biến thể (Than đòn / Sì ke / Than cục / Trái cây)
              </h2>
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
                    () => setVarName("")
                  );
                }}
                className="grid gap-2 sm:grid-cols-3 lg:grid-cols-4"
              >
                <select
                  value={catId}
                  onChange={(e) => setCatId(e.target.value)}
                  className="rounded-lg border border-[#d6cfc2] bg-white px-2.5 py-1.5 text-xs font-semibold"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  placeholder="Nhóm SP (vd: Than đòn)"
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  className="rounded-lg border border-[#d6cfc2] px-2.5 py-1.5 text-sm"
                />
                <input
                  type="text"
                  required
                  placeholder="Biến thể (vd: Sì ke 15kg)"
                  value={varName}
                  onChange={(e) => setVarName(e.target.value)}
                  className="rounded-lg border border-[#d6cfc2] px-2.5 py-1.5 text-sm"
                />
                <select
                  value={pkgType}
                  onChange={(e) => {
                    setPkgType(e.target.value);
                    setIsDeformable(e.target.value.startsWith("PP_BAG"));
                  }}
                  className="rounded-lg border border-[#d6cfc2] bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="CARTON_10KG">Thùng 10kg</option>
                  <option value="CARTON_15KG">Thùng 15kg</option>
                  <option value="PP_BAG_5KG">Bao PP 5kg</option>
                  <option value="PP_BAG_10KG">Bao PP 10kg</option>
                  <option value="PP_BAG_20KG">Bao PP 20kg</option>
                </select>
                <input
                  type="number"
                  value={dimL}
                  onChange={(e) => setDimL(Number(e.target.value))}
                  placeholder="Dài (mm)"
                  className="rounded-lg border border-[#d6cfc2] px-2.5 py-1.5 text-sm"
                />
                <input
                  type="number"
                  value={dimW}
                  onChange={(e) => setDimW(Number(e.target.value))}
                  placeholder="Rộng (mm)"
                  className="rounded-lg border border-[#d6cfc2] px-2.5 py-1.5 text-sm"
                />
                <input
                  type="number"
                  value={dimH}
                  onChange={(e) => setDimH(Number(e.target.value))}
                  placeholder="Cao (mm)"
                  className="rounded-lg border border-[#d6cfc2] px-2.5 py-1.5 text-sm"
                />
                <div className="flex gap-2">
                  <input
                    type="number"
                    step="0.1"
                    value={netKg}
                    onChange={(e) => setNetKg(Number(e.target.value))}
                    placeholder="Net kg"
                    className="w-24 rounded-lg border border-[#d6cfc2] px-2.5 py-1.5 text-sm"
                  />
                  <button
                    type="submit"
                    className="flex-1 rounded-lg bg-[#217d3d] px-3 py-1.5 text-xs font-bold text-white"
                  >
                    + Thêm
                  </button>
                </div>
              </form>

              <div className="space-y-3">
                {categories.map((cat) => (
                  <div key={cat.id} className="rounded-lg border border-[#e9e2d5] p-3">
                    <div className="text-xs font-bold uppercase tracking-wide text-[#217d3d]">
                      {cat.name} ({cat.commodityType})
                    </div>
                    {cat.products.length === 0 ? (
                      <p className="mt-1 text-xs text-slate-400">Chưa có sản phẩm nào.</p>
                    ) : (
                      <div className="mt-2 space-y-2">
                        {cat.products.map((p) => (
                          <div key={p.id}>
                            <div className="text-sm font-bold text-[#0d1b2a]">{p.name}</div>
                            <div className="mt-1 flex flex-wrap gap-1.5">
                              {p.variants.map((v) => (
                                <span
                                  key={v.id}
                                  className="rounded-md border border-[#e9e2d5] bg-[#fffbf6] px-2.5 py-1 text-xs"
                                >
                                  <strong>{v.name}</strong> · {v.lengthMm}×{v.widthMm}×{v.heightMm}mm ·{" "}
                                  {v.netWeightKg}kg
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
              <h2 className="text-base font-bold text-[#0d1b2a]">Địa điểm đóng hàng (Kho / Bãi)</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  postItem(
                    { entity: "location", name: locName, province: locProvince },
                    () => {
                      setLocName("");
                      setLocProvince("");
                    }
                  );
                }}
                className="flex flex-wrap gap-2"
              >
                <input
                  type="text"
                  required
                  placeholder="Tên kho / địa điểm đóng hàng"
                  value={locName}
                  onChange={(e) => setLocName(e.target.value)}
                  className="flex-1 rounded-lg border border-[#d6cfc2] px-3 py-1.5 text-sm"
                />
                <input
                  type="text"
                  placeholder="Tỉnh / Thành phố"
                  value={locProvince}
                  onChange={(e) => setLocProvince(e.target.value)}
                  className="w-48 rounded-lg border border-[#d6cfc2] px-3 py-1.5 text-sm"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-lg bg-[#217d3d] px-3.5 py-1.5 text-xs font-bold text-white"
                >
                  <Plus className="h-4 w-4" /> Thêm
                </button>
              </form>

              <ul className="divide-y divide-stone-100 text-sm">
                {locations.map((loc) => (
                  <li key={loc.id} className="flex items-center justify-between py-2">
                    <span className="font-semibold text-[#0d1b2a]">{loc.name}</span>
                    <span className="text-xs text-slate-500">{loc.province || "—"}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}
