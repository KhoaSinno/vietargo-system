"use client";

import React from "react";
import { Save } from "lucide-react";
import { DateInputVN } from "@/components/ui/DateInputVN";
import { SHIPMENT_STAGE_STYLES, type CatalogLists } from "./types";

export interface ShipmentTab1OverviewProps {
  stageMissingHints: string[];
  buyerName: string;
  setBuyerName: React.Dispatch<React.SetStateAction<string>>;
  stage: string;
  setStage: React.Dispatch<React.SetStateAction<string>>;
  containerCount: number;
  setContainerCount: React.Dispatch<React.SetStateAction<number>>;
  containerType: string;
  setContainerType: React.Dispatch<React.SetStateAction<string>>;
  shippingLineId: string;
  setShippingLineId: React.Dispatch<React.SetStateAction<string>>;
  loadingLocationId: string;
  setLoadingLocationId: React.Dispatch<React.SetStateAction<string>>;
  bookingNumber: string;
  setBookingNumber: React.Dispatch<React.SetStateAction<string>>;
  billOfLading: string;
  setBillOfLading: React.Dispatch<React.SetStateAction<string>>;
  polPort: string;
  setPolPort: React.Dispatch<React.SetStateAction<string>>;
  podPort: string;
  setPodPort: React.Dispatch<React.SetStateAction<string>>;
  etd: string;
  setEtd: React.Dispatch<React.SetStateAction<string>>;
  eta: string;
  setEta: React.Dispatch<React.SetStateAction<string>>;
  forwarderAgent: string;
  setForwarderAgent: React.Dispatch<React.SetStateAction<string>>;
  catalog: CatalogLists;
  saving: boolean;
  handleSaveHeader: () => Promise<void>;
}

export function ShipmentTab1Overview({
  stageMissingHints,
  buyerName,
  setBuyerName,
  stage,
  setStage,
  containerCount,
  setContainerCount,
  containerType,
  setContainerType,
  shippingLineId,
  setShippingLineId,
  loadingLocationId,
  setLoadingLocationId,
  bookingNumber,
  setBookingNumber,
  billOfLading,
  setBillOfLading,
  polPort,
  setPolPort,
  podPort,
  setPodPort,
  etd,
  setEtd,
  eta,
  setEta,
  forwarderAgent,
  setForwarderAgent,
  catalog,
  saving,
  handleSaveHeader,
}: ShipmentTab1OverviewProps) {
  return (
        <div className="space-y-4 rounded-xl border border-[#e9e2d5] bg-white p-5">
          {stageMissingHints.length > 0 && (
            <div className="rounded-lg border border-amber-300 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-950">
              <div className="font-bold">
                Lưu ý khi chuyển sang trạng thái này:
              </div>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {stageMissingHints.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Trạng thái lô
              </label>
              <select
                value={stage}
                onChange={(e) => setStage(e.target.value)}
                className={`w-full rounded-lg border px-3 py-2 text-sm font-bold ${
                  SHIPMENT_STAGE_STYLES[stage]?.selectCls ||
                  "border-[#d6cfc2] bg-white text-[#0d1b2a]"
                }`}
              >
                <option value="PLANNING" className="bg-white text-slate-900">
                  GĐ 1 · Dự toán
                </option>
                <option value="LOADING" className="bg-white text-slate-900">
                  Đang đóng hàng
                </option>
                <option value="EXPORTED" className="bg-white text-slate-900">
                  GĐ 2 · Đã xuất
                </option>
                <option value="IN_TRANSIT" className="bg-white text-slate-900">
                  Đang vận chuyển
                </option>
                <option value="DELIVERED" className="bg-white text-slate-900">
                  Đã giao hàng
                </option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Khách hàng
              </label>
              <input
                type="text"
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
                className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Loại Cont
                </label>
                <select
                  value={containerType}
                  onChange={(e) => setContainerType(e.target.value)}
                  className="w-full rounded-lg border border-[#d6cfc2] bg-white px-2 py-2 text-sm"
                >
                  <option value="20DC">20&apos; DC</option>
                  <option value="40DC">40&apos; DC</option>
                  <option value="40HC">40&apos; HC</option>
                  <option value="45HC">45&apos; HC</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Số Cont
                </label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={containerCount}
                  onChange={(e) =>
                    setContainerCount(Math.max(1, Number(e.target.value || 1)))
                  }
                  className="w-full rounded-lg border border-[#d6cfc2] px-2 py-2 text-sm font-bold"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Số Booking
              </label>
              <input
                type="text"
                value={bookingNumber}
                onChange={(e) => setBookingNumber(e.target.value)}
                placeholder="VD: 283064008"
                className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Số Bill of Lading (B/L)
              </label>
              <input
                type="text"
                value={billOfLading}
                onChange={(e) => setBillOfLading(e.target.value)}
                className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Hãng tàu
              </label>
              <select
                value={shippingLineId}
                onChange={(e) => setShippingLineId(e.target.value)}
                className="w-full rounded-lg border border-[#d6cfc2] bg-white px-3 py-2 text-sm"
              >
                <option value="">-- Chọn hãng tàu --</option>
                {catalog.shippingLines.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Đại lý (Agent)
              </label>
              <input
                type="text"
                value={forwarderAgent}
                onChange={(e) => setForwarderAgent(e.target.value)}
                className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Cảng đi (POL)
              </label>
              <input
                type="text"
                value={polPort}
                onChange={(e) => setPolPort(e.target.value)}
                className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Cảng đến (POD)
              </label>
              <input
                type="text"
                value={podPort}
                onChange={(e) => setPodPort(e.target.value)}
                className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Địa điểm đóng hàng
              </label>
              <select
                value={loadingLocationId}
                onChange={(e) => setLoadingLocationId(e.target.value)}
                className="w-full rounded-lg border border-[#d6cfc2] bg-white px-3 py-2 text-sm"
              >
                <option value="">-- Chọn kho --</option>
                {catalog.locations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                ETD (Ngày tàu chạy)
              </label>
              <DateInputVN value={etd} onChange={setEtd} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                ETA (Ngày dự kiến đến)
              </label>
              <DateInputVN value={eta} onChange={setEta} />
            </div>
          </div>

          <button
            type="button"
            onClick={handleSaveHeader}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#217d3d] px-5 py-2 text-xs font-bold text-white hover:bg-[#1a6531]"
          >
            <Save className="h-4 w-4" />
            {saving ? "Đang lưu..." : "Lưu thông tin chung"}
          </button>
        </div>
  );
}
