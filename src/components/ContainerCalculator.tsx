"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  ChevronDown,
  Info,
  PackagePlus,
  Plus,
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

export function ContainerCalculator() {
  // Input State (defaults match VietArgo charcoal workflow + XNK Academy 20' DC & 40' HC)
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

  // Initial calculation on mount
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

  // Live input totals (e.g. "700 thùng · 7.800 kg · 46,8 m³")
  const liveTotals = useMemo(() => {
    let boxes = 0;
    let kg = 0;
    let volM3 = 0;
    for (const i of items) {
      const q = Math.max(0, Math.floor(i.quantity || 0));
      boxes += q;
      kg += q * (i.weightKg || 0);
      volM3 += (q * i.lengthMm * i.widthMm * i.heightMm) / 1e9;
    }
    return { boxes, kg, volM3 };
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
      : result?.containers[0] ?? null;

  return (
    <div className="space-y-6 pb-14">
      {/* Page Title */}
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight text-[#0d1b2a] sm:text-4xl">
          Xếp thùng vô container
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Tính số container cần dùng, mô phỏng 3D thứ tự xếp từ vách trong ra cửa, bản vẽ 2D kỹ thuật và kiểm tra an toàn theo chuẩn <strong>CTU Code</strong>.
        </p>
      </div>

      {/* 2-COLUMN SPLIT LAYOUT (Sticky Sidebar on Left, Results on Right) */}
      <div className="grid items-start gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
        {/* LEFT COLUMN: INPUT FORM */}
        <aside className="lg:sticky lg:top-20">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runCalculation();
            }}
            className="space-y-5 rounded-lg border border-[#e9e2d5] bg-white p-4 sm:p-5"
          >
            {/* 1.0 Cargo Mode Toggle (Charcoal -20cm vs Standard) */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-[#0d1b2a]">Chế độ hàng hóa</div>
              <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-stone-100 p-1">
                <button
                  type="button"
                  onClick={() => setCargoMode("charcoal")}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-bold transition ${
                    cargoMode === "charcoal"
                      ? "bg-[#217d3d] text-white shadow-2xs"
                      : "text-slate-700 hover:bg-white/70"
                  }`}
                >
                  Hàng than (-20 cm)
                </button>
                <button
                  type="button"
                  onClick={() => setCargoMode("standard")}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-bold transition ${
                    cargoMode === "standard"
                      ? "bg-[#0d1b2a] text-white shadow-2xs"
                      : "text-slate-700 hover:bg-white/70"
                  }`}
                >
                  Hàng thường
                </button>
              </div>
              {cargoMode === "charcoal" && (
                <p className="text-[11px] leading-snug text-[#1f5c3a]">
                  Trừ mặc định <strong>{nylonDeductHMm / 10} cm</strong> chiều cao trần cho bọc nilon trùm xung quanh. Hỗn hợp <strong>Thùng ở trong, Bao ở ngoài</strong>.
                </p>
              )}
            </div>

            <hr className="border-[#e9e2d5]" />

            {/* 1A. Cargo List */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[#0d1b2a]">Hàng cần xếp</h2>
                <div className="flex items-center gap-1.5 text-xs">
                  <label htmlFor="unit-select" className="text-slate-600">
                    Đơn vị:
                  </label>
                  <select
                    id="unit-select"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value as Unit)}
                    className="rounded border border-[#d6cfc2] bg-[#fffbf6] px-2 py-1 text-xs font-semibold text-[#0d1b2a]"
                  >
                    <option value="mm">mm</option>
                    <option value="cm">cm</option>
                  </select>
                </div>
              </div>

              {/* VietArgo Quick Presets */}
              <div className="space-y-1">
                <div className="text-[11px] font-semibold text-slate-500">
                  Thêm nhanh quy cách VietArgo:
                </div>
                <div className="flex flex-wrap gap-1">
                  {VIETARGO_CHARCOAL_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => handleAddPreset(p)}
                      className="rounded-full border border-[#cbe3d4] bg-[#eef7f1] px-2.5 py-0.5 text-[11px] font-semibold text-[#1f5c3a] transition hover:bg-[#217d3d] hover:text-white"
                    >
                      + {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Compact SKU Cards */}
              <div className="space-y-3">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="space-y-2.5 rounded-lg border border-[#e9e2d5] bg-[#fffdf9] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-1 items-center gap-2">
                        <span
                          className="h-3.5 w-3.5 shrink-0 rounded-sm"
                          style={{ backgroundColor: item.color }}
                        />
                        <input
                          type="text"
                          value={item.name}
                          onChange={(e) => updateSku(item.id, { name: e.target.value })}
                          className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1 text-sm font-semibold text-[#0d1b2a] focus:border-[#0d1b2a] focus:outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveSku(item.id)}
                        disabled={items.length <= 1}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                        title="Xoá mã hàng"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="mb-0.5 block text-[11px] text-slate-500">
                          Dài ({unit})
                        </label>
                        <input
                          type="number"
                          min={1}
                          step="any"
                          value={toDisplayDim(item.lengthMm)}
                          onChange={(e) =>
                            updateSku(item.id, { lengthMm: fromDisplayDim(e.target.value) })
                          }
                          className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1 text-sm focus:border-[#0d1b2a] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-0.5 block text-[11px] text-slate-500">
                          Rộng ({unit})
                        </label>
                        <input
                          type="number"
                          min={1}
                          step="any"
                          value={toDisplayDim(item.widthMm)}
                          onChange={(e) =>
                            updateSku(item.id, { widthMm: fromDisplayDim(e.target.value) })
                          }
                          className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1 text-sm focus:border-[#0d1b2a] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-0.5 block text-[11px] text-slate-500">
                          Cao ({unit})
                        </label>
                        <input
                          type="number"
                          min={1}
                          step="any"
                          value={toDisplayDim(item.heightMm)}
                          onChange={(e) =>
                            updateSku(item.id, { heightMm: fromDisplayDim(e.target.value) })
                          }
                          className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1 text-sm focus:border-[#0d1b2a] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-0.5 block text-[11px] text-slate-500">
                          Số thùng
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={item.quantity}
                          onChange={(e) =>
                            updateSku(item.id, {
                              quantity: Math.max(0, parseInt(e.target.value || "0", 10)),
                            })
                          }
                          className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1 text-sm font-semibold focus:border-[#0d1b2a] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-0.5 block text-[11px] text-slate-500">
                          Kg / thùng
                        </label>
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
                          className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1 text-sm focus:border-[#0d1b2a] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-0.5 block text-[11px] text-slate-500">
                          Loại kiện
                        </label>
                        <select
                          value={item.cargoType ?? "carton"}
                          onChange={(e) => {
                            const nextType = e.target.value as CargoType;
                            updateSku(item.id, {
                              cargoType: nextType,
                              compressionPct: nextType === "bag" ? (item.compressionPct || 8) : 0,
                              bulgeMm: nextType === "bag" ? (item.bulgeMm || 15) : 0,
                            });
                          }}
                          className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1 text-xs font-semibold"
                        >
                          <option value="carton">Thùng cứng (trong)</option>
                          <option value="bag">Bao mềm PP (ngoài)</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-0.5 block text-[11px] text-slate-500">
                          Cách đặt
                        </label>
                        <select
                          value={item.orientation}
                          onChange={(e) =>
                            updateSku(item.id, {
                              orientation: e.target.value as OrientationMode,
                            })
                          }
                          className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1 text-xs font-medium"
                        >
                          <option value="upright">Đứng thẳng</option>
                          <option value="rotatable">Lật được</option>
                          <option value="fixed">Cố định</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-0.5 block text-[11px] text-slate-500">
                          Chồng tối đa (lớp)
                        </label>
                        <input
                          type="number"
                          min={0}
                          placeholder="Thoải mái"
                          value={item.maxStack || ""}
                          onChange={(e) =>
                            updateSku(item.id, {
                              maxStack: Math.max(0, parseInt(e.target.value || "0", 10)),
                            })
                          }
                          className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1 text-xs focus:border-[#0d1b2a] focus:outline-none"
                        />
                      </div>
                      {item.cargoType === "bag" && (
                        <div className="grid grid-cols-2 gap-1">
                          <div>
                            <label className="mb-0.5 block text-[10px] text-slate-500">
                              Nén (%)
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={30}
                              value={item.compressionPct ?? 0}
                              onChange={(e) =>
                                updateSku(item.id, {
                                  compressionPct: Math.min(30, Math.max(0, Number(e.target.value || 0))),
                                })
                              }
                              className="w-full rounded border border-[#d6cfc2] bg-white px-1.5 py-1 text-xs"
                            />
                          </div>
                          <div>
                            <label className="mb-0.5 block text-[10px] text-slate-500">
                              Phình (mm)
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={80}
                              value={item.bulgeMm ?? 0}
                              onChange={(e) =>
                                updateSku(item.id, {
                                  bulgeMm: Math.min(80, Math.max(0, Number(e.target.value || 0))),
                                })
                              }
                              className="w-full rounded border border-[#d6cfc2] bg-white px-1.5 py-1 text-xs"
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    {splitStrategy === "first-full-mix" && (
                      <div>
                        <label className="mb-0.5 block text-[11px] text-slate-500">
                          Lên cont đầu (thùng)
                        </label>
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
                          className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1 text-xs"
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={handleAddSku}
                className="flex w-full items-center justify-center gap-1.5 rounded-full border border-[#0d1b2a] bg-white px-4 py-2 text-xs font-bold text-[#0d1b2a] transition hover:bg-stone-50"
              >
                <Plus className="h-4 w-4" />
                Thêm mã hàng
              </button>

              {splitStrategy === "first-full-mix" && (
                <button
                  type="button"
                  onClick={handleAutoSplitFirstContainer}
                  className="flex w-full items-center justify-center gap-1.5 rounded-full border border-amber-400 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Máy tự chia mỗi mã một ít
                </button>
              )}

              {/* Live Totals */}
              <div className="text-sm font-bold text-[#0d1b2a]">
                {fmtInt(liveTotals.boxes)} thùng · {fmtInt(liveTotals.kg)} kg ·{" "}
                {fmt(liveTotals.volM3, 1)} m³
              </div>
              <p className="text-[11px] leading-relaxed text-slate-500">
                <strong>Đứng thẳng:</strong> giữ mặt trên, chỉ xoay ngang.{" "}
                <strong>Lật được:</strong> nằm nghiêng kiểu nào cũng được.{" "}
                <strong>Cố định:</strong> đúng một chiều.
              </p>
            </div>

            <hr className="border-[#e9e2d5]" />

            {/* 1B. Container Selection */}
            <div className="space-y-3">
              <h2 className="text-base font-bold text-[#0d1b2a]">Container</h2>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Cách chọn
                </label>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as "auto" | "manual")}
                  className="w-full rounded border border-[#d6cfc2] bg-white px-2.5 py-1.5 text-sm font-medium"
                >
                  <option value="auto">Máy tự chọn loại và số cont</option>
                  <option value="manual">Tôi tự chọn số cont</option>
                </select>
              </div>

              {mode === "auto" ? (
                <div className="space-y-1.5">
                  <p className="text-xs text-slate-500">
                    Máy tìm cách ít cont nhất, chỉ trong những loại được tick.
                  </p>
                  {CONTAINER_ORDER.map((typeId) => {
                    const spec = CONTAINER_SPECS[typeId];
                    const checked = allowedTypes.includes(typeId);
                    return (
                      <label
                        key={typeId}
                        className="flex cursor-pointer items-center gap-2 text-sm text-[#0d1b2a]"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleAllowedType(typeId)}
                          className="h-4 w-4 rounded accent-[#0d1b2a]"
                        />
                        {spec.name}
                      </label>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {CONTAINER_ORDER.map((typeId) => (
                    <div key={typeId}>
                      <label className="mb-0.5 block text-xs text-slate-600">
                        {CONTAINER_SPECS[typeId].name}
                      </label>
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
                        className="w-full rounded border border-[#d6cfc2] px-2.5 py-1 text-sm font-semibold"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 1C. Advanced Options */}
            <details className="group rounded-lg border border-[#e9e2d5] bg-[#fffdf9] p-3">
              <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-bold text-[#0d1b2a]">
                <span>Nâng cao (đã điền sẵn số hay dùng)</span>
                <ChevronDown className="h-4 w-4 text-slate-500 transition group-open:rotate-180" />
              </summary>

              <div className="mt-3 space-y-2.5 text-xs">
                <div>
                  <label className="mb-0.5 block font-semibold text-slate-600">
                    Chia hàng cho các cont
                  </label>
                  <select
                    value={splitStrategy}
                    onChange={(e) => setSplitStrategy(e.target.value as SplitStrategy)}
                    className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1.5"
                  >
                    <option value="fill">Nhồi đầy (ít cont nhất)</option>
                    <option value="first-full-mix">Cont đầu đủ mã</option>
                    <option value="all-balanced">Cont nào cũng đủ bộ</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-0.5 block text-slate-600">Khe ngang (mm)</label>
                    <input
                      type="number"
                      min={0}
                      value={gapMm}
                      onChange={(e) => setGapMm(Math.max(0, Number(e.target.value)))}
                      className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1"
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-slate-600">Khe chồng (mm)</label>
                    <input
                      type="number"
                      min={0}
                      value={gapVMm}
                      onChange={(e) => setGapVMm(Math.max(0, Number(e.target.value)))}
                      className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1"
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-slate-600">Chừa cửa (mm)</label>
                    <input
                      type="number"
                      min={0}
                      value={doorClearanceMm}
                      onChange={(e) => setDoorClearanceMm(Math.max(0, Number(e.target.value)))}
                      className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1"
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-slate-600">Chồng tối đa</label>
                    <input
                      type="number"
                      min={0}
                      value={globalMaxStack}
                      onChange={(e) => setGlobalMaxStack(Math.max(0, Number(e.target.value)))}
                      className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-0.5 block text-slate-600">
                    Chỉ tin tới mức lấp (%)
                  </label>
                  <input
                    type="number"
                    min={50}
                    max={100}
                    value={safeFillPct}
                    onChange={(e) =>
                      setSafeFillPct(Math.min(100, Math.max(50, Number(e.target.value))))
                    }
                    className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1"
                  />
                </div>

                {cargoMode === "charcoal" && (
                  <div className="grid grid-cols-3 gap-1.5 border-t border-[#e9e2d5] pt-2">
                    <div>
                      <label className="mb-0.5 block text-[11px] text-slate-600">
                        Trừ dài (mm)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={nylonDeductLMm}
                        onChange={(e) => setNylonDeductLMm(Math.max(0, Number(e.target.value)))}
                        className="w-full rounded border border-[#d6cfc2] bg-white px-1.5 py-1"
                      />
                    </div>
                    <div>
                      <label className="mb-0.5 block text-[11px] text-slate-600">
                        Trừ rộng (mm)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={nylonDeductWMm}
                        onChange={(e) => setNylonDeductWMm(Math.max(0, Number(e.target.value)))}
                        className="w-full rounded border border-[#d6cfc2] bg-white px-1.5 py-1"
                      />
                    </div>
                    <div>
                      <label className="mb-0.5 block text-[11px] text-slate-600">
                        Trừ trần (mm)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={nylonDeductHMm}
                        onChange={(e) => setNylonDeductHMm(Math.max(0, Number(e.target.value)))}
                        className="w-full rounded border border-[#d6cfc2] bg-white px-1.5 py-1 font-semibold"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1.5 border-t border-[#e9e2d5] pt-2 text-slate-700">
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={checkPayload}
                      onChange={(e) => setCheckPayload(e.target.checked)}
                      className="accent-[#0d1b2a]"
                    />
                    Kiểm tải trọng cho phép của cont
                  </label>
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={avoidCornerCastings}
                      onChange={(e) => setAvoidCornerCastings(e.target.checked)}
                      className="accent-[#0d1b2a]"
                    />
                    Chừa góc trên cho cục gù
                  </label>
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={respectDoorFrame}
                      onChange={(e) => setRespectDoorFrame(e.target.checked)}
                      className="accent-[#0d1b2a]"
                    />
                    Chừa khung cửa
                  </label>
                </div>
              </div>
            </details>

            {/* Primary CTA Button (#f26b1d pill matching XNK Academy) */}
            <div className="space-y-1.5">
              <button
                type="submit"
                disabled={isCalculating}
                className="w-full rounded-full bg-[#f26b1d] px-5 py-3 text-sm font-extrabold text-white transition hover:bg-[#d95b14] disabled:opacity-60"
              >
                {isCalculating ? "Đang tính..." : "Tính xếp hàng"}
              </button>
              {result && (
                <div className="text-xs text-slate-500">
                  Đã tính xong ({result.computeMs} ms).
                </div>
              )}
            </div>
          </form>
        </aside>

        {/* RIGHT COLUMN: RESULTS */}
        <div className="space-y-6">
          {result && (
            <>
              {/* 2A. Verdict Card (.ket-luan.kl-tot exact colors) */}
              <section
                className={`rounded-lg border-2 p-5 ${
                  result.allPlaced
                    ? "border-[#2e7d4f] bg-[#eef7f1]"
                    : "border-red-600 bg-red-50"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-extrabold text-[#0d1b2a] sm:text-2xl">
                      {result.allPlaced
                        ? `Vào đủ, cần ${containerSummaryText}`
                        : `Chưa vào hết: xếp được ${fmtInt(result.totalPlacedBoxes)} / ${fmtInt(
                            result.totalRequestedBoxes
                          )} thùng`}
                    </h2>
                    <p className="mt-1 text-sm text-slate-700">
                      {mode === "auto" ? "Máy tự chọn" : "Bạn tự chọn"}, xếp được{" "}
                      <strong>
                        {fmtInt(result.totalPlacedBoxes)}/{fmtInt(result.totalRequestedBoxes)}
                      </strong>{" "}
                      thùng.
                    </p>
                  </div>
                  <span className="rounded-full bg-[#0d1b2a] px-3.5 py-1 text-xs font-bold text-white">
                    {containerSummaryText}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                  <div className="rounded-md border border-[#d6e7dc] bg-white p-3">
                    <div className="text-xs text-slate-500">Lấp đầy</div>
                    <div className="mt-0.5 text-lg font-extrabold text-[#0d1b2a]">
                      {fmt(result.overallFillPct, 1)}%
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {result.containers.every((c) => c.fillPct <= safeFillPct)
                        ? `dưới ${safeFillPct}%`
                        : `vượt ${safeFillPct}%`}
                    </div>
                  </div>

                  <div className="rounded-md border border-[#d6e7dc] bg-white p-3">
                    <div className="text-xs text-slate-500">Tổng nặng</div>
                    <div className="mt-0.5 text-lg font-extrabold text-[#0d1b2a]">
                      {fmt(result.totalWeightKg / 1000, 1)} tấn
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {checkPayload ? "đã kiểm tải" : "chưa kiểm tải"}
                    </div>
                  </div>

                  <div className="rounded-md border border-[#d6e7dc] bg-white p-3">
                    <div className="text-xs text-slate-500">Khối hàng</div>
                    <div className="mt-0.5 text-lg font-extrabold text-[#0d1b2a]">
                      {fmt(result.totalCargoVolumeM3, 2)} m³
                    </div>
                    <div className="text-[11px] text-slate-500">thể tích hàng</div>
                  </div>

                  <div className="rounded-md border border-[#d6e7dc] bg-white p-3">
                    <div className="text-xs text-slate-500">Sức chứa cont</div>
                    <div className="mt-0.5 text-lg font-extrabold text-[#0d1b2a]">
                      {fmt(result.totalContainerVolumeM3, 2)} m³
                    </div>
                    <div className="text-[11px] text-slate-500">thể tích lòng</div>
                  </div>

                  <div className="rounded-md border border-[#d6e7dc] bg-white p-3">
                    <div className="text-xs text-slate-500">Còn trống</div>
                    <div className="mt-0.5 text-lg font-extrabold text-[#0d1b2a]">
                      {fmt(result.totalEmptyVolumeM3, 2)} m³
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {fmt(Math.max(0, 100 - result.overallFillPct), 1)}% bỏ không
                    </div>
                  </div>
                </div>
              </section>

              {/* 2A-bis. Detailed Packed vs Unplaced Breakdown Table */}
              <section className="rounded-lg border border-[#e9e2d5] bg-white p-5">
                <h2 className="mb-3 text-base font-bold text-[#0d1b2a]">
                  Chi tiết hàng đã xếp &amp; chưa xếp theo từng loại
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] border-collapse text-left text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-[#e9e2d5] bg-[#fffbf6] text-xs font-semibold text-slate-600">
                        <th className="px-2.5 py-2">Loại hàng</th>
                        <th className="px-2.5 py-2">Quy cách</th>
                        <th className="px-2.5 py-2">Kích thước</th>
                        <th className="px-2.5 py-2 text-right">Yêu cầu</th>
                        <th className="px-2.5 py-2 text-right">Đã xếp</th>
                        <th className="px-2.5 py-2 text-right">Chưa xếp</th>
                        <th className="px-2.5 py-2">Ghi chú</th>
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
                              {row.cargoType === "bag" ? "Bao mềm (ngoài)" : "Thùng cứng (trong)"}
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

              {/* 2B. CTU Code Warnings */}
              <section className="rounded-lg border border-[#e9e2d5] bg-white p-5">
                <h2 className="text-lg font-bold text-[#0d1b2a]">
                  Cần coi trước khi hứa với khách ({result.warnings.length})
                </h2>

                {result.warnings.length === 0 ? (
                  <p className="mt-2.5 text-sm text-emerald-700">
                    Không có cảnh báo rủi ro nổi bật nào.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2.5">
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
                            <p className="mt-1 text-xs leading-relaxed opacity-90">
                              {w.detail}
                            </p>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                {result.safeChecks.length > 0 && (
                  <details className="mt-3.5 rounded-lg border border-[#cbe3d4] bg-[#eef7f1] p-3">
                    <summary className="cursor-pointer text-xs font-bold text-[#1f5c3a]">
                      Những điểm đã kiểm, ổn ({result.safeChecks.length})
                    </summary>
                    <ul className="mt-2 space-y-1.5 text-xs text-[#1f5c3a]">
                      {result.safeChecks.map((s, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2e7d4f]" />
                          <span>{s}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </section>

              {/* 2C. 3D Viewer & Per-Container Details */}
              {activeContainer && (
                <section className="space-y-5 rounded-lg border border-[#e9e2d5] bg-white p-5">
                  <div className="space-y-2.5">
                    <h2 className="text-lg font-bold text-[#0d1b2a]">
                      Nhìn thử trong cont
                    </h2>
                    <div className="flex flex-wrap gap-2">
                      {result.containers.map((c, idx) => (
                        <button
                          key={c.index}
                          type="button"
                          onClick={() => setActiveContainerIdx(idx)}
                          className={`rounded-full px-3.5 py-1 text-xs font-bold transition ${
                            idx === activeContainerIdx
                              ? "bg-[#0d1b2a] text-white"
                              : "border border-[#cfd5dd] bg-white text-[#0d1b2a] hover:bg-stone-100"
                          }`}
                        >
                          Cont {c.index} · {c.spec.shortName}
                        </button>
                      ))}
                    </div>
                    <h3 className="text-xs font-semibold text-slate-600">
                      Cont {activeContainer.index} · {activeContainer.spec.shortName} (lòng{" "}
                      {fmtInt(activeContainer.spec.innerL)} ×{" "}
                      {fmtInt(activeContainer.spec.innerW)} ×{" "}
                      {fmtInt(activeContainer.spec.innerH)} mm, cửa{" "}
                      {fmtInt(activeContainer.spec.doorW)} ×{" "}
                      {fmtInt(activeContainer.spec.doorH)} mm)
                    </h3>
                  </div>

                  {/* Upgraded Three.js 3D Viewer */}
                  <Container3DViewer container={activeContainer} />

                  {/* SKU Summary inside this container */}
                  <div className="border-t border-[#e9e2d5] pt-4">
                    <h4 className="mb-2 text-sm font-bold text-[#0d1b2a]">
                      Hàng trong Cont {activeContainer.index}
                    </h4>
                    <div className="overflow-x-auto">
                      <table className="w-full max-w-md border-collapse text-left text-sm">
                        <thead>
                          <tr className="border-b border-[#e9e2d5] text-xs font-semibold text-slate-500">
                            <th className="py-1.5 pr-4">Hàng</th>
                            <th className="px-3 py-1.5">Số thùng</th>
                            <th className="px-3 py-1.5">Số đo (mm)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100">
                          {activeContainer.skuSummary.map((s) => (
                            <tr key={s.skuId}>
                              <td className="py-1.5 pr-4 font-medium">
                                <span
                                  className="mr-2 inline-block h-3 w-3 rounded-xs align-middle"
                                  style={{ backgroundColor: s.color }}
                                />
                                {s.skuName}
                              </td>
                              <td className="px-3 py-1.5 font-bold">{fmtInt(s.count)}</td>
                              <td className="px-3 py-1.5 text-slate-600">{s.dimsLabel}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* 2D SVG Projections */}
                  <div className="border-t border-[#e9e2d5] pt-4">
                    <h3 className="mb-3 text-base font-bold text-[#0d1b2a]">
                      Bản vẽ 2D kỹ thuật (3 hình chiếu)
                    </h3>
                    <Container2DViews container={activeContainer} />
                  </div>

                  {/* Loading Sheet by Block */}
                  <div className="border-t border-[#e9e2d5] pt-4">
                    <h3 className="mb-1 text-base font-bold text-[#0d1b2a]">
                      Phiếu xếp: khối nào nằm ở đâu
                    </h3>
                    <p className="mb-3 text-xs text-slate-500">
                      Bảng này cho biết chỗ đặt và cách xoay thùng, không phải thứ tự làm. Thứ tự xếp thì coi hình, bấm <strong>Chạy</strong>: xếp đầy từng vách từ trong ra cửa.
                    </p>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-[#e9e2d5] bg-[#fffbf6] font-semibold text-slate-600">
                            <th className="px-2 py-2">Hàng</th>
                            <th className="px-2 py-2">Đặt thùng</th>
                            <th className="px-2 py-2">Sau khi xoay (D×R×C)</th>
                            <th className="px-2 py-2 text-right">Thùng/cột</th>
                            <th className="px-2 py-2 text-right">Số cột</th>
                            <th className="px-2 py-2 text-right">Dài</th>
                            <th className="px-2 py-2 text-right">Ngang</th>
                            <th className="px-2 py-2 text-right">Số thùng</th>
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
                  </div>
                </section>
              )}

              {/* 2D. Sales Helpers */}
              <div className="grid gap-5 md:grid-cols-2">
                {result.containers.length > 0 && (
                  <section className="rounded-lg border border-[#e9e2d5] bg-white p-5">
                    <div className="flex items-center gap-2">
                      <PackagePlus className="h-4 w-4 text-[#0d1b2a]" />
                      <h2 className="text-base font-bold text-[#0d1b2a]">
                        Cont cuối còn trống{" "}
                        {fmt(result.containers[result.containers.length - 1].emptyVolumeM3, 2)} m³,
                        nhét thêm được gì
                      </h2>
                    </div>
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full border-collapse text-left text-sm">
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
                              <td className="px-2 py-1.5 text-right font-bold text-[#2e7d4f]">
                                +{fmtInt(item.extraBoxes)} thùng
                              </td>
                              <td className="py-1.5 pl-2 text-right text-slate-600">
                                {fmt(item.extraVolumeM3, 2)} m³
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="mt-2.5 text-xs text-slate-500">
                      Thêm TỪNG loại một, không cộng dồn được. Muốn trộn thì gõ số thùng vào bảng rồi tính lại.
                    </p>
                  </section>
                )}

                <section className="rounded-lg border border-[#e9e2d5] bg-white p-5">
                  <div className="flex items-center gap-2">
                    <Box className="h-4 w-4 text-[#0d1b2a]" />
                    <h2 className="text-base font-bold text-[#0d1b2a]">
                      Nếu chỉ đi một loại cont
                    </h2>
                  </div>
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#e9e2d5] text-xs font-semibold text-slate-500">
                          <th className="py-1.5 pr-2">Loại</th>
                          <th className="px-2 py-1.5 text-right">Cần mấy cái</th>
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
                                <span className="rounded-full bg-[#eef7f1] px-2 py-0.5 text-xs font-bold text-[#2e7d4f]">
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
                  </div>
                  <p className="mt-2.5 text-xs text-slate-500">
                    Cước mỗi loại cont khác nhau, ít cont chưa chắc rẻ hơn.
                  </p>
                </section>
              </div>

              {/* 2E. Container Specs Reference Table */}
              <section className="rounded-lg border border-[#e9e2d5] bg-white p-5">
                <h2 className="mb-3 text-base font-bold text-[#0d1b2a]">
                  Số đo lòng container đang dùng
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[500px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#e9e2d5] text-xs font-semibold text-slate-500">
                        <th className="py-1.5 pr-3">Loại</th>
                        <th className="px-2 py-1.5">Lòng: dài × rộng × cao (mm)</th>
                        <th className="px-2 py-1.5">Cửa: rộng × cao (mm)</th>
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
            </>
          )}
        </div>
      </div>
    </div>
  );
}
