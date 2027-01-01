"use client";

import React, { useEffect, useState } from "react";
import {
  Anchor,
  Calendar,
  CheckCircle2,
  Copy,
  ExternalLink,
  MapPin,
  Search,
  Ship,
} from "lucide-react";
import { VIETNAM_SHIPPING_LINES } from "@/lib/shipping-lines-data";
import { apiFetch } from "@/lib/api-client";
import { formatIsoToVN } from "@/components/ui/DateInputVN";
import { usePublicLang } from "@/components/PublicLangProvider";

const COMMON_VN_POLS = ["Cát Lái (HCM)", "Hải Phòng", "Cái Mép", "Đà Nẵng"];
const COMMON_PODS = [
  "Dammam",
  "Jeddah",
  "Jebel Ali",
  "Kattupalli",
  "Busan",
  "Tokyo",
];

interface TrackingData {
  trackingRef: string;
  shippingLineName: string | null;
  scacCode: string | null;
  carrierTrackingUrl: string | null;
  bookingNumber: string | null;
  billOfLading: string | null;
  polPort: string | null;
  podPort: string | null;
  etd: string | null;
  eta: string | null;
  stage: string;
  containerSummary: string;
  containers: { containerNumber: string | null; sealNumber: string | null }[];
  timeline: {
    eventTime: string;
    location: string;
    statusCode: string;
    description: string;
  }[];
}

interface ScheduleRow {
  id: string;
  shippingLineName: string;
  scacCode: string | null;
  polPort: string;
  podPort: string;
  vesselName: string;
  voyageNo: string | null;
  etd: string;
  eta: string;
  transitDays: number;
  isDirect: boolean;
  transshipPort: string | null;
  cutoffDate: string | null;
}

interface ShippingLineOption {
  id: string;
  name: string;
  scacCode: string | null;
}

const STAGE_LABEL: Record<string, string> = {
  PLANNING: "Đang chuẩn bị hàng",
  LOADING: "Đang đóng hàng vào Container",
  EXPORTED: "Đã xuất khỏi kho / hạ bãi cảng",
  IN_TRANSIT: "Đang vận chuyển trên biển",
  DELIVERED: "Đã đến cảng đích / Giao hàng",
};

