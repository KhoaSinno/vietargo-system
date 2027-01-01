"use client";

import React, {
  startTransition,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import dynamic from "next/dynamic";
import { AlertTriangle, CheckCircle2, ChevronDown, Info } from "lucide-react";
import {
  CONTAINER_ORDER,
  CONTAINER_SPECS,
  PALLET_SPECS,
} from "@/engine/constants";
import {
  solvePalletPlan,
  type PalletPlanInput,
  type PalletPlanResult,
} from "@/engine/pallet-solver";
import { computePalletUpsellAdvice } from "@/engine/pallet-upsell";
import { usePublicLang } from "@/components/PublicLangProvider";
import type { ContainerTypeId, Unit } from "@/engine/types";
import type { WorkerRequest, WorkerResponse } from "@/engine/worker";
import { ViewerSkeleton } from "@/components/viewer3d/ViewerSkeleton";
import { TouchSafe3DWrapper } from "@/components/ui/TouchSafe3DWrapper";
import {
  ContainerFloorPalletsSVG,
  PalletLayerSVG,
} from "@/components/diagrams2d/Pallet2DViews";

const Pallet3DViewer = dynamic(
  () =>
    import("@/components/viewer3d/Pallet3DViewer").then(
      (m) => m.Pallet3DViewer,
    ),
  {
    ssr: false,
    loading: () => <ViewerSkeleton heightClass="h-[350px] sm:h-[400px]" />,
  },
);

function fmt(n: number, digits = 1): string {
  return n.toLocaleString("vi-VN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function fmtInt(n: number): string {
  return Math.round(n).toLocaleString("vi-VN");
}

const DEFAULT_PALLET_INPUT: PalletPlanInput = {
  unit: "cm",
  cargoType: "carton",
  bagBulgeMm: 0,
  bagCompressionPct: 0,
  boxLengthMm: 600,
  boxWidthMm: 400,
  boxHeightMm: 300,
  boxWeightKg: 12,
  totalBoxes: 500,
  uprightOnly: true,
  palletId: "1210",
  containerType: "40HC",
  palletMaterial: "wood",
  ispm15Certified: false,
  maxPalletHeightMm: 2490,
  palletThicknessMm: 150,
  palletWeightKg: 25,
  palletMaxLoadKg: 1000,
  overhangMm: 0,
  boxGapMm: 0,
  wrapThicknessMm: 3,
  interlayerMm: 0,
  topCapMm: 0,
  forkliftEntry: "4-way",
  palletGapInContMm: 30,
  forkliftLiftMm: 80,
  allowDoubleStack: false,
  ectKnPerM: 0,
  fluteThicknessMm: 0,
  safetyFactor: 3,
};

export function PalletCalculator() {
  const { t } = usePublicLang();
  const [input, setInput] = useState<PalletPlanInput>(DEFAULT_PALLET_INPUT);
  const [solvedInput, setSolvedInput] =
    useState<PalletPlanInput>(DEFAULT_PALLET_INPUT);
  const [result, setResult] = useState<PalletPlanResult | null>(null);
  const [isCalculating, setIsCalculating] = useState<boolean>(false);

  const workerRef = useRef<Worker | null>(null);
  const reqIdRef = useRef<number>(0);
  const pendingInputRef = useRef<PalletPlanInput>(DEFAULT_PALLET_INPUT);

  useEffect(() => {
    try {
      const worker = new Worker(
        new URL("../engine/worker.ts", import.meta.url),
        { type: "module" },
      );
      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const { id, result: res, error } = event.data;
        if (id !== reqIdRef.current) return;
        setIsCalculating(false);
        if (!error && res) {
          const snapshot = pendingInputRef.current;
          startTransition(() => {
            setSolvedInput(snapshot);
            setResult(res as PalletPlanResult);
          });
        }
      };
      worker.onerror = () => {
        worker.terminate();
        workerRef.current = null;
        setIsCalculating(false);
        const snapshot = pendingInputRef.current;
        const res = solvePalletPlan(snapshot);
        startTransition(() => {
          setSolvedInput(snapshot);
          setResult(res);
        });
      };
      workerRef.current = worker;

      const initId = ++reqIdRef.current;
      pendingInputRef.current = DEFAULT_PALLET_INPUT;
      setIsCalculating(true);
      worker.postMessage({
        id: initId,
        type: "solve-pallet",
        payload: DEFAULT_PALLET_INPUT,
      } satisfies WorkerRequest);

      return () => {
        worker.terminate();
        workerRef.current = null;
      };
    } catch {
      workerRef.current = null;
      const timer = window.setTimeout(() => {
        setSolvedInput(DEFAULT_PALLET_INPUT);
        setResult(solvePalletPlan(DEFAULT_PALLET_INPUT));
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, []);

  const runCalc = useCallback(
    (override?: PalletPlanInput) => {
      const payload = override ?? input;
      const nextId = ++reqIdRef.current;
      pendingInputRef.current = payload;
      if (workerRef.current) {
        setIsCalculating(true);
        const msg: WorkerRequest = {
          id: nextId,
          type: "solve-pallet",
          payload,
        };
        workerRef.current.postMessage(msg);
      } else {
        const res = solvePalletPlan(payload);
        startTransition(() => {
          setSolvedInput(payload);
          setResult(res);
        });
      }
    },
    [input],
  );

  const patch = (p: Partial<PalletPlanInput>) =>
    setInput((prev) => ({ ...prev, ...p }));

  const applyVietArgoPallet = (
    palletId: "va-plastic-d4-1137r" | "va-wood-90x110",
  ) => {
    const spec = PALLET_SPECS.find((p) => p.id === palletId);
    if (!spec) return;
    const next: PalletPlanInput =
      palletId === "va-plastic-d4-1137r"
        ? {
            ...input,
            palletId,
            palletMaterial: "plastic",
            palletThicknessMm: spec.heightMm ?? 125,
            palletWeightKg: spec.tareWeightKg ?? 7,
            palletMaxLoadKg: spec.staticLoadKg ?? 1800,
            forkliftEntry: "4-way",
            palletGapInContMm: 30,
          }
        : {
            ...input,
            palletId,
            palletMaterial: "wood",
            palletThicknessMm: spec.heightMm ?? 150,
            palletWeightKg: spec.tareWeightKg ?? 12,
            palletMaxLoadKg: 1500,
            forkliftEntry: "4-way",
            palletGapInContMm: 15,
          };
    setInput(next);
    runCalc(next);
  };

  const selectedPalletSpec = PALLET_SPECS.find((p) => p.id === input.palletId);

  const unitFactor = input.unit === "cm" ? 10 : 1;
  const toDisp = (mm: number) =>
    input.unit === "cm" ? Number((mm / 10).toFixed(2)) : Math.round(mm);
  const fromDisp = (val: string) => {
    const n = parseFloat(val);
    return Number.isFinite(n) && n >= 0 ? Math.round(n * unitFactor) : 0;
  };

  const isBag = input.cargoType === "bag";

  const switchCargoType = (nextType: "carton" | "bag") => {
    const next: PalletPlanInput =
      nextType === "bag"
        ? {
            ...input,
            cargoType: "bag",
            uprightOnly: true,
            bagBulgeMm: 15,
            bagCompressionPct: 5,
            boxLengthMm: 550,
            boxWidthMm: 380,
            boxHeightMm: 200,
            boxWeightKg: 10,
          }
        : {
            ...input,
            cargoType: "carton",
            bagBulgeMm: 0,
            bagCompressionPct: 0,
            boxLengthMm: 600,
            boxWidthMm: 400,
            boxHeightMm: 300,
            boxWeightKg: 12,
          };
    setInput(next);
    runCalc(next);
  };

  return (
    <div className="space-y-6 pb-14">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight text-[#0d1b2a] sm:text-4xl">
          Xếp hàng lên pallet
        </h1>
      </div>

      {/* 2-COLUMN SPLIT LAYOUT */}
      <div className="grid items-start gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
        {/* LEFT SIDEBAR: INPUT FORM */}
        <aside className="lg:sticky lg:top-20">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runCalc();
            }}
            className="space-y-5 rounded-lg border border-[#e9e2d5] bg-white p-4 sm:p-5"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#0d1b2a]">
                  {isBag ? "Bao hàng và đơn hàng" : "Thùng và đơn hàng"}
                </h2>
                <div className="flex items-center gap-1.5 text-xs">
                  <label htmlFor="p-unit" className="text-slate-600">
                    Đơn vị:
                  </label>
                  <select
                    id="p-unit"
                    value={input.unit}
                    onChange={(e) => patch({ unit: e.target.value as Unit })}
                    className="rounded border border-[#d6cfc2] bg-[#fffbf6] px-2 py-1 text-xs font-semibold"
                  >
                    <option value="mm">mm</option>
                    <option value="cm">cm</option>
                  </select>
                </div>
              </div>

              {/* Cargo Type Toggle: Carton vs Bag (PP / Kraft) */}
              <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-[#d6cfc2] bg-[#fffbf6] p-1 text-xs">
                <button
                  type="button"
                  onClick={() => switchCargoType("carton")}
                  className={`rounded-md py-1.5 font-bold transition ${
                    !isBag
                      ? "bg-[#0d1b2a] text-white"
                      : "text-slate-600 hover:text-[#0d1b2a]"
                  }`}
                >
                  Thùng
                </button>
                <button
                  type="button"
                  onClick={() => switchCargoType("bag")}
                  className={`rounded-md py-1.5 font-bold transition ${
                    isBag
                      ? "bg-[#217d3d] text-white"
                      : "text-slate-600 hover:text-[#0d1b2a]"
                  }`}
                >
                  Bao
                </button>
              </div>

              {/* Quick size chips for Bags */}
              {isBag && (
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  {[
                    { label: "Bao PP 5kg", l: 450, w: 300, h: 150, kg: 5 },
                    { label: "Bao PP 10kg", l: 550, w: 380, h: 200, kg: 10 },
                    { label: "Bao PP 20kg", l: 680, w: 450, h: 250, kg: 20 },
                  ].map((b) => (
                    <button
                      key={b.label}
                      type="button"
                      onClick={() => {
                        const next: PalletPlanInput = {
                          ...input,
                          cargoType: "bag",
                          boxLengthMm: b.l,
                          boxWidthMm: b.w,
                          boxHeightMm: b.h,
                          boxWeightKg: b.kg,
                        };
                        setInput(next);
                        runCalc(next);
                      }}
                      className="rounded-full border border-[#cbe3d4] bg-[#eef7f1] px-2.5 py-0.5 font-semibold text-[#1f5c3a] hover:bg-[#217d3d] hover:text-white"
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-0.5 block text-xs text-slate-600">
                    Dài ({input.unit})
                  </label>
                  <input
                    type="number"
                    min={1}
                    step="any"
                    value={toDisp(input.boxLengthMm)}
                    onChange={(e) =>
                      patch({ boxLengthMm: fromDisp(e.target.value) })
                    }
                    className="w-full rounded border border-[#d6cfc2] px-2 py-1.5 text-sm font-medium"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-xs text-slate-600">
                    Rộng ({input.unit})
                  </label>
                  <input
                    type="number"
                    min={1}
                    step="any"
                    value={toDisp(input.boxWidthMm)}
                    onChange={(e) =>
                      patch({ boxWidthMm: fromDisp(e.target.value) })
                    }
                    className="w-full rounded border border-[#d6cfc2] px-2 py-1.5 text-sm font-medium"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-xs text-slate-600">
                    Cao ({input.unit})
                  </label>
                  <input
                    type="number"
                    min={1}
                    step="any"
                    value={toDisp(input.boxHeightMm)}
                    onChange={(e) =>
                      patch({ boxHeightMm: fromDisp(e.target.value) })
                    }
                    className="w-full rounded border border-[#d6cfc2] px-2 py-1.5 text-sm font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-0.5 block text-xs text-slate-600">
                    Kg / đơn vị
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.1"
                    value={input.boxWeightKg}
                    onChange={(e) =>
                      patch({
                        boxWeightKg: Math.max(
                          0,
                          parseFloat(e.target.value || "0"),
                        ),
                      })
                    }
                    className="w-full rounded border border-[#d6cfc2] px-2 py-1.5 text-sm font-medium"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-xs text-slate-600">
                    Số lượng
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={input.totalBoxes}
                    onChange={(e) =>
                      patch({
                        totalBoxes: Math.max(
                          1,
                          parseInt(e.target.value || "1", 10),
                        ),
                      })
                    }
                    className="w-full rounded border border-[#d6cfc2] px-2 py-1.5 text-sm font-bold"
                  />
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#0d1b2a]">
                <input
                  type="checkbox"
                  checked={input.uprightOnly}
                  onChange={(e) => patch({ uprightOnly: e.target.checked })}
                  className="h-4 w-4 accent-[#0d1b2a]"
                />
                Thùng phải đứng đúng chiều (có dấu ↑↑)
              </label>

              {/* Quick VietArgo Pallet Presets (Plastic D4-1137R & Wooden 90×110) */}
              <div className="space-y-1.5">
                <div className="text-xs font-bold text-[#0d1b2a]">
                  Pallet tiêu chuẩn VietArgo
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => applyVietArgoPallet("va-plastic-d4-1137r")}
                    className={`rounded-lg border p-2 text-left transition ${
                      input.palletId === "va-plastic-d4-1137r"
                        ? "border-[#217d3d] bg-[#eef7f1] ring-1 ring-[#217d3d]"
                        : "border-[#d6cfc2] bg-[#fffbf6] hover:border-[#217d3d]"
                    }`}
                  >
                    <div className="text-xs font-extrabold text-[#0d1b2a]">
                      Pallet Nhựa D4-1137R
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-600">
                      110×110×12,5 cm · 7 kg
                    </div>
                    <div className="mt-0.5 text-[10px] font-bold text-[#217d3d]">
                      20&apos;: 10 cái · 40&apos;: 20 cái
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => applyVietArgoPallet("va-wood-90x110")}
                    className={`rounded-lg border p-2 text-left transition ${
                      input.palletId === "va-wood-90x110"
                        ? "border-[#217d3d] bg-[#eef7f1] ring-1 ring-[#217d3d]"
                        : "border-[#d6cfc2] bg-[#fffbf6] hover:border-[#217d3d]"
                    }`}
                  >
                    <div className="text-xs font-extrabold text-[#0d1b2a]">
                      Pallet Gỗ VietArgo
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-600">
                      90×110×15 cm · 12 kg
                    </div>
                    <div className="mt-0.5 text-[10px] font-bold text-[#217d3d]">
                      20&apos;: 12 cái · 40&apos;: 26 cái
                    </div>
                  </button>
                </div>

                {selectedPalletSpec?.specBadges && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {selectedPalletSpec.specBadges.map((badge) => (
                      <span
                        key={badge}
                        className="rounded bg-stone-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700"
                      >
                        {badge}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Cỡ pallet khác (chuẩn ISO)
                </label>
                <select
                  value={
                    selectedPalletSpec?.isVietArgoPreset ? "" : input.palletId
                  }
                  onChange={(e) => {
                    const id = e.target.value;
                    if (id) patch({ palletId: id });
                  }}
                  className="w-full rounded border border-[#d6cfc2] bg-white px-2.5 py-1.5 text-xs font-medium"
                >
                  <option value="" disabled>
                    -- Đang dùng Pallet VietArgo ở trên --
                  </option>
                  {PALLET_SPECS.filter((ps) => !ps.isVietArgoPreset).map(
                    (ps) => (
                      <option key={ps.id} value={ps.id}>
                        {ps.name} · {ps.standardNote}
                      </option>
                    ),
                  )}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Loại container
                  </label>
                  <select
                    value={input.containerType}
                    onChange={(e) =>
                      patch({
                        containerType: e.target.value as ContainerTypeId,
                      })
                    }
                    className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1.5 text-xs font-medium"
                  >
                    {CONTAINER_ORDER.map((id) => (
                      <option key={id} value={id}>
                        {CONTAINER_SPECS[id].name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Chất liệu pallet
                  </label>
                  <select
                    value={input.palletMaterial}
                    onChange={(e) =>
                      patch({
                        palletMaterial: e.target.value as "wood" | "plastic",
                      })
                    }
                    className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1.5 text-xs font-medium"
                  >
                    <option value="wood">Gỗ</option>
                    <option value="plastic">Nhựa</option>
                  </select>
                </div>
              </div>

              {input.palletMaterial === "wood" && (
                <label className="flex cursor-pointer items-center gap-2 text-xs text-[#0d1b2a]">
                  <input
                    type="checkbox"
                    checked={input.ispm15Certified}
                    onChange={(e) =>
                      patch({ ispm15Certified: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#0d1b2a]"
                  />
                  Gỗ đã hấp nhiệt, có dấu IPPC (ISPM 15)
                </label>
              )}
            </div>

            {/* Advanced Settings */}
            <details className="group rounded-lg border border-[#e9e2d5] bg-[#fffdf9] p-3">
              <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-bold text-[#0d1b2a]">
                <span>Nâng cao (đã điền sẵn số hay dùng)</span>
                <ChevronDown className="h-4 w-4 text-slate-500 transition group-open:rotate-180" />
              </summary>

              <div className="mt-3 space-y-2.5 text-xs">
                <p className="text-[11px] text-slate-500">
                  Mọi ô dưới đây tính bằng mm và kg.
                </p>
                {isBag && (
                  <div className="grid grid-cols-2 gap-2 rounded-md border border-[#cbe3d4] bg-[#eef7f1]/60 p-2">
                    <div>
                      <label className="mb-0.5 block text-[11px] font-semibold text-[#1f5c3a]">
                        Độ phình bao (mm)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={60}
                        value={input.bagBulgeMm ?? 15}
                        onChange={(e) =>
                          patch({ bagBulgeMm: Number(e.target.value || 0) })
                        }
                        className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1"
                      />
                    </div>
                    <div>
                      <label className="mb-0.5 block text-[11px] font-semibold text-[#1f5c3a]">
                        Độ lún chồng (%)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        value={input.bagCompressionPct ?? 5}
                        onChange={(e) =>
                          patch({
                            bagCompressionPct: Number(e.target.value || 0),
                          })
                        }
                        className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1"
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-0.5 block text-slate-600">
                      Cao tối đa pallet
                    </label>
                    <input
                      type="number"
                      min={200}
                      value={input.maxPalletHeightMm}
                      onChange={(e) =>
                        patch({
                          maxPalletHeightMm: Number(e.target.value || 0),
                        })
                      }
                      className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1"
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-slate-600">
                      Bản pallet dày
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={input.palletThicknessMm}
                      onChange={(e) =>
                        patch({
                          palletThicknessMm: Number(e.target.value || 0),
                        })
                      }
                      className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1"
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-slate-600">
                      Pallet tự nặng (kg)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={input.palletWeightKg}
                      onChange={(e) =>
                        patch({ palletWeightKg: Number(e.target.value || 0) })
                      }
                      className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1"
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-slate-600">
                      Pallet chịu được (kg)
                    </label>
                    <input
                      type="number"
                      min={100}
                      value={input.palletMaxLoadKg}
                      onChange={(e) =>
                        patch({ palletMaxLoadKg: Number(e.target.value || 0) })
                      }
                      className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1"
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-slate-600">
                      Hàng lòi mép (mm)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={input.overhangMm}
                      onChange={(e) =>
                        patch({ overhangMm: Number(e.target.value || 0) })
                      }
                      className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1"
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-slate-600">
                      Khe 2 thùng (mm)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={input.boxGapMm}
                      onChange={(e) =>
                        patch({ boxGapMm: Number(e.target.value || 0) })
                      }
                      className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1"
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-slate-600">
                      Màng PE mỗi mặt
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={input.wrapThicknessMm}
                      onChange={(e) =>
                        patch({ wrapThicknessMm: Number(e.target.value || 0) })
                      }
                      className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1"
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-slate-600">
                      Tấm lót giữa lớp
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={input.interlayerMm}
                      onChange={(e) =>
                        patch({ interlayerMm: Number(e.target.value || 0) })
                      }
                      className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1"
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-slate-600">
                      Nắp che trên cùng
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={input.topCapMm}
                      onChange={(e) =>
                        patch({ topCapMm: Number(e.target.value || 0) })
                      }
                      className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1"
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-slate-600">
                      Xe nâng vô được
                    </label>
                    <select
                      value={input.forkliftEntry}
                      onChange={(e) =>
                        patch({
                          forkliftEntry: e.target.value as "4-way" | "2-way",
                        })
                      }
                      className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1"
                    >
                      <option value="4-way">4 chiều</option>
                      <option value="2-way">2 chiều</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-0.5 block text-slate-600">
                      Khe 2 pallet (cont)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={input.palletGapInContMm}
                      onChange={(e) =>
                        patch({
                          palletGapInContMm: Number(e.target.value || 0),
                        })
                      }
                      className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1"
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-slate-600">
                      Xe nâng nhấc cao
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={input.forkliftLiftMm}
                      onChange={(e) =>
                        patch({ forkliftLiftMm: Number(e.target.value || 0) })
                      }
                      className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1"
                    />
                  </div>
                </div>

                <label className="flex cursor-pointer items-center gap-2 pt-1 font-medium text-[#0d1b2a]">
                  <input
                    type="checkbox"
                    checked={input.allowDoubleStack}
                    onChange={(e) =>
                      patch({ allowDoubleStack: e.target.checked })
                    }
                    className="accent-[#0d1b2a]"
                  />
                  Cho chồng 2 tầng pallet
                </label>

                <div className="grid grid-cols-3 gap-1.5 border-t border-[#e9e2d5] pt-2">
                  <div>
                    <label className="mb-0.5 block text-[11px] text-slate-600">
                      ECT (kN/m)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.1"
                      value={input.ectKnPerM}
                      onChange={(e) =>
                        patch({ ectKnPerM: Number(e.target.value || 0) })
                      }
                      className="w-full rounded border border-[#d6cfc2] bg-white px-1.5 py-1"
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-[11px] text-slate-600">
                      Sóng dày
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.1"
                      value={input.fluteThicknessMm}
                      onChange={(e) =>
                        patch({ fluteThicknessMm: Number(e.target.value || 0) })
                      }
                      className="w-full rounded border border-[#d6cfc2] bg-white px-1.5 py-1"
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-[11px] text-slate-600">
                      Hệ số AT
                    </label>
                    <input
                      type="number"
                      min={1}
                      step="0.5"
                      value={input.safetyFactor}
                      onChange={(e) =>
                        patch({
                          safetyFactor: Math.max(
                            1,
                            Number(e.target.value || 3),
                          ),
                        })
                      }
                      className="w-full rounded border border-[#d6cfc2] bg-white px-1.5 py-1"
                    />
                  </div>
                </div>
              </div>
            </details>

            <button
              type="submit"
              disabled={isCalculating}
              className="w-full rounded-full bg-[#f26b1d] px-5 py-3 text-sm font-extrabold text-white transition hover:bg-[#d95b14] disabled:opacity-60"
            >
              {isCalculating ? "Đang tính..." : "Tính"}
            </button>
          </form>
        </aside>

        {/* RIGHT COLUMN: RESULTS */}
        <div className="space-y-6">
          {result && (
            <>
              {/* 2A. Verdict Card */}
              <section className="rounded-lg border-2 border-[#2e7d4f] bg-[#eef7f1] p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-xl font-extrabold text-[#0d1b2a] sm:text-2xl">
                      {fmtInt(input.totalBoxes)} thùng →{" "}
                      {fmtInt(result.totalPallets)} pallet{" "}
                      {result.palletSpec.name}
                    </h2>
                    <p className="mt-1 text-sm text-slate-700">
                      {result.lastPalletBoxes < result.boxesPerPallet ? (
                        <>
                          <strong>{result.fullPalletsCount}</strong> pallet đầy
                          ({result.boxesPerPallet} thùng mỗi cái) và{" "}
                          <strong>1</strong> pallet cuối chỉ{" "}
                          {result.lastPalletBoxes} thùng.
                        </>
                      ) : (
                        <>
                          <strong>{result.totalPallets}</strong> pallet đầy (
                          {result.boxesPerPallet} thùng mỗi cái).
                        </>
                      )}{" "}
                      ({result.boxesPerLayer} thùng/lớp ×{" "}
                      {result.layersPerPallet} lớp = {result.boxesPerPallet}{" "}
                      thùng/pallet)
                    </p>
                  </div>
                  <span className="rounded-full bg-[#0d1b2a] px-3.5 py-1 text-xs font-bold text-white">
                    Đi {result.containersNeeded} cont{" "}
                    {result.containerSpec.shortName}
                  </span>
                </div>

                {/* Phase 11: Full-Pallet Upsell Advisor for Dried Fruit / LCL */}
                {(() => {
                  const advice = computePalletUpsellAdvice({
                    cartonsPerFullPallet: result.boxesPerPallet,
                    orderedCartons: input.totalBoxes,
                  });
                  if (advice.cartonsPerFullPallet <= 0) return null;
                  return advice.shouldSuggestUpsell ? (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
                      <div>
                        <div className="font-extrabold text-amber-900">
                          {t.upsellHeading}
                        </div>
                        <div className="mt-0.5 font-semibold">
                          {t.upsellMissing(
                            advice.cartonsNeededForFullPallet,
                            advice.recommendedTotalPallets,
                          )}{" "}
                          <span className="font-normal text-amber-800">
                            (pallet cuối hiện đầy {advice.fillPctLastPallet}%)
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          patch({ totalBoxes: advice.recommendedTotalCartons })
                        }
                        className="rounded-full bg-[#f26b1d] px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-[#d95b14]"
                      >
                        {t.upsellAction(advice.recommendedTotalCartons)}
                      </button>
                    </div>
                  ) : (
                    <div className="mt-3 rounded-lg border border-emerald-300 bg-white/80 px-3.5 py-2 text-xs font-bold text-[#217d3d]">
                      ✓ {t.upsellExact(advice.fullPallets)}
                    </div>
                  );
                })()}

                <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div className="rounded-md border border-[#d6e7dc] bg-white p-3">
                    <div className="text-xs text-slate-500">Pallet đầy</div>
                    <div className="mt-0.5 text-lg font-extrabold text-[#0d1b2a]">
                      {result.boxesPerPallet} thùng
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {fmtInt(result.fullPalletOuterL)}×
                      {fmtInt(result.fullPalletOuterW)}×
                      {fmtInt(result.fullPalletHeightMm)} mm ·{" "}
                      {fmt(result.fullPalletWeightKg, 1)} kg
                    </div>
                  </div>

                  <div className="rounded-md border border-[#d6e7dc] bg-white p-3">
                    <div className="text-xs text-slate-500">Pallet cuối</div>
                    <div className="mt-0.5 text-lg font-extrabold text-[#0d1b2a]">
                      {result.lastPalletBoxes} thùng
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {fmtInt(result.fullPalletOuterL)}×
                      {fmtInt(result.fullPalletOuterW)}×
                      {fmtInt(result.lastPalletHeightMm)} mm ·{" "}
                      {fmt(result.lastPalletWeightKg, 1)} kg
                    </div>
                  </div>

                  <div className="rounded-md border border-[#d6e7dc] bg-white p-3">
                    <div className="text-xs text-slate-500">Cả lô nặng</div>
                    <div className="mt-0.5 text-lg font-extrabold text-[#0d1b2a]">
                      {fmtInt(result.totalOrderWeightKg)} kg
                    </div>
                    <div className="text-[11px] text-slate-500">
                      gồm cả {result.totalPallets} vỏ pallet
                    </div>
                  </div>

                  <div className="rounded-md border border-[#d6e7dc] bg-white p-3">
                    <div className="text-xs text-slate-500">Phủ mặt pallet</div>
                    <div className="mt-0.5 text-lg font-extrabold text-[#0d1b2a]">
                      {fmt(result.coveragePct, 1)}%
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {result.boxesPerLayer} thùng mỗi lớp
                    </div>
                  </div>
                </div>
              </section>

              {/* 2B. Pallet Warnings */}
              <section className="rounded-lg border border-[#e9e2d5] bg-white p-5">
                <h2 className="text-lg font-bold text-[#0d1b2a]">
                  Cần coi trước khi hứa với khách (
                  {result.palletWarnings.length})
                </h2>
                <ul className="mt-3 space-y-2.5">
                  {result.palletWarnings.map((w, idx) => (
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
                              w.severity === "error"
                                ? "text-red-600"
                                : "text-amber-700"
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

                {result.palletSafeChecks.length > 0 && (
                  <details className="mt-3.5 rounded-lg border border-[#cbe3d4] bg-[#eef7f1] p-3">
                    <summary className="cursor-pointer text-xs font-bold text-[#1f5c3a]">
                      Những điểm đã kiểm, ổn ({result.palletSafeChecks.length})
                    </summary>
                    <ul className="mt-2 space-y-1.5 text-xs text-[#1f5c3a]">
                      {result.palletSafeChecks.map((s, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2e7d4f]" />
                          <span>{s}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </section>

              {/* 2C. 3D Viewer & 2D Pallet Layer */}
              <section className="space-y-5 rounded-lg border border-[#e9e2d5] bg-white p-3.5 sm:p-5">
                <h2 className="text-lg font-bold text-[#0d1b2a]">Nhìn thử</h2>
                <TouchSafe3DWrapper unlockLabel="Chạm để xoay 3D Pallet">
                  <Pallet3DViewer input={solvedInput} result={result} />
                </TouchSafe3DWrapper>
                <div className="border-t border-[#e9e2d5] pt-4">
                  <PalletLayerSVG result={result} />
                </div>
              </section>

              {/* 2D. Pallets into Container */}
              <section className="space-y-4 rounded-lg border border-[#e9e2d5] bg-white p-5">
                <h2 className="text-lg font-bold text-[#0d1b2a]">
                  Pallet vô container {result.containerSpec.shortName}
                </h2>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div className="rounded-md border border-[#e9e2d5] bg-[#fffdf9] p-3">
                    <div className="text-xs text-slate-500">Pallet mỗi sàn</div>
                    <div className="mt-0.5 text-lg font-extrabold text-[#0d1b2a]">
                      {result.palletsPerFloor}
                    </div>
                  </div>
                  <div className="rounded-md border border-[#e9e2d5] bg-[#fffdf9] p-3">
                    <div className="text-xs text-slate-500">Chồng mấy tầng</div>
                    <div className="mt-0.5 text-lg font-extrabold text-[#0d1b2a]">
                      {result.stackTiers}
                    </div>
                  </div>
                  <div className="rounded-md border border-[#e9e2d5] bg-[#fffdf9] p-3">
                    <div className="text-xs text-slate-500">Tối đa 1 cont</div>
                    <div className="mt-0.5 text-lg font-extrabold text-[#0d1b2a]">
                      {result.maxPalletsPerCont} pallet
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {fmtInt(result.maxBoxesPerCont)} thùng
                    </div>
                  </div>
                  <div className="rounded-md border border-[#e9e2d5] bg-[#fffdf9] p-3">
                    <div className="text-xs text-slate-500">
                      Nặng khi chở tối đa
                    </div>
                    <div className="mt-0.5 text-lg font-extrabold text-[#0d1b2a]">
                      {fmtInt(result.maxContWeightKg)} kg
                    </div>
                  </div>
                </div>

                <ContainerFloorPalletsSVG result={result} />

                <div className="rounded-lg border border-[#cbe3d4] bg-[#eef7f1] p-3.5 text-sm text-[#0d1b2a]">
                  <strong>
                    Lô {fmtInt(input.totalBoxes)} thùng đi{" "}
                    {result.containersNeeded} cont{" "}
                    {result.containerSpec.shortName}:
                  </strong>{" "}
                  {result.totalPallets} pallet, tổng{" "}
                  {fmtInt(result.totalOrderWeightKg)} kg. Cont cuối chở{" "}
                  {result.lastContPallets} pallet.
                </div>

                {result.containerWarnings.length > 0 && (
                  <ul className="space-y-2">
                    {result.containerWarnings.map((w, idx) => (
                      <li
                        key={`${w.code}-${idx}`}
                        className={`rounded-lg border p-3 text-xs ${
                          w.severity === "error"
                            ? "border-red-200 bg-red-50 text-red-950"
                            : "border-sky-200 bg-sky-50/70 text-sky-950"
                        }`}
                      >
                        <div className="font-bold">{w.title}</div>
                        <p className="mt-1 leading-relaxed opacity-90">
                          {w.detail}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}

                {result.containerSafeChecks.length > 0 && (
                  <details
                    className="rounded-lg border border-[#cbe3d4] bg-[#eef7f1] p-3"
                    open
                  >
                    <summary className="cursor-pointer text-xs font-bold text-[#1f5c3a]">
                      Những điểm đã kiểm, ổn (
                      {result.containerSafeChecks.length})
                    </summary>
                    <ul className="mt-2 space-y-1 text-xs text-[#1f5c3a]">
                      {result.containerSafeChecks.map((s, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2e7d4f]" />
                          <span>{s}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </section>

              {/* 2E. Compare All 6 Pallet Sizes */}
              <section className="rounded-lg border border-[#e9e2d5] bg-white p-5">
                <h2 className="mb-3 text-base font-bold text-[#0d1b2a]">
                  So các cỡ pallet
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] border-collapse text-left text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-[#e9e2d5] bg-[#fffbf6] text-xs font-semibold text-slate-600">
                        <th className="px-2 py-2">Cỡ pallet</th>
                        <th className="px-2 py-2 text-right">Mỗi lớp</th>
                        <th className="px-2 py-2 text-right">Số lớp</th>
                        <th className="px-2 py-2 text-right">Thùng/pal</th>
                        <th className="px-2 py-2 text-right">Phủ mặt</th>
                        <th className="px-2 py-2 text-right">Pal/cont</th>
                        <th className="px-2 py-2 text-right">Thùng/cont</th>
                        <th className="px-2 py-2 text-center">Lọt cửa</th>
                        <th className="px-2 py-2">Chuẩn</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {result.comparisons.map((row) => (
                        <tr
                          key={row.palletId}
                          className={
                            row.isSelected
                              ? "bg-[#eef7f1] font-bold text-[#0d1b2a]"
                              : "hover:bg-stone-50"
                          }
                        >
                          <td className="px-2 py-2">{row.name}</td>
                          <td className="px-2 py-2 text-right">
                            {row.perLayer}
                          </td>
                          <td className="px-2 py-2 text-right">{row.layers}</td>
                          <td className="px-2 py-2 text-right">
                            {row.boxesPerPallet}
                          </td>
                          <td className="px-2 py-2 text-right">
                            {fmt(row.coveragePct, 1)}%
                          </td>
                          <td className="px-2 py-2 text-right">
                            {row.palletsPerCont}
                          </td>
                          <td className="px-2 py-2 text-right">
                            {fmtInt(row.boxesPerCont)}
                          </td>
                          <td className="px-2 py-2 text-center">
                            {row.fitsDoor ? (
                              <span className="rounded-full bg-[#eef7f1] px-2 py-0.5 text-[11px] font-bold text-[#2e7d4f]">
                                lọt
                              </span>
                            ) : (
                              <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700">
                                vướng
                              </span>
                            )}
                          </td>
                          <td className="px-2 py-2 text-xs font-normal text-slate-600">
                            {row.standardNote}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-2.5 text-xs text-slate-500">
                  Dòng tô đậm là cỡ đang chọn. Cỡ pallet thường do khách quyết
                  (kho Mỹ hay đòi 48″×40″, châu Âu 1,2 × 0,8 m, Nhật và Hàn 1,1
                  × 1,1 m) — hỏi khách trước khi đóng.
                </p>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
