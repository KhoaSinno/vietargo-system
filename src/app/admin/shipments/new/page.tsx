"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { apiFetch } from "@/lib/api-client";

interface OptionItem {
  id: string;
  name: string;
}

export default function NewShipmentPage() {
  const router = useRouter();
  const [buyerName, setBuyerName] = useState("");
  const [commodityType, setCommodityType] = useState<"CHARCOAL" | "FRUIT" | "GENERAL">("CHARCOAL");
  const [charcoalNylonWrap, setCharcoalNylonWrap] = useState(true);
  const [containerCount, setContainerCount] = useState(1);
  const [containerType, setContainerType] = useState<"20DC" | "40DC" | "40HC" | "45HC">("40HC");
  const [bookingNumber, setBookingNumber] = useState("");
  const [shippingLineId, setShippingLineId] = useState("");
  const [forwarderAgent, setForwarderAgent] = useState("");
  const [polPort, setPolPort] = useState("HCM");
  const [podPort, setPodPort] = useState("");
  const [loadingLocationId, setLoadingLocationId] = useState("");
  const [plannedExportDate, setPlannedExportDate] = useState("");
  const [estimatedFxRate, setEstimatedFxRate] = useState(26110);
  const [fxSource, setFxSource] = useState<string>("");

  const [shippingLines, setShippingLines] = useState<OptionItem[]>([]);
  const [locations, setLocations] = useState<OptionItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fetchFx = async (refresh = false) => {
    const res = await apiFetch<{ rateVndPerUsd: number; source: string }>(
      `/api/admin/fx/latest${refresh ? "?refresh=1" : ""}`
    );
    if (res.ok && res.data) {
      setEstimatedFxRate(res.data.rateVndPerUsd);
      setFxSource(res.data.source);
    }
  };

  useEffect(() => {
    fetchFx();
    apiFetch<{ shippingLines?: OptionItem[]; locations?: OptionItem[] }>("/api/admin/catalog").then(
      (res) => {
        if (res.ok && res.data) {
          setShippingLines(res.data.shippingLines || []);
          setLocations(res.data.locations || []);
        }
      }
    );
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiFetch<{ shipment: { id: string } }>("/api/admin/shipments", {
        method: "POST",
        body: JSON.stringify({
          buyerName,
          commodityType,
          charcoalNylonWrap,
          containerCount,
          containerType,
          bookingNumber: bookingNumber || undefined,
          shippingLineId: shippingLineId || null,
          forwarderAgent: forwarderAgent || undefined,
          polPort,
          podPort: podPort || undefined,
          loadingLocationId: loadingLocationId || null,
          plannedExportDate: plannedExportDate || null,
          estimatedFxRate,
        }),
      });
      if (!res.ok || !res.data) {
        setError(res.error || "Không thể khởi tạo CONT");
        return;
      }
      router.refresh();
      router.push(`/admin/shipments/${res.data.shipment.id}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <Link
          href="/admin/shipments"
          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-[#0d1b2a]"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Quay lại danh sách CONT
        </Link>
        <h1 className="mt-1 text-2xl font-extrabold text-[#0d1b2a]">
          Khởi tạo hồ sơ CONT mới (Giai đoạn 1 · Dự toán)
        </h1>
        <p className="text-sm text-slate-600">
          Hệ thống sẽ tự động tạo sẵn 17 dòng chi phí nội địa theo mẫu Excel và khóa tỷ giá dự toán USD/VND.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800">
          {error}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-xl border border-[#e9e2d5] bg-white p-5 sm:p-6"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Tên Khách hàng / Buyer *
            </label>
            <input
              type="text"
              required
              placeholder="VD: Al-Noor Trading LLC (Dubai)"
              value={buyerName}
              onChange={(e) => setBuyerName(e.target.value)}
              className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Ngành hàng</label>
            <select
              value={commodityType}
              onChange={(e) => {
                const v = e.target.value as "CHARCOAL" | "FRUIT" | "GENERAL";
                setCommodityType(v);
                setCharcoalNylonWrap(v === "CHARCOAL");
              }}
              className="w-full rounded-lg border border-[#d6cfc2] bg-white px-3 py-2 text-sm"
            >
              <option value="CHARCOAL">Than xuất khẩu (-20 cm bọc nilon)</option>
              <option value="FRUIT">Trái cây xuất khẩu (Cont lạnh)</option>
              <option value="GENERAL">Hàng hóa thông thường</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Loại Cont</label>
              <select
                value={containerType}
                onChange={(e) =>
                  setContainerType(e.target.value as "20DC" | "40DC" | "40HC" | "45HC")
                }
                className="w-full rounded-lg border border-[#d6cfc2] bg-white px-2.5 py-2 text-sm font-semibold"
              >
                <option value="20DC">20&apos; DC</option>
                <option value="40DC">40&apos; DC</option>
                <option value="40HC">40&apos; HC</option>
                <option value="45HC">45&apos; HC</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Số lượng Cont</label>
              <input
                type="number"
                min={1}
                max={30}
                value={containerCount}
                onChange={(e) => setContainerCount(Math.max(1, Number(e.target.value || 1)))}
                className="w-full rounded-lg border border-[#d6cfc2] px-2.5 py-2 text-sm font-bold"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Hãng tàu (19 hãng VN)
            </label>
            <select
              value={shippingLineId}
              onChange={(e) => setShippingLineId(e.target.value)}
              className="w-full rounded-lg border border-[#d6cfc2] bg-white px-3 py-2 text-sm"
            >
              <option value="">-- Chọn sau --</option>
              {shippingLines.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Đại lý / Forwarder
            </label>
            <input
              type="text"
              placeholder="Tên đại lý báo cước O.F"
              value={forwarderAgent}
              onChange={(e) => setForwarderAgent(e.target.value)}
              className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Cảng đi (POL)</label>
            <input
              type="text"
              value={polPort}
              onChange={(e) => setPolPort(e.target.value)}
              className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Cảng đến (POD)</label>
            <input
              type="text"
              placeholder="VD: Kattupalli / Dammam / Jebel Ali"
              value={podPort}
              onChange={(e) => setPodPort(e.target.value)}
              className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Địa điểm đóng hàng
            </label>
            <select
              value={loadingLocationId}
              onChange={(e) => setLoadingLocationId(e.target.value)}
              className="w-full rounded-lg border border-[#d6cfc2] bg-white px-3 py-2 text-sm"
            >
              <option value="">-- Chọn kho đóng hàng --</option>
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Số Booking (nếu có)
            </label>
            <input
              type="text"
              placeholder="VD: 283064008"
              value={bookingNumber}
              onChange={(e) => setBookingNumber(e.target.value)}
              className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Ngày dự kiến xuất hàng
            </label>
            <input
              type="date"
              value={plannedExportDate}
              onChange={(e) => setPlannedExportDate(e.target.value)}
              className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 flex items-center justify-between text-xs font-bold text-slate-700">
              <span>Tỷ giá dự toán USD/VND (GĐ 1)</span>
              <button
                type="button"
                onClick={() => fetchFx(true)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#217d3d] hover:underline"
              >
                <RefreshCw className="h-3 w-3" />
                {fxSource ? `Nguồn: ${fxSource}` : "Lấy tỷ giá"}
              </button>
            </label>
            <input
              type="number"
              required
              min={15000}
              max={50000}
              value={estimatedFxRate}
              onChange={(e) => setEstimatedFxRate(Number(e.target.value || 26110))}
              className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm font-bold text-[#0d1b2a]"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-[#e9e2d5] pt-4">
          <Link
            href="/admin/shipments"
            className="rounded-full border border-[#d6cfc2] px-5 py-2 text-sm font-semibold text-slate-700"
          >
            Huỷ
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-full bg-[#217d3d] px-6 py-2 text-sm font-bold text-white hover:bg-[#1a6531] disabled:opacity-60"
          >
            {submitting ? "Đang khởi tạo..." : "Khởi tạo CONT"}
          </button>
        </div>
      </form>
    </div>
  );
}