export function TrackingPortal() {
  const { t } = usePublicLang();
  const [activeTab, setActiveTab] = useState<"track" | "schedule">("track");

  // Tab 1: Shipment tracking state
  const [query, setQuery] = useState("");
  const [lastSearchedQuery, setLastSearchedQuery] = useState("");
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);
  const [trackLoading, setTrackLoading] = useState(false);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [tracking, setTracking] = useState<TrackingData | null>(null);

  // Tab 2: Vessel Schedule Finder state
  const [pol, setPol] = useState("");
  const [pod, setPod] = useState("");
  const [lineId, setLineId] = useState("");
  const [schedLoading, setSchedLoading] = useState(false);
  const [schedules, setSchedules] = useState<ScheduleRow[]>([]);
  const [shippingLines, setShippingLines] = useState<ShippingLineOption[]>([]);

  const handleTrackSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = query.trim();
    if (!cleaned) return;
    setLastSearchedQuery(cleaned);
    setTrackLoading(true);
    setTrackError(null);
    setTracking(null);
    try {
      const res = await apiFetch<{ tracking: TrackingData }>(
        `/api/tracking?q=${encodeURIComponent(cleaned)}`,
      );
      if (!res.ok || !res.data) {
        setTrackError(res.error || "Không tìm thấy thông tin vận đơn.");
      } else {
        setTracking(res.data.tracking);
      }
    } finally {
      setTrackLoading(false);
    }
  };

  const copyRefToClipboard = (ref: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard && ref) {
      navigator.clipboard.writeText(ref).catch(() => {});
      setCopiedMsg(`Đã chép mã "${ref}" vào bộ nhớ tạm`);
      setTimeout(() => setCopiedMsg(null), 2500);
    }
  };

  const fetchSchedules = async (pPol = pol, pPod = pod, pLine = lineId) => {
    setSchedLoading(true);
    try {
      const qs = new URLSearchParams();
      if (pPol.trim()) qs.set("pol", pPol.trim());
      if (pPod.trim()) qs.set("pod", pPod.trim());
      if (pLine) qs.set("lineId", pLine);
      const res = await apiFetch<{
        schedules?: ScheduleRow[];
        shippingLines?: ShippingLineOption[];
      }>(`/api/schedules?${qs.toString()}`);
      if (res.ok && res.data) {
        setSchedules(res.data.schedules || []);
        if (res.data.shippingLines) setShippingLines(res.data.shippingLines);
      }
    } finally {
      setSchedLoading(false);
    }
  };

  useEffect(() => {
    fetchSchedules("", "", "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-14">
      <div className="text-center">
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[#0d1b2a]">
          Tra cứu Vận đơn &amp; Lịch tàu chạy
        </h1>
      </div>

      {/* 2 Main Tabs */}
      <div className="flex justify-center gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("track")}
          className={`inline-flex items-center gap-2 rounded-full px-5 py-2 text-sm font-bold transition ${
            activeTab === "track"
              ? "bg-[#217d3d] text-white shadow-xs"
              : "border border-[#d6cfc2] bg-white text-[#0d1b2a] hover:bg-stone-50"
          }`}
        >
          <Search className="h-4 w-4" />
          Tra cứu Booking / B/L / Cont
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("schedule")}
          className={`inline-flex items-center gap-2 rounded-full px-5 py-2 text-sm font-bold transition ${
            activeTab === "schedule"
              ? "bg-[#217d3d] text-white shadow-xs"
              : "border border-[#d6cfc2] bg-white text-[#0d1b2a] hover:bg-stone-50"
          }`}
        >
          <Calendar className="h-4 w-4" />
          Lịch tàu chạy (POL → POD)
        </button>
      </div>

      {/* TAB 1: SHIPMENT TRACKING */}
      {activeTab === "track" && (
        <div className="space-y-5">
          <form
            onSubmit={handleTrackSearch}
            className="mx-auto flex max-w-2xl flex-col gap-2 rounded-xl border border-[#e9e2d5] bg-white p-3 sm:flex-row"
          >
            <input
              type="text"
              autoCapitalize="characters"
              autoCorrect="off"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Nhập Số Booking (vd: 283064008), Số B/L hoặc Số Container..."
              className="min-h-[44px] flex-1 rounded-lg border border-[#d6cfc2] px-4 py-2.5 text-sm font-medium focus:border-[#217d3d] focus:outline-none"
            />
            <button
              type="submit"
              disabled={trackLoading}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-[#f26b1d] px-6 py-2.5 text-sm font-extrabold text-white transition hover:bg-[#d95b14] disabled:opacity-60"
            >
              <Search className="h-4 w-4" />
              {trackLoading ? "Đang tìm..." : "Tra cứu"}
            </button>
          </form>

          {trackError && (
            <div className="mx-auto max-w-3xl space-y-4 rounded-xl border border-amber-200 bg-amber-50/60 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="break-words text-sm font-bold text-amber-950">
                  Mã{" "}
                  <span className="break-all font-mono text-[#0d1b2a]">
                    {lastSearchedQuery}
                  </span>{" "}
                  chưa có trong hồ sơ nội bộ VietArgo.
                </div>
                {lastSearchedQuery && (
                  <button
                    type="button"
                    onClick={() => copyRefToClipboard(lastSearchedQuery)}
                    className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-white px-3 py-1 text-xs font-bold text-amber-900 hover:bg-amber-100"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Chép mã
                  </button>
                )}
              </div>
              {copiedMsg && (
                <div className="text-xs font-semibold text-[#217d3d]">
                  {copiedMsg}
                </div>
              )}
              <p className="text-xs text-slate-600">
                Chọn hãng tàu bên dưới để mở thẳng trang tra cứu vận đơn (hệ
                thống tự điền mã hoặc chép sẵn mã để bạn dán):
              </p>
              <div className="flex flex-wrap gap-2">
                <a
                  href={`https://www.track-trace.com/container`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => copyRefToClipboard(lastSearchedQuery)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#217d3d] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#1a6531]"
                >
                  Tra nhanh đa hãng (Track-Trace)
                  <ExternalLink className="h-3 w-3" />
                </a>
                {VIETNAM_SHIPPING_LINES.map((line) => {
                  const href = line.trackingUrl.includes("{ref}")
                    ? line.trackingUrl.replace(
                        "{ref}",
                        encodeURIComponent(lastSearchedQuery),
                      )
                    : line.trackingUrl;
                  return (
                    <a
                      key={line.scacCode}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => copyRefToClipboard(lastSearchedQuery)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#d6cfc2] bg-white px-3 py-1.5 text-xs font-semibold text-[#0d1b2a] transition hover:border-[#217d3d] hover:text-[#217d3d]"
                    >
                      {line.name.split(" (")[0]}
                      <ExternalLink className="h-3 w-3 opacity-60" />
                    </a>
                  );
                })}
              </div>
            </div>
          )}

          {tracking && (
            <div className="space-y-5 rounded-xl border border-[#e9e2d5] bg-white p-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e9e2d5] pb-4">
                <div>
                  <span className="rounded-full bg-[#eef7f1] px-3 py-1 text-xs font-bold text-[#217d3d]">
                    {STAGE_LABEL[tracking.stage] || tracking.stage}
                  </span>
                  <h2 className="mt-2 text-xl font-extrabold text-[#0d1b2a]">
                    {tracking.polPort || "HCM"} → {tracking.podPort || "—"}
                  </h2>
                  <div className="mt-1 text-xs text-slate-600">
                    Hãng tàu:{" "}
                    <strong>{tracking.shippingLineName || "—"}</strong> ·
                    Container: <strong>{tracking.containerSummary}</strong>
                  </div>
                </div>

                {tracking.carrierTrackingUrl && (
                  <a
                    href={tracking.carrierTrackingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#217d3d] px-4 py-1.5 text-xs font-bold text-[#217d3d] hover:bg-[#217d3d] hover:text-white"
                  >
                    Xem trực tiếp hãng tàu
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg bg-[#fffbf6] p-3">
                  <div className="text-[11px] text-slate-500">Số Booking</div>
                  <div className="font-mono text-sm font-bold text-[#0d1b2a]">
                    {tracking.bookingNumber || "—"}
                  </div>
                </div>
                <div className="rounded-lg bg-[#fffbf6] p-3">
                  <div className="text-[11px] text-slate-500">
                    Số Bill of Lading
                  </div>
                  <div className="font-mono text-sm font-bold text-[#0d1b2a]">
                    {tracking.billOfLading || "—"}
                  </div>
                </div>
                <div className="rounded-lg bg-[#fffbf6] p-3">
                  <div className="text-[11px] text-slate-500">
                    ETD (Khởi hành)
                  </div>
                  <div className="text-sm font-bold text-[#217d3d]">
                    {tracking.etd ? formatIsoToVN(tracking.etd) : "—"}
                  </div>
                </div>
                <div className="rounded-lg bg-[#fffbf6] p-3">
                  <div className="text-[11px] text-slate-500">
                    ETA (Dự kiến đến)
                  </div>
                  <div className="text-sm font-bold text-[#0d1b2a]">
                    {tracking.eta ? formatIsoToVN(tracking.eta) : "—"}
                  </div>
                </div>
              </div>

              {tracking.containers.length > 0 && (
                <div>
                  <div className="mb-1.5 text-xs font-bold text-slate-600">
                    Danh sách Container &amp; Seal
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {tracking.containers.map((c, idx) => (
                      <span
                        key={idx}
                        className="rounded-md border border-[#e9e2d5] bg-stone-50 px-3 py-1 font-mono text-xs font-semibold text-[#0d1b2a]"
                      >
                        {c.containerNumber || `Cont #${idx + 1}`}
                        {c.sealNumber ? ` · Seal: ${c.sealNumber}` : ""}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Vertical Milestone Stepper */}
              <div>
                <h3 className="mb-3 text-sm font-bold text-[#0d1b2a]">
                  Hành trình vận chuyển
                </h3>
                {tracking.timeline.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Chưa có mốc hành trình chi tiết. Bạn có thể bấm nút xem trực
                    tiếp trên trang hãng tàu ở góc trên.
                  </p>
                ) : (
                  <ol className="space-y-3 border-l-2 border-[#217d3d] pl-4">
                    {tracking.timeline.map((ev, i) => (
                      <li key={i} className="relative">
                        <CheckCircle2 className="absolute -left-[25px] top-0.5 h-4 w-4 rounded-full bg-white text-[#217d3d]" />
                        <div className="text-xs font-bold text-[#0d1b2a]">
                          {ev.description} —{" "}
                          <span className="text-[#217d3d]">{ev.location}</span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {new Date(ev.eventTime).toLocaleString("vi-VN")} (
                          {ev.statusCode})
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: POINT-TO-POINT VESSEL SCHEDULE FINDER */}
      {activeTab === "schedule" && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              fetchSchedules();
            }}
            className="space-y-3 rounded-xl border border-[#e9e2d5] bg-white p-4"
          >
            <div className="grid gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 flex items-center gap-1 text-xs font-bold text-slate-600">
                  <Anchor className="h-3.5 w-3.5 text-[#217d3d]" /> Cảng đi
                  (POL)
                </label>
                <input
                  type="text"
                  value={pol}
                  onChange={(e) => setPol(e.target.value)}
                  placeholder="VD: Cát Lái / Hải Phòng"
                  className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
                />
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {COMMON_VN_POLS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => {
                        setPol(p);
                        fetchSchedules(p, pod, lineId);
                      }}
                      className="rounded-full bg-[#eef7f1] px-2 py-0.5 text-[11px] font-semibold text-[#1f5c3a] hover:bg-[#217d3d] hover:text-white"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1 text-xs font-bold text-slate-600">
                  <MapPin className="h-3.5 w-3.5 text-[#f26b1d]" /> Cảng đến
                  (POD)
                </label>
                <input
                  type="text"
                  value={pod}
                  onChange={(e) => setPod(e.target.value)}
                  placeholder="VD: Dammam / Jeddah / Jebel Ali"
                  className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
                />
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {COMMON_PODS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => {
                        setPod(p);
                        fetchSchedules(pol, p, lineId);
                      }}
                      className="rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-semibold text-[#b84d0f] hover:bg-[#f26b1d] hover:text-white"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1 text-xs font-bold text-slate-600">
                  <Ship className="h-3.5 w-3.5 text-slate-600" /> Hãng tàu (19
                  hãng VN)
                </label>
                <select
                  value={lineId}
                  onChange={(e) => setLineId(e.target.value)}
                  className="w-full rounded-lg border border-[#d6cfc2] bg-white px-2.5 py-2 text-sm"
                >
                  <option value="">Tất cả hãng tàu</option>
                  {shippingLines.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-start sm:pt-5">
                <button
                  type="submit"
                  disabled={schedLoading}
                  className="w-full rounded-full bg-[#217d3d] px-4 py-2 text-sm font-bold text-white hover:bg-[#1a6531]"
                >
                  {schedLoading ? "Đang tìm..." : "Tìm lịch tàu"}
                </button>
              </div>
            </div>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#cbe3d4] bg-[#eef7f1] p-4">
            <div>
              <div className="text-sm font-extrabold text-[#217d3d]">
                {t.phaataTitle}
              </div>
              <p className="mt-0.5 text-xs text-slate-700">{t.phaataDesc}</p>
            </div>
            <a
              href="https://phaata.com/en/schedules"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#217d3d] px-4 py-2 text-xs font-bold text-white hover:bg-[#196330]"
            >
              {t.phaataBtn}
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#e9e2d5] bg-white">
            {schedules.length === 0 ? (
              <div className="space-y-3 p-6 text-center">
                <p className="text-sm text-slate-600">
                  Chưa có lịch tàu nội bộ khớp tuyến này. Bạn có thể mở nhanh
                  cổng tra lịch của 19 hãng tàu:
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {VIETNAM_SHIPPING_LINES.map((line) => (
                    <a
                      key={line.scacCode}
                      href={line.trackingUrl.replace("{ref}", "")}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-full border border-[#d6cfc2] bg-[#fffbf6] px-3 py-1 text-xs font-semibold text-[#0d1b2a] hover:border-[#217d3d] hover:text-[#217d3d]"
                    >
                      {line.name.split(" (")[0]}
                      <ExternalLink className="h-3 w-3 opacity-60" />
                    </a>
                  ))}
                </div>
              </div>
            ) : (
              <table className="w-full min-w-[740px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#e9e2d5] bg-[#fffbf6] text-xs font-bold text-slate-600">
                    <th className="px-4 py-3">Hãng tàu</th>
                    <th className="px-3 py-3">Tuyến (POL → POD)</th>
                    <th className="px-3 py-3">Tàu / Chuyến</th>
                    <th className="px-3 py-3">ETD</th>
                    <th className="px-3 py-3">ETA</th>
                    <th className="px-3 py-3 text-center">Transit</th>
                    <th className="px-4 py-3">Chạy thẳng / Chuyển tải</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {schedules.map((s) => (
                    <tr key={s.id} className="hover:bg-stone-50">
                      <td className="px-4 py-3 font-bold text-[#0d1b2a]">
                        {s.shippingLineName}
                      </td>
                      <td className="px-3 py-3 text-xs font-semibold">
                        {s.polPort} → {s.podPort}
                      </td>
                      <td className="px-3 py-3 text-xs text-slate-700">
                        {s.vesselName} {s.voyageNo ? `/ ${s.voyageNo}` : ""}
                      </td>
                      <td className="px-3 py-3 font-mono text-xs font-bold text-[#217d3d]">
                        {formatIsoToVN(s.etd)}
                      </td>
                      <td className="px-3 py-3 font-mono text-xs">
                        {formatIsoToVN(s.eta)}
                      </td>
                      <td className="px-3 py-3 text-center font-bold">
                        {s.transitDays} ngày
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {s.isDirect ? (
                          <span className="rounded-full bg-[#eef7f1] px-2.5 py-0.5 font-bold text-[#217d3d]">
                            Direct
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-bold text-amber-900">
                            Via {s.transshipPort || "Transship"}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
