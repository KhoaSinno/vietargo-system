"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  Eye,
  Info,
  PackagePlus,
  Plus,
  Ruler,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  CONTAINER_ORDER,
  CONTAINER_SPECS,
  DEFAULT_SKUS,
  SKU_COLORS,
  VIETARGO_CHARCOAL_PRESETS,
  type CharcoalPreset,
} from "@/engine/constants";
import { solveContainerPlan } from "@/engine/container-solver";
import type {
  CargoMode,
  CargoType,
  ContainerPlanInput,
  ContainerPlanResult,
  ContainerTypeId,
  OrientationMode,
  SkuInput,
  SplitStrategy,
  Unit,
} from "@/engine/types";
import type { WorkerRequest, WorkerResponse } from "@/engine/worker";
import { Container3DViewer } from "@/components/viewer3d/Container3DViewer";
import { Container2DViews } from "@/components/diagrams2d/Container2DViews";

function fmt(n: number, digits = 1): string {
  return n.toLocaleString("vi-VN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function fmtInt(n: number): string {
  return Math.round(n).toLocaleString("vi-VN");
}

type ResultTab = "3d" | "warnings" | "2d" | "sales";

export function ContainerCalculator() {
  // Input State
  const [unit, setUnit] = useState<Unit>("mm");
  const [cargoMode, setCargoMode] = useState<CargoMode>("charcoal");
  const [nylonDeductLMm, setNylonDeductLMm] = useState<number>(0);
  const [nylonDeductWMm, setNylonDeductWMm] = useState<number>(0);
  const [nylonDeductHMm, setNylonDeductHMm] = useState<number>(200);
  const [items, setItems] = useState<SkuInput[]>(DEFAULT_SKUS);
  const [mode, setMode] = useState<"auto" | "manual">("auto");
  const [allowedTypes, setAllowedTypes] = useState<ContainerTypeId[]>([
    "20DC",
    "40HC",
  ]);
  const [manualCounts, setManualCounts] = useState<Record<ContainerTypeId, number>>({
    "20DC": 0,
    "40DC": 0,
    "40HC": 1,
    "45HC": 0,
  });

  // Advanced Settings
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);
  const [splitStrategy, setSplitStrategy] = useState<SplitStrategy>("fill");
  const [gapMm, setGapMm] = useState<number>(4);
  const [gapVMm, setGapVMm] = useState<number>(0);
  const [doorClearanceMm, setDoorClearanceMm] = useState<number>(0);
  const [globalMaxStack, setGlobalMaxStack] = useState<number>(0);
  const [safeFillPct, setSafeFillPct] = useState<number>(85);
  const [checkPayload, setCheckPayload] = useState<boolean>(true);
  const [avoidCornerCastings, setAvoidCornerCastings] = useState<boolean>(true);
  const [respectDoorFrame, setRespectDoorFrame] = useState<boolean>(true);

  // Result State
  const [result, setResult] = useState<ContainerPlanResult | null>(null);
  const [isCalculating, setIsCalculating] = useState<boolean>(false);
  const [activeContainerIdx, setActiveContainerIdx] = useState<number>(0);
  const [resultTab, setResultTab] = useState<ResultTab>("3d");

  // Web Worker setup
  const workerRef = useRef<Worker | null>(null);
  const reqIdRef = useRef<number>(0);

  useEffect(() => {
    try {
      const worker = new Worker(
        new URL("../engine/worker.ts", import.meta.url),
        { type: "module" }
      );
      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const { id, result: res, error } = event.data;
        if (id !== reqIdRef.current) return;
        setIsCalculating(false);
        if (!error && res) {
          setResult(res as ContainerPlanResult);
          setActiveContainerIdx(0);
        }
      };
      workerRef.current = worker;
      return () => {
        worker.terminate();
        workerRef.current = null;
      };
    } catch {
      workerRef.current = null;
    }
  }, []);

  const buildInput = useCallback((): ContainerPlanInput => {
    return {
      unit,
      items,
      mode,
      allowedTypes,
      manualCounts,
      splitStrategy,
      cargoMode,
      nylonDeductLMm: cargoMode === "charcoal" ? nylonDeductLMm : 0,
      nylonDeductWMm: cargoMode === "charcoal" ? nylonDeductWMm : 0,
      nylonDeductHMm: cargoMode === "charcoal" ? nylonDeductHMm : 0,
      gapMm,
      gapVMm,
      doorClearanceMm,
      globalMaxStack,
      safeFillPct,
      checkPayload,
      avoidCornerCastings,
      respectDoorFrame,
    };
  }, [
    unit,
    items,
    mode,
    allowedTypes,
    manualCounts,
    splitStrategy,
    cargoMode,
    nylonDeductLMm,
    nylonDeductWMm,
    nylonDeductHMm,
    gapMm,
    gapVMm,
    doorClearanceMm,
    globalMaxStack,
    safeFillPct,
    checkPayload,
    avoidCornerCastings,
    respectDoorFrame,
  ]);

  const runCalculation = useCallback(
    (inputOverride?: ContainerPlanInput) => {
      const payload = inputOverride ?? buildInput();
      const nextId = ++reqIdRef.current;

      if (workerRef.current) {
        setIsCalculating(true);
        const msg: WorkerRequest = {
          id: nextId,
          type: "solve-container",
          payload,
        };
        workerRef.current.postMessage(msg);
      } else {
        const res = solveContainerPlan(payload);
        setResult(res);
        setActiveContainerIdx(0);
      }
    },
    [buildInput]
  );

  useEffect(() => {
    const initialInput: ContainerPlanInput = {
      unit: "mm",
      items: DEFAULT_SKUS,
      mode: "auto",
      allowedTypes: ["20DC", "40HC"],
      manualCounts: { "20DC": 0, "40DC": 0, "40HC": 1, "45HC": 0 },
      splitStrategy: "fill",
      cargoMode: "charcoal",
      nylonDeductLMm: 0,
      nylonDeductWMm: 0,
      nylonDeductHMm: 200,
      gapMm: 4,
      gapVMm: 0,
      doorClearanceMm: 0,
      globalMaxStack: 0,
      safeFillPct: 85,
      checkPayload: true,
      avoidCornerCastings: true,
      respectDoorFrame: true,
    };
    setResult(solveContainerPlan(initialInput));
  }, []);

  const liveTotals = useMemo(() => {
    let qty = 0;
    let kg = 0;
    let volM3 = 0;
    for (const i of items) {
      const q = Math.max(0, Math.floor(i.quantity || 0));
      qty += q;
      kg += q * (i.weightKg || 0);
      volM3 += (q * i.lengthMm * i.widthMm * i.heightMm) / 1e9;
    }
    return { qty, kg, volM3 };
  }, [items]);

  const unitFactor = unit === "cm" ? 10 : 1;
  const toDisplayDim = (mm: number) =>
    unit === "cm" ? Number((mm / 10).toFixed(2)) : Math.round(mm);
  const fromDisplayDim = (val: string) => {
    const n = parseFloat(val);
    return Number.isFinite(n) && n >= 0 ? Math.round(n * unitFactor) : 0;
  };

  const handleAddSku = () => {
    const idx = items.length + 1;
    setItems((prev) => [
      ...prev,
      {
        id: `sku-${Date.now()}`,
        name: `Loại ${idx}`,
        color: SKU_COLORS[(idx - 1) % SKU_COLORS.length],
        lengthMm: 500,
        widthMm: 400,
        heightMm: 300,
        quantity: 100,
        weightKg: 10,
        orientation: "upright",
        maxStack: 0,
        cargoType: "carton",
        compressionPct: 0,
        bulgeMm: 0,
      },
    ]);
  };

  const handleAddPreset = (preset: CharcoalPreset) => {
    setItems((prev) => [
      ...prev,
      {
        id: `sku-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: preset.name,
        color: SKU_COLORS[prev.length % SKU_COLORS.length],
        lengthMm: preset.lengthMm,
        widthMm: preset.widthMm,
        heightMm: preset.heightMm,
        quantity: preset.defaultQty,
        weightKg: preset.weightKg,
        orientation: "upright",
        maxStack: 0,
        cargoType: preset.cargoType,
        compressionPct: preset.compressionPct,
        bulgeMm: preset.bulgeMm,
      },
    ]);
  };

  const handleRemoveSku = (id: string) => {
    setItems((prev) => (prev.length > 1 ? prev.filter((i) => i.id !== id) : prev));
  };

  const updateSku = (id: string, patch: Partial<SkuInput>) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const handleAutoSplitFirstContainer = () => {
    setSplitStrategy("first-full-mix");
    setItems((prev) =>
      prev.map((item) => ({
        ...item,
        firstContainerQty: Math.max(1, Math.round(item.quantity / 2)),
      }))
    );
  };

  const toggleAllowedType = (typeId: ContainerTypeId) => {
    setAllowedTypes((prev) => {
      if (prev.includes(typeId)) {
        return prev.length > 1 ? prev.filter((t) => t !== typeId) : prev;
      }
      return [...prev, typeId];
    });
  };

  const containerSummaryText = useMemo(() => {
    if (!result || result.containers.length === 0) return "Chưa có container";
    const counts = new Map<string, number>();
    for (const c of result.containers) {
      counts.set(c.spec.shortName, (counts.get(c.spec.shortName) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, cnt]) => `${cnt} × ${name}`)
      .join(" + ");
  }, [result]);

  const activeContainer =
    result && result.containers[activeContainerIdx]
      ? result.containers[activeContainerIdx]
      : (result?.containers[0] ?? null);

  return (
    <div className="space-y-5 pb-14">
      {/* Compact Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight text-[#0d1b2a] sm:text-3xl">
          Xếp hàng vô container
        </h1>

        <div className="flex flex-wrap items-center gap-2">
          {/* Cargo Mode Segmented Toggle */}
          <div className="inline-flex rounded-full border border-[#d6cfc2] bg-white p-0.5">
            <button
              type="button"
              onClick={() => setCargoMode("charcoal")}
              className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                cargoMode === "charcoal"
                  ? "bg-[#217d3d] text-white"
                  : "text-slate-600 hover:text-[#0d1b2a]"
              }`}
            >
              Hàng than (-20 cm)
            </button>
            <button
              type="button"
              onClick={() => setCargoMode("standard")}
              className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                cargoMode === "standard"
                  ? "bg-[#0d1b2a] text-white"
                  : "text-slate-600 hover:text-[#0d1b2a]"
              }`}
            >
              Hàng thường
            </button>
          </div>

          {/* Unit Toggle */}
          <div className="inline-flex rounded-full border border-[#d6cfc2] bg-white p-0.5 text-xs">
            {(["mm", "cm"] as const).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => setUnit(u)}
                className={`rounded-full px-2.5 py-1 font-bold transition ${
                  unit === u ? "bg-[#0d1b2a] text-white" : "text-slate-600"
                }`}
              >
                {u}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* SECTION 1: FULL-WIDTH EXCEL-STYLE INPUT WORKBENCH */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          runCalculation();
        }}
        className="space-y-4 rounded-xl border border-[#e9e2d5] bg-white p-4 shadow-2xs sm:p-5"
      >
        {/* Presets Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-500">Thêm nhanh:</span>
            {VIETARGO_CHARCOAL_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => handleAddPreset(p)}
                className="rounded-full border border-[#cbe3d4] bg-[#eef7f1] px-2.5 py-1 text-xs font-semibold text-[#1f5c3a] transition hover:bg-[#217d3d] hover:text-white"
              >
                + {p.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleAddSku}
            className="inline-flex items-center gap-1 rounded-full border border-[#0d1b2a] bg-white px-3 py-1 text-xs font-bold text-[#0d1b2a] hover:bg-stone-50"
          >
            <Plus className="h-3.5 w-3.5" /> Thêm dòng
          </button>
        </div>

        {/* Clean Horizontal SKU Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#e9e2d5] bg-[#fffbf6] font-bold text-slate-600">
                <th className="px-2 py-2">Tên hàng</th>
                <th className="px-1.5 py-2">Loại</th>
                <th className="px-1.5 py-2">Dài ({unit})</th>
                <th className="px-1.5 py-2">Rộng ({unit})</th>
                <th className="px-1.5 py-2">Cao ({unit})</th>
                <th className="px-1.5 py-2">Số lượng</th>
                <th className="px-1.5 py-2">Kg / đơn vị</th>
                <th className="px-1.5 py-2">Cách đặt</th>
                <th className="px-1.5 py-2">Chồng tối đa</th>
                {splitStrategy === "first-full-mix" && (
                  <th className="px-1.5 py-2">Cont đầu</th>
                )}
                <th className="px-1.5 py-2 text-right"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {items.map((item) => (
                <React.Fragment key={item.id}>
                  <tr className="align-middle hover:bg-stone-50/50">
                    <td className="px-2 py-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-3.5 w-3.5 shrink-0 rounded-sm"
                          style={{ backgroundColor: item.color }}
                        />
                        <input
                          type="text"
                          value={item.name}
                          onChange={(e) => updateSku(item.id, { name: e.target.value })}
                          className="w-32 rounded border border-[#d6cfc2] bg-white px-2 py-1 text-sm font-semibold text-[#0d1b2a] focus:border-[#217d3d] focus:outline-none"
                        />
                      </div>
                    </td>
                    <td className="px-1.5 py-2">
                      <select
                        value={item.cargoType ?? "carton"}
                        onChange={(e) => {
                          const nextType = e.target.value as CargoType;
                          updateSku(item.id, {
                            cargoType: nextType,
                            compressionPct: nextType === "bag" ? item.compressionPct || 8 : 0,
                            bulgeMm: nextType === "bag" ? item.bulgeMm || 15 : 0,
                          });
                        }}
                        className="rounded border border-[#d6cfc2] bg-white px-2 py-1 text-xs font-bold"
                      >
                        <option value="carton">Thùng</option>
                        <option value="bag">Bao</option>
                      </select>
                    </td>
                    <td className="px-1.5 py-2">
                      <input
                        type="number"
                        min={1}
                        step="any"
                        value={toDisplayDim(item.lengthMm)}
                        onChange={(e) =>
                          updateSku(item.id, { lengthMm: fromDisplayDim(e.target.value) })
                        }
                        className="w-16 rounded border border-[#d6cfc2] bg-white px-2 py-1 text-sm"
                      />
                    </td>
                    <td className="px-1.5 py-2">
                      <input
                        type="number"
                        min={1}
                        step="any"
                        value={toDisplayDim(item.widthMm)}
                        onChange={(e) =>
                          updateSku(item.id, { widthMm: fromDisplayDim(e.target.value) })
                        }
                        className="w-16 rounded border border-[#d6cfc2] bg-white px-2 py-1 text-sm"
                      />
                    </td>
                    <td className="px-1.5 py-2">
                      <input
                        type="number"
                        min={1}
                        step="any"
                        value={toDisplayDim(item.heightMm)}
                        onChange={(e) =>
                          updateSku(item.id, { heightMm: fromDisplayDim(e.target.value) })
                        }
                        className="w-16 rounded border border-[#d6cfc2] bg-white px-2 py-1 text-sm"
                      />
                    </td>
                    <td className="px-1.5 py-2">
                      <input
                        type="number"
                        min={0}
                        value={item.quantity}
                        onChange={(e) =>
                          updateSku(item.id, {
                            quantity: Math.max(0, parseInt(e.target.value || "0", 10)),
                          })
                        }
                        className="w-20 rounded border border-[#d6cfc2] bg-white px-2 py-1 text-sm font-bold text-[#0d1b2a]"
                      />
                    </td>
                    <td className="px-1.5 py-2">
                      <input
                        type="number"
                        min={0}
                        step="0.1"
                        value={item.weightKg}
                        onChange={(e) =>
                          updateSku(item.id, {
                            weightKg: Math.max(0, parseFloat(e.target.value || "0")),
                          })
                        }
                        className="w-18 rounded border border-[#d6cfc2] bg-white px-2 py-1 text-sm"
                      />
                    </td>
                    <td className="px-1.5 py-2">
                      <select
                        value={item.orientation}
                        onChange={(e) =>
                          updateSku(item.id, {
                            orientation: e.target.value as OrientationMode,
                          })
                        }
                        className="rounded border border-[#d6cfc2] bg-white px-2 py-1 text-xs"
                      >
                        <option value="upright">Đứng thẳng</option>
                        <option value="rotatable">Lật được</option>
                        <option value="fixed">Cố định</option>
                      </select>
                    </td>
                    <td className="px-1.5 py-2">
                      <input
                        type="number"
                        min={0}
                        placeholder="—"
                        value={item.maxStack || ""}
                        onChange={(e) =>
                          updateSku(item.id, {
                            maxStack: Math.max(0, parseInt(e.target.value || "0", 10)),
                          })
                        }
                        className="w-14 rounded border border-[#d6cfc2] bg-white px-2 py-1 text-sm"
                      />
                    </td>
                    {splitStrategy === "first-full-mix" && (
                      <td className="px-1.5 py-2">
                        <input
                          type="number"
                          min={0}
                          placeholder="—"
                          value={item.firstContainerQty || ""}
                          onChange={(e) =>
                            updateSku(item.id, {
                              firstContainerQty: Math.max(
                                0,
                                parseInt(e.target.value || "0", 10)
                              ),
                            })
                          }
                          className="w-16 rounded border border-[#d6cfc2] bg-white px-2 py-1 text-xs"
                        />
                      </td>
                    )}
                    <td className="px-1.5 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => handleRemoveSku(item.id)}
                        disabled={items.length <= 1}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                        title="Xoá dòng"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                  {item.cargoType === "bag" && (
                    <tr className="bg-amber-50/40">
                      <td colSpan={splitStrategy === "first-full-mix" ? 11 : 10} className="px-3 py-1.5">
                        <div className="flex flex-wrap items-center gap-4 text-[11px] text-amber-950">
                          <span className="font-bold">Thông số bao (xếp phía ngoài):</span>
                          <label className="inline-flex items-center gap-1.5">
                            Nén chiều cao (%):
                            <input
                              type="number"
                              min={0}
                              max={30}
                              value={item.compressionPct ?? 0}
                              onChange={(e) =>
                                updateSku(item.id, {
                                  compressionPct: Math.min(
                                    30,
                                    Math.max(0, Number(e.target.value || 0))
                                  ),
                                })
                              }
                              className="w-14 rounded border border-amber-300 bg-white px-1.5 py-0.5 font-semibold"
                            />
                          </label>
                          <label className="inline-flex items-center gap-1.5">
                            Phình ngang (mm):
                            <input
                              type="number"
                              min={0}
                              max={80}
                              value={item.bulgeMm ?? 0}
                              onChange={(e) =>
                                updateSku(item.id, {
                                  bulgeMm: Math.min(
                                    80,
                                    Math.max(0, Number(e.target.value || 0))
                                  ),
                                })
                              }
                              className="w-14 rounded border border-amber-300 bg-white px-1.5 py-0.5 font-semibold"
                            />
                          </label>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>

        {/* Bottom Single-Row Control Bar: Container Selector + Advanced Toggle + Calculate */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e9e2d5] pt-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as "auto" | "manual")}
              className="rounded-lg border border-[#d6cfc2] bg-[#fffbf6] px-2.5 py-1.5 text-xs font-bold text-[#0d1b2a]"
            >
              <option value="auto">Tự chọn cont</option>
              <option value="manual">Nhập số cont</option>
            </select>

            {mode === "auto" ? (
              <div className="flex flex-wrap gap-1.5">
                {CONTAINER_ORDER.map((typeId) => {
                  const spec = CONTAINER_SPECS[typeId];
                  const checked = allowedTypes.includes(typeId);
                  return (
                    <button
                      key={typeId}
                      type="button"
                      onClick={() => toggleAllowedType(typeId)}
                      className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                        checked
                          ? "bg-[#0d1b2a] text-white"
                          : "border border-[#d6cfc2] bg-white text-slate-600 hover:bg-stone-50"
                      }`}
                    >
                      {spec.shortName}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                {CONTAINER_ORDER.map((typeId) => (
                  <label key={typeId} className="inline-flex items-center gap-1 text-xs font-semibold">
                    {CONTAINER_SPECS[typeId].shortName}:
                    <input
                      type="number"
                      min={0}
                      max={20}
                      value={manualCounts[typeId]}
                      onChange={(e) =>
                        setManualCounts((prev) => ({
                          ...prev,
                          [typeId]: Math.max(0, parseInt(e.target.value || "0", 10)),
                        }))
                      }
                      className="w-12 rounded border border-[#d6cfc2] px-1.5 py-1 text-center font-bold"
                    />
                  </label>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                showAdvanced
                  ? "border-[#217d3d] bg-[#eef7f1] text-[#217d3d]"
                  : "border-[#d6cfc2] bg-white text-slate-600 hover:bg-stone-50"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" /> Nâng cao
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="text-xs font-bold text-slate-700">
              {fmtInt(liveTotals.qty)} đơn vị · {fmtInt(liveTotals.kg)} kg ·{" "}
              {fmt(liveTotals.volM3, 1)} m³
            </div>
            <button
              type="submit"
              disabled={isCalculating}
              className="rounded-full bg-[#f26b1d] px-6 py-2 text-sm font-extrabold text-white shadow-xs transition hover:bg-[#d95b14] disabled:opacity-60"
            >
              {isCalculating ? "Đang tính..." : "Tính xếp hàng"}
            </button>
          </div>
        </div>

        {/* Collapsible Advanced Drawer */}
        {showAdvanced && (
          <div className="grid gap-3 rounded-lg border border-[#e9e2d5] bg-[#fffbf6] p-4 text-xs sm:grid-cols-3 lg:grid-cols-6">
            <div>
              <label className="mb-1 block font-semibold text-slate-600">Chia nhiều cont</label>
              <select
                value={splitStrategy}
                onChange={(e) => setSplitStrategy(e.target.value as SplitStrategy)}
                className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1.5"
              >
                <option value="fill">Nhồi đầy (ít cont)</option>
                <option value="first-full-mix">Cont đầu đủ mã</option>
                <option value="all-balanced">Cont nào cũng đủ bộ</option>
              </select>
              {splitStrategy === "first-full-mix" && (
                <button
                  type="button"
                  onClick={handleAutoSplitFirstContainer}
                  className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 hover:underline"
                >
                  <Sparkles className="h-3 w-3" /> Tự chia mỗi mã 1 ít
                </button>
              )}
            </div>
            <div>
              <label className="mb-1 block text-slate-600">Khe ngang (mm)</label>
              <input
                type="number"
                min={0}
                value={gapMm}
                onChange={(e) => setGapMm(Math.max(0, Number(e.target.value)))}
                className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1.5"
              />
            </div>
            <div>
              <label className="mb-1 block text-slate-600">Khe chồng (mm)</label>
              <input
                type="number"
                min={0}
                value={gapVMm}
                onChange={(e) => setGapVMm(Math.max(0, Number(e.target.value)))}
                className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1.5"
              />
            </div>
            <div>
              <label className="mb-1 block text-slate-600">Chừa cửa (mm)</label>
              <input
                type="number"
                min={0}
                value={doorClearanceMm}
                onChange={(e) => setDoorClearanceMm(Math.max(0, Number(e.target.value)))}
                className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1.5"
              />
            </div>
            <div>
              <label className="mb-1 block text-slate-600">Ngưỡng lấp (%)</label>
              <input
                type="number"
                min={50}
                max={100}
                value={safeFillPct}
                onChange={(e) =>
                  setSafeFillPct(Math.min(100, Math.max(50, Number(e.target.value))))
                }
                className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1.5"
              />
            </div>
            {cargoMode === "charcoal" && (
              <div>
                <label className="mb-1 block font-semibold text-[#1f5c3a]">
                  Trừ nilon trần (mm)
                </label>
                <input
                  type="number"
                  min={0}
                  value={nylonDeductHMm}
                  onChange={(e) => setNylonDeductHMm(Math.max(0, Number(e.target.value)))}
                  className="w-full rounded border border-[#217d3d] bg-white px-2 py-1.5 font-bold"
                />
              </div>
            )}
            <div className="flex flex-wrap items-center gap-4 border-t border-[#e9e2d5] pt-2 sm:col-span-3 lg:col-span-6">
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={checkPayload}
                  onChange={(e) => setCheckPayload(e.target.checked)}
                  className="accent-[#217d3d]"
                />
                Kiểm tải trọng cont
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={avoidCornerCastings}
                  onChange={(e) => setAvoidCornerCastings(e.target.checked)}
                  className="accent-[#217d3d]"
                />
                Chừa cục gù góc nóc
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={respectDoorFrame}
                  onChange={(e) => setRespectDoorFrame(e.target.checked)}
                  className="accent-[#217d3d]"
                />
                Chừa khung cửa
              </label>
              {cargoMode === "charcoal" && (
                <>
                  <label className="inline-flex items-center gap-1">
                    Trừ dài:
                    <input
                      type="number"
                      min={0}
                      value={nylonDeductLMm}
                      onChange={(e) => setNylonDeductLMm(Math.max(0, Number(e.target.value)))}
                      className="w-14 rounded border border-[#d6cfc2] bg-white px-1.5 py-0.5"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1">
                    Trừ rộng:
                    <input
                      type="number"
                      min={0}
                      value={nylonDeductWMm}
                      onChange={(e) => setNylonDeductWMm(Math.max(0, Number(e.target.value)))}
                      className="w-14 rounded border border-[#d6cfc2] bg-white px-1.5 py-0.5"
                    />
                  </label>
                </>
              )}
              <label className="inline-flex items-center gap-1">
                Chồng chung:
                <input
                  type="number"
                  min={0}
                  value={globalMaxStack}
                  onChange={(e) => setGlobalMaxStack(Math.max(0, Number(e.target.value)))}
                  className="w-14 rounded border border-[#d6cfc2] bg-white px-1.5 py-0.5"
                />
              </label>
            </div>
          </div>
        )}
      </form>

      {/* SECTION 2: COMPACT VERDICT + 4-TAB RESULT WORKSPACE */}
      {result && (
        <div className="space-y-4">
          {/* Compact Verdict Strip */}
          <section
            className={`rounded-xl border-2 p-4 ${
              result.allPlaced
                ? "border-[#217d3d] bg-[#eef7f1]"
                : "border-red-600 bg-red-50"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-[#0d1b2a] sm:text-xl">
                  {result.allPlaced
                    ? `Vào đủ ${fmtInt(result.totalPlacedBoxes)} đơn vị · Cần ${containerSummaryText}`
                    : `Chưa vào hết: xếp được ${fmtInt(result.totalPlacedBoxes)} / ${fmtInt(
                        result.totalRequestedBoxes
                      )} đơn vị`}
                </h2>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="rounded-md bg-white px-3 py-1.5 font-bold text-[#0d1b2a] shadow-2xs">
                  Lấp đầy: <strong className="text-[#217d3d]">{fmt(result.overallFillPct, 1)}%</strong>
                </span>
                <span className="rounded-md bg-white px-3 py-1.5 font-bold text-[#0d1b2a] shadow-2xs">
                  Nặng: <strong>{fmt(result.totalWeightKg / 1000, 2)} tấn</strong>
                </span>
                <span className="rounded-md bg-white px-3 py-1.5 font-bold text-[#0d1b2a] shadow-2xs">
                  Hàng: <strong>{fmt(result.totalCargoVolumeM3, 2)} m³</strong>
                </span>
                <span className="rounded-md bg-white px-3 py-1.5 font-bold text-[#0d1b2a] shadow-2xs">
                  Trống: <strong>{fmt(result.totalEmptyVolumeM3, 2)} m³</strong>
                </span>
              </div>
            </div>
          </section>

          {/* 4 Clean Result Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["3d", "Mô phỏng 3D & Chi tiết", Eye],
                  ["warnings", `Cảnh báo (${result.warnings.length})`, AlertTriangle],
                  ["2d", "Bản vẽ 2D & Phiếu xếp", Ruler],
                  ["sales", "Gợi ý thêm hàng & So cont", PackagePlus],
                ] as [ResultTab, string, React.ComponentType<{ className?: string }>][]
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setResultTab(id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold transition ${
                    resultTab === id
                      ? "bg-[#217d3d] text-white"
                      : "border border-[#d6cfc2] bg-white text-[#0d1b2a] hover:bg-stone-50"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              ))}
            </div>

            {result.containers.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                {result.containers.map((c, idx) => (
                  <button
                    key={c.index}
                    type="button"
                    onClick={() => setActiveContainerIdx(idx)}
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      idx === activeContainerIdx
                        ? "bg-[#0d1b2a] text-white"
                        : "border border-[#d6cfc2] bg-white text-[#0d1b2a]"
                    }`}
                  >
                    Cont {c.index} · {c.spec.shortName}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* TAB 1: 3D VIEWER + PACKED/UNPLACED TABLE */}
          {resultTab === "3d" && activeContainer && (
            <div className="space-y-5">
              <section className="rounded-xl border border-[#e9e2d5] bg-white p-4 sm:p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#0d1b2a]">
                    Cont {activeContainer.index} · {activeContainer.spec.shortName} (lòng{" "}
                    {fmtInt(activeContainer.spec.innerL)} × {fmtInt(activeContainer.spec.innerW)} ×{" "}
                    {fmtInt(activeContainer.spec.innerH)} mm)
                  </h3>
                  <span className="text-xs text-slate-500">
                    Tính xong trong {result.computeMs} ms
                  </span>
                </div>
                <Container3DViewer container={activeContainer} />
              </section>

              {/* Packed vs Unplaced Breakdown */}
              <section className="rounded-xl border border-[#e9e2d5] bg-white p-4 sm:p-5">
                <h3 className="mb-3 text-sm font-bold text-[#0d1b2a]">
                  Chi tiết đã xếp &amp; chưa xếp theo từng loại
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] border-collapse text-left text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-[#e9e2d5] bg-[#fffbf6] text-xs font-semibold text-slate-600">
                        <th className="px-2.5 py-2">Tên hàng</th>
                        <th className="px-2.5 py-2">Loại</th>
                        <th className="px-2.5 py-2">Kích thước</th>
                        <th className="px-2.5 py-2 text-right">Yêu cầu</th>
                        <th className="px-2.5 py-2 text-right">Đã xếp</th>
                        <th className="px-2.5 py-2 text-right">Chưa xếp</th>
                        <th className="px-2.5 py-2">Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {result.skuBreakdown.map((row) => (
                        <tr key={row.skuId} className={row.unplacedQty > 0 ? "bg-red-50/40" : ""}>
                          <td className="px-2.5 py-2 font-semibold text-[#0d1b2a]">
                            <span
                              className="mr-2 inline-block h-3 w-3 rounded-xs align-middle"
                              style={{ backgroundColor: row.color }}
                            />
                            {row.skuName}
                          </td>
                          <td className="px-2.5 py-2">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                                row.cargoType === "bag"
                                  ? "bg-amber-100 text-amber-900"
                                  : "bg-sky-100 text-sky-900"
                              }`}
                            >
                              {row.cargoType === "bag" ? "Bao" : "Thùng"}
                            </span>
                          </td>
                          <td className="px-2.5 py-2 font-mono text-xs text-slate-600">
                            {row.dimsLabel}
                          </td>
                          <td className="px-2.5 py-2 text-right font-medium">
                            {fmtInt(row.requestedQty)}
                          </td>
                          <td className="px-2.5 py-2 text-right font-bold text-[#217d3d]">
                            {fmtInt(row.packedQty)}
                          </td>
                          <td className="px-2.5 py-2 text-right">
                            {row.unplacedQty > 0 ? (
                              <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700">
                                {fmtInt(row.unplacedQty)}
                              </span>
                            ) : (
                              <span className="text-slate-400">0</span>
                            )}
                          </td>
                          <td className="px-2.5 py-2 text-xs text-slate-600">
                            {row.unplacedReason || "Vào đủ"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* TAB 2: CTU WARNINGS */}
          {resultTab === "warnings" && (
            <section className="space-y-4 rounded-xl border border-[#e9e2d5] bg-white p-5">
              <h3 className="text-base font-bold text-[#0d1b2a]">
                Cần coi trước khi chốt đơn ({result.warnings.length})
              </h3>
              {result.warnings.length === 0 ? (
                <p className="text-sm text-[#217d3d]">Không có cảnh báo rủi ro nào.</p>
              ) : (
                <ul className="space-y-2.5">
                  {result.warnings.map((w, idx) => (
                    <li
                      key={`${w.code}-${idx}`}
                      className={`rounded-lg border p-3.5 text-sm ${
                        w.severity === "error"
                          ? "border-red-200 bg-red-50/70 text-red-950"
                          : w.severity === "warning"
                            ? "border-[#ebd79c] bg-[#fef7e0] text-[#3d2e08]"
                            : "border-sky-200 bg-sky-50/70 text-sky-950"
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        {w.severity === "info" ? (
                          <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
                        ) : (
                          <AlertTriangle
                            className={`mt-0.5 h-4 w-4 shrink-0 ${
                              w.severity === "error" ? "text-red-600" : "text-amber-700"
                            }`}
                          />
                        )}
                        <div>
                          <div className="font-bold">{w.title}</div>
                          <p className="mt-1 text-xs leading-relaxed opacity-90">{w.detail}</p>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {result.safeChecks.length > 0 && (
                <div className="rounded-lg border border-[#cbe3d4] bg-[#eef7f1] p-4">
                  <div className="mb-2 text-xs font-bold text-[#1f5c3a]">
                    Những điểm đã kiểm, đạt chuẩn ({result.safeChecks.length})
                  </div>
                  <ul className="space-y-1.5 text-xs text-[#1f5c3a]">
                    {result.safeChecks.map((s, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#217d3d]" />
                        <span>{s}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          {/* TAB 3: 2D SVG PROJECTIONS & LOADING SHEET */}
          {resultTab === "2d" && activeContainer && (
            <div className="space-y-5">
              <section className="rounded-xl border border-[#e9e2d5] bg-white p-5">
                <h3 className="mb-4 text-base font-bold text-[#0d1b2a]">
                  Bản vẽ 2D (3 hình chiếu) · Cont {activeContainer.index}
                </h3>
                <Container2DViews container={activeContainer} />
              </section>

              <section className="rounded-xl border border-[#e9e2d5] bg-white p-5">
                <h3 className="mb-3 text-base font-bold text-[#0d1b2a]">
                  Phiếu xếp theo khối · Cont {activeContainer.index}
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#e9e2d5] bg-[#fffbf6] font-semibold text-slate-600">
                        <th className="px-2 py-2">Hàng</th>
                        <th className="px-2 py-2">Đặt hàng</th>
                        <th className="px-2 py-2">Kích thước xoay (D×R×C)</th>
                        <th className="px-2 py-2 text-right">Lớp/cột</th>
                        <th className="px-2 py-2 text-right">Số cột</th>
                        <th className="px-2 py-2 text-right">Dài</th>
                        <th className="px-2 py-2 text-right">Ngang</th>
                        <th className="px-2 py-2 text-right">Số lượng</th>
                        <th className="px-2 py-2 text-right">Cách vách trong</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {activeContainer.blocks.map((b) => (
                        <tr key={b.blockId} className="hover:bg-stone-50/70">
                          <td className="px-2 py-2 font-semibold">
                            <span
                              className="mr-1.5 inline-block h-2.5 w-2.5 rounded-xs"
                              style={{ backgroundColor: b.color }}
                            />
                            {b.skuName}
                          </td>
                          <td className="px-2 py-2 text-slate-600">{b.orientationLabel}</td>
                          <td className="px-2 py-2 font-mono">
                            {b.dx}×{b.dz}×{b.dy}
                          </td>
                          <td className="px-2 py-2 text-right">{b.ny}</td>
                          <td className="px-2 py-2 text-right">{b.columns}</td>
                          <td className="px-2 py-2 text-right">{b.nx}</td>
                          <td className="px-2 py-2 text-right">{b.nz}</td>
                          <td className="px-2 py-2 text-right font-bold text-[#0d1b2a]">
                            {fmtInt(b.totalBoxes)}
                          </td>
                          <td className="px-2 py-2 text-right text-slate-600">
                            {fmtInt(b.distFromBackWallMm)} mm
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* TAB 4: SALES HELPERS & SPECS */}
          {resultTab === "sales" && (
            <div className="space-y-5">
              <div className="grid gap-5 md:grid-cols-2">
                {result.containers.length > 0 && (
                  <section className="rounded-xl border border-[#e9e2d5] bg-white p-5">
                    <div className="flex items-center gap-2">
                      <PackagePlus className="h-4 w-4 text-[#217d3d]" />
                      <h3 className="text-sm font-bold text-[#0d1b2a]">
                        Cont cuối còn trống{" "}
                        {fmt(result.containers[result.containers.length - 1].emptyVolumeM3, 2)} m³,
                        thêm được gì
                      </h3>
                    </div>
                    <table className="mt-3 w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#e9e2d5] text-xs font-semibold text-slate-500">
                          <th className="py-1.5 pr-3">Hàng</th>
                          <th className="px-2 py-1.5 text-right">Thêm được</th>
                          <th className="py-1.5 pl-2 text-right">Thể tích</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100">
                        {result.extraFitInLastContainer.map((item) => (
                          <tr key={item.skuId}>
                            <td className="py-1.5 pr-3 font-medium">
                              <span
                                className="mr-1.5 inline-block h-2.5 w-2.5 rounded-xs"
                                style={{ backgroundColor: item.color }}
                              />
                              {item.skuName}
                            </td>
                            <td className="px-2 py-1.5 text-right font-bold text-[#217d3d]">
                              +{fmtInt(item.extraBoxes)} đơn vị
                            </td>
                            <td className="py-1.5 pl-2 text-right text-slate-600">
                              {fmt(item.extraVolumeM3, 2)} m³
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </section>
                )}

                <section className="rounded-xl border border-[#e9e2d5] bg-white p-5">
                  <div className="flex items-center gap-2">
                    <Box className="h-4 w-4 text-[#0d1b2a]" />
                    <h3 className="text-sm font-bold text-[#0d1b2a]">
                      So sánh nếu đi 1 loại cont
                    </h3>
                  </div>
                  <table className="mt-3 w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#e9e2d5] text-xs font-semibold text-slate-500">
                        <th className="py-1.5 pr-2">Loại</th>
                        <th className="px-2 py-1.5 text-right">Số cont</th>
                        <th className="px-2 py-1.5 text-right">Lấp đầy</th>
                        <th className="py-1.5 pl-2 text-right">Kết quả</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {result.singleTypeComparisons.map((c) => (
                        <tr key={c.typeId}>
                          <td className="py-1.5 pr-2 font-semibold">{c.label}</td>
                          <td className="px-2 py-1.5 text-right font-bold">{c.count}</td>
                          <td className="px-2 py-1.5 text-right">{fmt(c.fillPct, 1)}%</td>
                          <td className="py-1.5 pl-2 text-right">
                            {c.fitsAll ? (
                              <span className="rounded-full bg-[#eef7f1] px-2 py-0.5 text-xs font-bold text-[#217d3d]">
                                chở hết
                              </span>
                            ) : (
                              <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700">
                                dư {c.unplacedCount}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              </div>

              <section className="rounded-xl border border-[#e9e2d5] bg-white p-5">
                <h3 className="mb-3 text-sm font-bold text-[#0d1b2a]">
                  Thông số lòng container tiêu chuẩn
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[500px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#e9e2d5] text-xs font-semibold text-slate-500">
                        <th className="py-1.5 pr-3">Loại</th>
                        <th className="px-2 py-1.5">Lòng: Dài × Rộng × Cao (mm)</th>
                        <th className="px-2 py-1.5">Cửa: Rộng × Cao (mm)</th>
                        <th className="py-1.5 pl-2 text-right">Tải hàng (kg)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {CONTAINER_ORDER.map((typeId) => {
                        const s = CONTAINER_SPECS[typeId];
                        return (
                          <tr key={typeId}>
                            <td className="py-1.5 pr-3 font-semibold">{s.name}</td>
                            <td className="px-2 py-1.5 font-mono text-xs">
                              {fmtInt(s.innerL)} × {fmtInt(s.innerW)} × {fmtInt(s.innerH)}
                            </td>
                            <td className="px-2 py-1.5 font-mono text-xs">
                              {fmtInt(s.doorW)} × {fmtInt(s.doorH)}
                            </td>
                            <td className="py-1.5 pl-2 text-right font-mono text-xs font-semibold">
                              {fmtInt(s.maxPayloadKg)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
