"use client";

import React, { useMemo, useState } from "react";
import { Plus, Save, Trash2, Truck } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import {
  pickSkuColor,
  type ActualLoadingRowInput,
  type ActualRowSkuEntry,
  type RowPlacementMode,
} from "@/engine/actual-row-builder";
import { ActualRowLoading3D } from "./ActualRowLoading3D";

export interface ContainerLoadingRowDto {
  id?: string;
  rowIndex: number;
  positionNote: string | null;
  skuBreakdownJson: ActualRowSkuEntry[];
  savedAt?: string;
}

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
  skuOptions: { skuLabel: string; unitNetWeightKg: number }[];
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
  initialRows,
  canDeleteSavedRow,
  onSaved,
}: Tab4LoadingLogProps) {
  const [truckPlate, setTruckPlate] = useState(initialTruckPlate);
  const [driverName, setDriverName] = useState(initialDriverName);
  const [driverPhone, setDriverPhone] = useState(initialDriverPhone);
  const [supervisorName, setSupervisorName] = useState(initialSupervisorName);

  const [rows, setRows] = useState<ActualLoadingRowInput[]>(() =>
    initialRows.length > 0
      ? initialRows.map((r) => ({
          rowIndex: r.rowIndex,
          positionNote: r.positionNote || "",
          entries: Array.isArray(r.skuBreakdownJson) ? r.skuBreakdownJson : [],
        }))
      : []
  );

  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const skuColorMap = useMemo(() => {
    const m = new Map<string, string>();
    skuOptions.forEach((s, idx) => m.set(s.skuLabel, pickSkuColor(idx)));
    rows.forEach((r) =>
      r.entries.forEach((e) => {
        if (!m.has(e.skuLabel)) m.set(e.skuLabel, e.colorHex || pickSkuColor(m.size));
      })
    );
    return m;
  }, [skuOptions, rows]);

  const defaultSku = skuOptions[0] || { skuLabel: "Than bao 10kg", unitNetWeightKg: 10 };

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

  const addSkuToRow = (rowPos: number, placement: RowPlacementMode = "TOP_FILL") => {
    setRows((prev) =>
      prev.map((r, idx) => {
        if (idx !== rowPos) return r;
        const secondSku = skuOptions[1] || defaultSku;
        const color =
          skuColorMap.get(secondSku.skuLabel) || pickSkuColor(r.entries.length + 1);
        return {
          ...r,
          entries: [
            ...r.entries,
            {
              skuLabel: secondSku.skuLabel,
              colorHex: color,
              qty: 0,
              unitNetWeightKg: secondSku.unitNetWeightKg,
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
            supervisorName: supervisorName.trim() || null,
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
        `Đã lưu Nhật ký đóng hàng Container #${containerSeqNo} (${rows.length} hàng) và tự động đồng bộ tổng sản lượng thực đóng.`
      );
      await onSaved();
    } finally {
      setSaving(false);
    }
  };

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

      {/* Trip Header (Truck Plate, Driver, Staff Supervisor) */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="mb-0.5 block text-[11px] font-semibold text-slate-600">
            Biển số xe đầu kéo
          </label>
          <input
            value={truckPlate}
            onChange={(e) => setTruckPlate(e.target.value.toUpperCase())}
            placeholder="VD: 51C-888.99"
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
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
            value={driverPhone}
            onChange={(e) => setDriverPhone(e.target.value)}
            placeholder="09xx xxx xxx"
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
          />
        </div>
        <div>
          <label className="mb-0.5 block text-[11px] font-semibold text-slate-600">
            Nhân viên giám sát phụ trách
          </label>
          <input
            value={supervisorName}
            onChange={(e) => setSupervisorName(e.target.value)}
            placeholder="Tên nhân viên kho"
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          />
        </div>
      </div>

      {/* Live Interactive 3D Model built strictly from Staff's actual rows */}
      <ActualRowLoading3D
        containerType={containerType}
        charcoalNylonWrap={charcoalNylonWrap}
        rows={rows}
      />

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
            Danh sách từng Hàng (tính từ Đầu cont ra Cửa cont — mỗi hàng xếp Trái → Phải)
          </div>
          <button
            type="button"
            onClick={addRow}
            className="inline-flex items-center gap-1 rounded-lg border border-[#217d3d] bg-white px-3 py-1.5 text-xs font-bold text-[#217d3d] hover:bg-[#eef7f1]"
          >
            <Plus className="h-3.5 w-3.5" /> Thêm Hàng #{rows.length + 1}
          </button>
        </div>

        {rows.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-white py-6 text-center text-xs text-slate-500">
            Chưa ghi nhận hàng nào. Bấm <strong>&ldquo;Thêm Hàng #1&rdquo;</strong> để bắt đầu ghi sản lượng từ Đầu cont.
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
                    className="w-48 rounded border border-slate-200 px-2 py-1 text-xs"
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

              {/* SKU entries inside this row */}
              <div className="space-y-1.5">
                {row.entries.map((entry, eIdx) => (
                  <div
                    key={eIdx}
                    className="grid grid-cols-12 items-center gap-2 rounded-md border border-slate-100 bg-slate-50/70 p-2 text-xs"
                  >
                    <div className="col-span-12 flex items-center gap-1.5 sm:col-span-4">
                      <input
                        type="color"
                        value={entry.colorHex}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((r, i) =>
                              i === rowPos
                                ? {
                                    ...r,
                                    entries: r.entries.map((en, j) =>
                                      j === eIdx ? { ...en, colorHex: e.target.value } : en
                                    ),
                                  }
                                : r
                            )
                          )
                        }
                        className="h-6 w-6 shrink-0 cursor-pointer rounded border border-slate-300"
                        title="Màu hiển thị trên 3D & Báo cáo"
                      />
                      <input
                        list={`sku-list-${containerId}`}
                        value={entry.skuLabel}
                        onChange={(e) => {
                          const val = e.target.value;
                          const matched = skuOptions.find((o) => o.skuLabel === val);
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
                                            colorHex:
                                              skuColorMap.get(val) || en.colorHex,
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
                        placeholder="Loại hàng / Bao..."
                        className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                      />
                    </div>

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

                    <div className="col-span-3 sm:col-span-2">
                      <input
                        type="number"
                        min={0}
                        value={entry.qty}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((r, i) =>
                              i === rowPos
                                ? {
                                    ...r,
                                    entries: r.entries.map((en, j) =>
                                      j === eIdx ? { ...en, qty: Number(e.target.value) || 0 } : en
                                    ),
                                  }
                                : r
                            )
                          )
                        }
                        placeholder="SL"
                        className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-right font-mono text-xs font-bold"
                      />
                    </div>

                    <div className="col-span-3 flex items-center gap-1 sm:col-span-3">
                      <input
                        type="number"
                        step="any"
                        min={0}
                        value={entry.unitNetWeightKg}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((r, i) =>
                              i === rowPos
                                ? {
                                    ...r,
                                    entries: r.entries.map((en, j) =>
                                      j === eIdx
                                        ? { ...en, unitNetWeightKg: Number(e.target.value) || 0 }
                                        : en
                                    ),
                                  }
                                : r
                            )
                          )
                        }
                        placeholder="kg/bao"
                        className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-right font-mono text-xs"
                      />
                      <span className="shrink-0 text-[10px] text-slate-500">kg</span>
                      {row.entries.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setRows((prev) =>
                              prev.map((r, i) =>
                                i === rowPos
                                  ? { ...r, entries: r.entries.filter((_, j) => j !== eIdx) }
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
                ))}
              </div>
            </div>
          ))
        )}

        <datalist id={`sku-list-${containerId}`}>
          {skuOptions.map((o) => (
            <option key={o.skuLabel} value={o.skuLabel} />
          ))}
        </datalist>
      </div>
    </div>
  );
}
