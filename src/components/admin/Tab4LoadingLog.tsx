"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { CopyPlus, History, Plus, Save, ShieldCheck, Trash2, Truck } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { CleanNumberInput } from "@/components/ui/NumericInputs";
import { TouchSafe3DWrapper } from "@/components/ui/TouchSafe3DWrapper";
import {
  pickSkuColor,
  type ActualLoadingRowInput,
  type ActualRowSkuEntry,
  type RowPlacementMode,
} from "@/engine/actual-row-builder";

const ActualRowLoading3D = dynamic(
  () => import("./ActualRowLoading3D").then((m) => m.ActualRowLoading3D),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[320px] items-center justify-center rounded-xl border border-[#e9e2d5] bg-slate-50 text-xs text-slate-500">
        Đang tải mô hình 3D container...
      </div>
    ),
  },
);

export interface ContainerLoadingRowDto {
  id?: string;
  rowIndex: number;
  positionNote: string | null;
  skuBreakdownJson: ActualRowSkuEntry[];
  savedAt?: string;
}

export interface SkuPresetOption {
  skuLabel: string;
  unitNetWeightKg: number;
  group?: "CONT" | "BAO" | "THUNG" | "CATALOG";
}

const BUILTIN_BAO_THUNG: SkuPresetOption[] = [
  { skuLabel: "Bao 5kg", unitNetWeightKg: 5, group: "BAO" },
  { skuLabel: "Bao 10kg", unitNetWeightKg: 10, group: "BAO" },
  { skuLabel: "Bao 15kg", unitNetWeightKg: 15, group: "BAO" },
  { skuLabel: "Bao 20kg", unitNetWeightKg: 20, group: "BAO" },
  { skuLabel: "Bao 25kg", unitNetWeightKg: 25, group: "BAO" },
  { skuLabel: "Thùng 5kg", unitNetWeightKg: 5, group: "THUNG" },
  { skuLabel: "Thùng 10kg", unitNetWeightKg: 10, group: "THUNG" },
  { skuLabel: "Thùng 15kg", unitNetWeightKg: 15, group: "THUNG" },
  { skuLabel: "Thùng 20kg", unitNetWeightKg: 20, group: "THUNG" },
];

interface Tab4LoadingLogProps {
  shipmentId: string;
  containerId: string;
  containerSeqNo: number;
  containerType: string;
  charcoalNylonWrap: boolean;
  initialContainerNumber: string;
  initialSealNumber: string;
  initialLoadingDate: string;
  initialTruckPlate: string;
  initialDriverName: string;
  initialDriverPhone: string;
  initialSupervisorName: string;
  skuOptions: SkuPresetOption[];
  catalogVariants?: SkuPresetOption[];
  initialRows: ContainerLoadingRowDto[];
  canDeleteSavedRow: boolean;
  onSaved: () => Promise<void>;
}

const PLACEMENT_LABELS: Record<RowPlacementMode, string> = {
  BASE: "Xếp chính (Sàn → Trần)",
  TOP_FILL: "Chèn phía trên (Bao nhỏ)",
  LEFT: "Bên trái",
  RIGHT: "Bên phải",
};

const CUSTOM_SENTINEL = "__CUSTOM__";

export function Tab4LoadingLog({
  shipmentId,
  containerId,
  containerSeqNo,
  containerType,
  charcoalNylonWrap,
  initialContainerNumber,
  initialSealNumber,
  initialLoadingDate,
  initialTruckPlate,
  initialDriverName,
  initialDriverPhone,
  initialSupervisorName,
  skuOptions,
  catalogVariants = [],
  initialRows,
  canDeleteSavedRow,
  onSaved,
}: Tab4LoadingLogProps) {
  const [truckPlate, setTruckPlate] = useState(initialTruckPlate);
  const [driverName, setDriverName] = useState(initialDriverName);
  const [driverPhone, setDriverPhone] = useState(initialDriverPhone);
  const [activityLogs, setActivityLogs] = useState<
    { id: string; action: string; actorName: string; actorRole: string | null; createdAt: string; metadata?: Record<string, unknown> }[]
  >([]);
  const [showActivity, setShowActivity] = useState(false);

  const loadActivity = async () => {
    const res = await apiFetch<{
      logs: {
        id: string;
        action: string;
        actorName: string;
        actorRole: string | null;
        createdAt: string;
        metadata?: Record<string, unknown>;
      }[];
    }>(`/api/admin/shipments/${shipmentId}/activity`);
    if (res.ok && res.data?.logs) {
      setActivityLogs(res.data.logs);
    }
  };

  useEffect(() => {
    loadActivity();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shipmentId]);

  const [rows, setRows] = useState<ActualLoadingRowInput[]>(() =>
    initialRows.length > 0
      ? initialRows.map((r) => ({
          rowIndex: r.rowIndex,
          positionNote: r.positionNote || "",
          entries: Array.isArray(r.skuBreakdownJson) ? r.skuBreakdownJson : [],
        }))
      : []
  );

  // Track which entry is in custom free-text mode ("rowPos-eIdx")
  const [customEntryKeys, setCustomEntryKeys] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Deduplicated, standardized dropdown catalog (CONT SKUs -> Bao -> Thùng -> Catalog Variants)
  const mergedOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: SkuPresetOption[] = [];

    const pushUnique = (item: SkuPresetOption) => {
      const key = item.skuLabel.trim();
      if (!key || seen.has(key.toLowerCase())) return;
      seen.add(key.toLowerCase());
      list.push({ ...item, skuLabel: key });
    };

    for (const s of skuOptions) pushUnique({ ...s, group: "CONT" });
    for (const b of BUILTIN_BAO_THUNG) pushUnique(b);
    for (const cv of catalogVariants) pushUnique({ ...cv, group: "CATALOG" });

    return list;
  }, [skuOptions, catalogVariants]);

  const optionByLabel = useMemo(() => {
    const m = new Map<string, SkuPresetOption>();
    mergedOptions.forEach((o) => m.set(o.skuLabel, o));
    return m;
  }, [mergedOptions]);

  const skuColorMap = useMemo(() => {
    const m = new Map<string, string>();
    mergedOptions.forEach((s, idx) => m.set(s.skuLabel, pickSkuColor(idx)));
    rows.forEach((r) =>
      r.entries.forEach((e) => {
        if (!m.has(e.skuLabel)) m.set(e.skuLabel, e.colorHex || pickSkuColor(m.size));
      })
    );
    return m;
  }, [mergedOptions, rows]);

  const defaultSku = mergedOptions[0] || BUILTIN_BAO_THUNG[1]; // Defaults to CONT SKU or Bao 10kg

  const addRow = () => {
    const nextIdx = rows.length > 0 ? Math.max(...rows.map((r) => r.rowIndex)) + 1 : 1;
    setRows((prev) => [
      ...prev,
      {
        rowIndex: nextIdx,
        positionNote: nextIdx === 1 ? "Đầu cont" : "",
        entries: [
          {
            skuLabel: defaultSku.skuLabel,
            colorHex: skuColorMap.get(defaultSku.skuLabel) || pickSkuColor(0),
            qty: 0,
            unitNetWeightKg: defaultSku.unitNetWeightKg,
            placement: "BASE",
          },
        ],
      },
    ]);
  };

  /** 1-click duplicate previous row (ideal when Rows 1..18 share the same bag count & SKU) */
  const duplicateLastRow = () => {
    if (rows.length === 0) {
      addRow();
      return;
    }
    const last = rows[rows.length - 1];
    const nextIdx = Math.max(...rows.map((r) => r.rowIndex)) + 1;
    setRows((prev) => [
      ...prev,
      {
        rowIndex: nextIdx,
        positionNote: "",
        entries: last.entries.map((e) => ({ ...e })),
      },
    ]);
  };

  const addSkuToRow = (rowPos: number, placement: RowPlacementMode = "TOP_FILL") => {
    setRows((prev) =>
      prev.map((r, idx) => {
        if (idx !== rowPos) return r;
        // Prefer a smaller bag (e.g. Bao 5kg / Bao 10kg) for TOP_FILL
        const smallBag =
          mergedOptions.find((o) => o.skuLabel === "Bao 5kg") ||
          mergedOptions[1] ||
          defaultSku;
        const color =
          skuColorMap.get(smallBag.skuLabel) || pickSkuColor(r.entries.length + 1);
        return {
          ...r,
          entries: [
            ...r.entries,
            {
              skuLabel: smallBag.skuLabel,
              colorHex: color,
              qty: 0,
              unitNetWeightKg: smallBag.unitNetWeightKg,
              placement,
            },
          ],
        };
      })
    );
  };

  const handleSave = async () => {
    setSaving(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await apiFetch(
        `/api/admin/shipments/${shipmentId}/containers/${containerId}/loading-log`,
        {
          method: "PUT",
          body: JSON.stringify({
            containerNumber: initialContainerNumber || null,
            sealNumber: initialSealNumber || null,
            loadingDate: initialLoadingDate || null,
            truckPlate: truckPlate.trim() || null,
            driverName: driverName.trim() || null,
            driverPhone: driverPhone.trim() || null,
            rows: rows.map((r) => ({
              rowIndex: r.rowIndex,
              positionNote: r.positionNote || null,
              entries: r.entries.map((e) => ({
                skuLabel: e.skuLabel,
                colorHex: e.colorHex,
                qty: Number(e.qty) || 0,
                unitNetWeightKg: Number(e.unitNetWeightKg) || 0,
                placement: e.placement,
              })),
            })),
          }),
        }
      );
      if (!res.ok) {
        setErr(res.error || "Không thể lưu nhật ký đóng hàng.");
        return;
      }
      setMsg(
        `Đã lưu Nhật ký đóng hàng Container #${containerSeqNo} (${rows.length} hàng) và ghi nhận lịch sử thao tác theo tài khoản đăng nhập.`
      );
      await Promise.all([onSaved(), loadActivity()]);
    } finally {
      setSaving(false);
    }
  };

  const contGroup = mergedOptions.filter((o) => o.group === "CONT");
  const baoGroup = mergedOptions.filter((o) => o.group === "BAO");
  const thungGroup = mergedOptions.filter((o) => o.group === "THUNG");
  const catalogGroup = mergedOptions.filter((o) => o.group === "CATALOG");

  return (
    <div className="space-y-4 rounded-xl border border-[#cbe3d4] bg-[#f7fbf8] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Truck className="h-4 w-4 text-[#217d3d]" />
          <h4 className="text-sm font-extrabold text-[#0d1b2a]">
            Nhật ký Điện tử Đóng CONT #{containerSeqNo} (Hàng 1 → Hàng cuối · Dựng 3D Thực tế)
          </h4>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#217d3d] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#196330] disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" />
          {saving ? "Đang lưu..." : "Lưu Nhật ký & Đồng bộ SL"}
        </button>
      </div>

      {/* Trip Header (Truck Plate, Driver + Auto-attributed Staff Badge — NO manual staff input) */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="mb-0.5 block text-[11px] font-semibold text-slate-600">
            Biển số xe đầu kéo
          </label>
          <input
            type="text"
            autoCapitalize="characters"
            autoCorrect="off"
            value={truckPlate}
            onChange={(e) => setTruckPlate(e.target.value.toUpperCase())}
            placeholder="VD: 51C-888.99"
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs sm:py-1.5"
          />
        </div>
        <div>
          <label className="mb-0.5 block text-[11px] font-semibold text-slate-600">
            Tên tài xế
          </label>
          <input
            value={driverName}
            onChange={(e) => setDriverName(e.target.value)}
            placeholder="Nguyễn Văn Tài"
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          />
        </div>
        <div>
          <label className="mb-0.5 block text-[11px] font-semibold text-slate-600">
            SĐT tài xế
          </label>
          <input
            type="tel"
            inputMode="tel"
            value={driverPhone}
            onChange={(e) => setDriverPhone(e.target.value)}
            placeholder="09xx xxx xxx"
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs sm:py-1.5"
          />
        </div>
        <div className="flex flex-col justify-between rounded-lg border border-[#cbe3d4] bg-white px-2.5 py-1.5">
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-[#217d3d]">
            <ShieldCheck className="h-3 w-3" /> Giám sát (Tự ghi theo tài khoản)
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-bold text-[#0d1b2a]">
              {initialSupervisorName || "Tự ghi khi lưu"}
            </span>
            <button
              type="button"
              onClick={() => setShowActivity((v) => !v)}
              className="inline-flex shrink-0 items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-200"
            >
              <History className="h-3 w-3" /> Log ({activityLogs.length})
            </button>
          </div>
        </div>
      </div>

      {/* Collapsible Activity Audit Log */}
      {showActivity && (
        <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs">
          <div className="mb-2 font-bold text-[#0d1b2a]">
            Lịch sử thao tác đóng CONT (Tự động ghi nhận theo tài khoản đăng nhập)
          </div>
          {activityLogs.length === 0 ? (
            <div className="text-[11px] text-slate-500">Chưa có lịch sử thao tác nào.</div>
          ) : (
            <div className="max-h-44 space-y-1.5 overflow-y-auto">
              {activityLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-1 text-[11px]"
                >
                  <div>
                    <strong className="text-[#217d3d]">{log.actorName}</strong>{" "}
                    {log.actorRole && (
                      <span className="rounded bg-slate-100 px-1 py-0.5 text-[10px] font-semibold text-slate-600">
                        {log.actorRole}
                      </span>
                    )}{" "}
                    <span className="font-medium text-slate-700">· {log.action}</span>
                  </div>
                  <span className="font-mono text-[10px] text-slate-500">
                    {new Date(log.createdAt).toLocaleString("vi-VN")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Live Interactive 3D Model built strictly from Staff's actual rows (Touch-safe on mobile) */}
      <TouchSafe3DWrapper unlockLabel="Chạm để xoay 3D đóng hàng">
        <ActualRowLoading3D
          containerType={containerType}
          charcoalNylonWrap={charcoalNylonWrap}
          rows={rows}
        />
      </TouchSafe3DWrapper>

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

      {/* Row-by-Row Tally List (Hàng 1 -> Hàng cuối) */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-slate-700">
            Danh sách từng Hàng (chọn sẵn Bao / Thùng theo kg — không cần gõ tay tên hàng)
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {rows.length > 0 && (
              <button
                type="button"
                onClick={duplicateLastRow}
                className="inline-flex items-center gap-1 rounded-lg border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-800 hover:bg-sky-100"
              >
                <CopyPlus className="h-3.5 w-3.5" /> Nhân bản Hàng #{rows[rows.length - 1].rowIndex}
              </button>
            )}
            <button
              type="button"
              onClick={addRow}
              className="inline-flex items-center gap-1 rounded-lg border border-[#217d3d] bg-white px-3 py-1.5 text-xs font-bold text-[#217d3d] hover:bg-[#eef7f1]"
            >
              <Plus className="h-3.5 w-3.5" /> Thêm Hàng #{rows.length + 1}
            </button>
          </div>
        </div>

        {rows.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-white py-6 text-center text-xs text-slate-500">
            Chưa ghi nhận hàng nào. Bấm <strong>&ldquo;Thêm Hàng #1&rdquo;</strong> để chọn Bao / Thùng và nhập số lượng từ Đầu cont.
          </div>
        ) : (
          rows.map((row, rowPos) => (
            <div
              key={row.rowIndex}
              className="space-y-2 rounded-lg border border-[#e9e2d5] bg-white p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-[#217d3d] px-2 py-0.5 text-xs font-extrabold text-white">
                    Hàng {row.rowIndex}
                  </span>
                  <input
                    value={row.positionNote || ""}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((r, i) =>
                          i === rowPos ? { ...r, positionNote: e.target.value } : r
                        )
                      )
                    }
                    placeholder="Ghi chú vị trí (Đầu cont / Giữa / Cửa cont)"
                    className="w-44 rounded border border-slate-200 px-2 py-1 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setRows((prev) =>
                        prev.map((r, i) =>
                          i === rowPos ? { ...r, positionNote: "Đầu cont" } : r
                        )
                      )
                    }
                    className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 hover:bg-stone-200"
                  >
                    Đầu cont
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setRows((prev) =>
                        prev.map((r, i) =>
                          i === rowPos ? { ...r, positionNote: "Cửa cont" } : r
                        )
                      )
                    }
                    className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 hover:bg-stone-200"
                  >
                    Cửa cont
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => addSkuToRow(rowPos, "TOP_FILL")}
                    className="rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    + Chèn bao nhỏ phía trên
                  </button>
                  {(canDeleteSavedRow || rowPos >= initialRows.length) && (
                    <button
                      type="button"
                      onClick={() => setRows((prev) => prev.filter((_, i) => i !== rowPos))}
                      className="rounded border border-red-200 p-1 text-red-600 hover:bg-red-50"
                      title="Xóa hàng này"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Standardized Bao/Thùng Entries inside this row */}
              <div className="space-y-1.5">
                {row.entries.map((entry, eIdx) => {
                  const key = `${rowPos}-${eIdx}`;
                  const isKnownOption = optionByLabel.has(entry.skuLabel);
                  const isCustom = Boolean(customEntryKeys[key]) || !isKnownOption;

                  return (
                    <div
                      key={eIdx}
                      className="grid grid-cols-12 items-center gap-2 rounded-md border border-slate-100 bg-slate-50/70 p-2 text-xs"
                    >
                      {/* Standardized Dropdown (zero spelling mistakes) + optional custom fallback */}
                      <div className="col-span-12 flex items-center gap-1.5 sm:col-span-4">
                        <span
                          className="h-5 w-3 shrink-0 rounded-xs border border-slate-300"
                          style={{ backgroundColor: entry.colorHex }}
                          title="Màu đồng bộ với 3D & Báo cáo"
                        />
                        {isCustom ? (
                          <div className="flex w-full items-center gap-1">
                            <input
                              value={entry.skuLabel}
                              onChange={(e) =>
                                setRows((prev) =>
                                  prev.map((r, i) =>
                                    i === rowPos
                                      ? {
                                          ...r,
                                          entries: r.entries.map((en, j) =>
                                            j === eIdx ? { ...en, skuLabel: e.target.value } : en
                                          ),
                                        }
                                      : r
                                  )
                                )
                              }
                              placeholder="Nhập tên loại hàng..."
                              className="w-full rounded border border-amber-400 bg-white px-2 py-1 text-xs font-semibold"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                setCustomEntryKeys((p) => ({ ...p, [key]: false }));
                                setRows((prev) =>
                                  prev.map((r, i) =>
                                    i === rowPos
                                      ? {
                                          ...r,
                                          entries: r.entries.map((en, j) =>
                                            j === eIdx
                                              ? {
                                                  ...en,
                                                  skuLabel: defaultSku.skuLabel,
                                                  unitNetWeightKg: defaultSku.unitNetWeightKg,
                                                  colorHex:
                                                    skuColorMap.get(defaultSku.skuLabel) ||
                                                    en.colorHex,
                                                }
                                              : en
                                          ),
                                        }
                                      : r
                                  )
                                );
                              }}
                              className="shrink-0 rounded border border-slate-300 bg-white px-1.5 py-1 text-[10px] font-semibold text-slate-600"
                            >
                              Chọn sẵn
                            </button>
                          </div>
                        ) : (
                          <select
                            value={entry.skuLabel}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === CUSTOM_SENTINEL) {
                                setCustomEntryKeys((p) => ({ ...p, [key]: true }));
                                return;
                              }
                              const matched = optionByLabel.get(val);
                              setRows((prev) =>
                                prev.map((r, i) =>
                                  i === rowPos
                                    ? {
                                        ...r,
                                        entries: r.entries.map((en, j) =>
                                          j === eIdx
                                            ? {
                                                ...en,
                                                skuLabel: val,
                                                colorHex: skuColorMap.get(val) || en.colorHex,
                                                ...(matched
                                                  ? { unitNetWeightKg: matched.unitNetWeightKg }
                                                  : {}),
                                              }
                                            : en
                                        ),
                                      }
                                    : r
                                )
                              );
                            }}
                            className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-bold text-[#0d1b2a]"
                          >
                            {contGroup.length > 0 && (
                              <optgroup label="Hàng trong CONT này">
                                {contGroup.map((o) => (
                                  <option key={o.skuLabel} value={o.skuLabel}>
                                    {o.skuLabel} ({o.unitNetWeightKg} kg)
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            <optgroup label="Bao chuẩn (theo kg)">
                              {baoGroup.map((o) => (
                                <option key={o.skuLabel} value={o.skuLabel}>
                                  {o.skuLabel}
                                </option>
                              ))}
                            </optgroup>
                            <optgroup label="Thùng chuẩn (theo kg)">
                              {thungGroup.map((o) => (
                                <option key={o.skuLabel} value={o.skuLabel}>
                                  {o.skuLabel}
                                </option>
                              ))}
                            </optgroup>
                            {catalogGroup.length > 0 && (
                              <optgroup label="Danh mục sản phẩm VietArgo">
                                {catalogGroup.map((o) => (
                                  <option key={o.skuLabel} value={o.skuLabel}>
                                    {o.skuLabel} ({o.unitNetWeightKg} kg)
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            <option value={CUSTOM_SENTINEL}>+ Nhập tên loại khác...</option>
                          </select>
                        )}
                      </div>

                      {/* Placement Mode */}
                      <select
                        value={entry.placement}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((r, i) =>
                              i === rowPos
                                ? {
                                    ...r,
                                    entries: r.entries.map((en, j) =>
                                      j === eIdx
                                        ? { ...en, placement: e.target.value as RowPlacementMode }
                                        : en
                                    ),
                                  }
                                : r
                            )
                          )
                        }
                        className="col-span-6 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold sm:col-span-3"
                      >
                        {(Object.keys(PLACEMENT_LABELS) as RowPlacementMode[]).map((mode) => (
                          <option key={mode} value={mode}>
                            {PLACEMENT_LABELS[mode]}
                          </option>
                        ))}
                      </select>

                      {/* Quantity + Quick +10 / +50 buttons */}
                      <div className="col-span-6 flex items-center gap-1 sm:col-span-3">
                        <CleanNumberInput
                          value={entry.qty}
                          onChange={(val) =>
                            setRows((prev) =>
                              prev.map((r, i) =>
                                i === rowPos
                                  ? {
                                      ...r,
                                      entries: r.entries.map((en, j) =>
                                        j === eIdx ? { ...en, qty: val } : en
                                      ),
                                    }
                                  : r
                              )
                            )
                          }
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-right font-mono text-xs font-bold"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setRows((prev) =>
                              prev.map((r, i) =>
                                i === rowPos
                                  ? {
                                      ...r,
                                      entries: r.entries.map((en, j) =>
                                        j === eIdx ? { ...en, qty: en.qty + 10 } : en
                                      ),
                                    }
                                  : r
                              )
                            )
                          }
                          className="min-h-[40px] min-w-[40px] shrink-0 rounded bg-stone-200 px-2 py-1 text-xs font-bold text-slate-700 hover:bg-stone-300 sm:min-h-0 sm:min-w-0 sm:px-1.5 sm:text-[10px]"
                        >
                          +10
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setRows((prev) =>
                              prev.map((r, i) =>
                                i === rowPos
                                  ? {
                                      ...r,
                                      entries: r.entries.map((en, j) =>
                                        j === eIdx ? { ...en, qty: en.qty + 50 } : en
                                      ),
                                    }
                                  : r
                              )
                            )
                          }
                          className="min-h-[40px] min-w-[40px] shrink-0 rounded bg-stone-200 px-2 py-1 text-xs font-bold text-slate-700 hover:bg-stone-300 sm:min-h-0 sm:min-w-0 sm:px-1.5 sm:text-[10px]"
                        >
                          +50
                        </button>
                      </div>

                      {/* Weight Summary (Auto-filled from Bao/Thùng kg) */}
                      <div className="col-span-12 flex items-center justify-end gap-1.5 sm:col-span-2">
                        <span className="font-mono text-[11px] font-semibold text-[#217d3d]">
                          {Math.round(entry.qty * entry.unitNetWeightKg).toLocaleString("vi-VN")} kg
                        </span>
                        {row.entries.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setRows((prev) =>
                                prev.map((r, i) =>
                                  i === rowPos
                                    ? {
                                        ...r,
                                        entries: r.entries.filter((_, j) => j !== eIdx),
                                      }
                                    : r
                                )
                              )
                            }
                            className="text-red-500 hover:text-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
