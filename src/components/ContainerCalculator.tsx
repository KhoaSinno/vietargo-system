"use client";

import React, {
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  Eye,
  Info,
  PackagePlus,
  Plus,
  Ruler,
  Save,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { apiFetch } from "@/lib/api-client";
import {
  CONTAINER_ORDER,
  CONTAINER_SPECS,
  DEFAULT_SKUS,
  pickDistinctSkuColor,
  VIETARGO_CHARCOAL_PRESETS,
  type CharcoalPreset,
} from "@/engine/constants";
import { solveContainerPlan } from "@/engine/container-solver";
import { calculateLclSummary } from "@/engine/lcl-calculator";
import type {
  CargoMode,
  CargoType,
  ContainerPlanInput,
  ContainerPlanResult,
  ContainerTypeId,
  OrientationMode,
  ShipmentLoadMode,
  SkuInput,
  SplitStrategy,
  Unit,
} from "@/engine/types";
import type { WorkerRequest, WorkerResponse } from "@/engine/worker";
import { ViewerSkeleton } from "@/components/viewer3d/ViewerSkeleton";
import { TouchSafe3DWrapper } from "@/components/ui/TouchSafe3DWrapper";
import { Container2DViews } from "@/components/diagrams2d/Container2DViews";
import { CleanNumberInput } from "@/components/ui/NumericInputs";

const Container3DViewer = dynamic(
  () =>
    import("@/components/viewer3d/Container3DViewer").then(
      (m) => m.Container3DViewer,
    ),
  { ssr: false, loading: () => <ViewerSkeleton /> },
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

function skuCardStyle(color: string): React.CSSProperties {
  return {
    backgroundColor: `color-mix(in srgb, ${color} 13%, white)`,
    borderColor: `color-mix(in srgb, ${color} 45%, white)`,
    borderLeftWidth: "5px",
    borderLeftColor: color,
  };
}

function skuRowStyle(color: string): React.CSSProperties {
  return {
    backgroundColor: `color-mix(in srgb, ${color} 9%, white)`,
    boxShadow: `inset 4px 0 0 ${color}`,
  };
}

type ResultTab = "3d" | "warnings" | "2d" | "sales";

export function ContainerCalculator() {
  // Input State (Default unit: cm per Phase 11)
  const [unit, setUnit] = useState<Unit>("cm");
  const [cargoMode, setCargoMode] = useState<CargoMode>("charcoal");
  const [shipmentMode, setShipmentMode] = useState<ShipmentLoadMode>("fcl");
  const [nylonDeductLMm, setNylonDeductLMm] = useState<number>(0);
  const [nylonDeductWMm, setNylonDeductWMm] = useState<number>(0);
  const [nylonDeductHMm, setNylonDeductHMm] = useState<number>(200);
  const [items, setItems] = useState<SkuInput[]>(DEFAULT_SKUS);
  const [mode, setMode] = useState<"auto" | "manual">("auto");
  const [allowedTypes, setAllowedTypes] = useState<ContainerTypeId[]>([
    "20DC",
    "40HC",
  ]);
  const [manualCounts, setManualCounts] = useState<
    Record<ContainerTypeId, number>
  >({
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
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [activeContainerIdx, setActiveContainerIdx] = useState<number>(0);
  const [resultTab, setResultTab] = useState<ResultTab>("3d");

  // Authenticated 3D-to-CONT save bridge (hidden for public visitors)
  const [isAuthed, setIsAuthed] = useState(false);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [saveContTab, setSaveContTab] = useState<"create" | "existing">(
    "create",
  );
  const [newBuyerName, setNewBuyerName] = useState("");
  const [newPolPort, setNewPolPort] = useState("HCM");
  const [newPodPort, setNewPodPort] = useState("");
  const [activeShipments, setActiveShipments] = useState<
    { id: string; code: string; buyerName: string; stage: string }[]
  >([]);
  const [selectedShipmentId, setSelectedShipmentId] = useState("");
  const [syncPlannedItems, setSyncPlannedItems] = useState(true);
  const [savingToCont, setSavingToCont] = useState(false);
  const [saveContMsg, setSaveContMsg] = useState<{
    type: "ok" | "err";
    text: string;
    shipmentId?: string;
    code?: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.user) setIsAuthed(true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const openSaveToContModal = async () => {
    setSaveContMsg(null);
    setSaveContTab("create");
    setSaveModalOpen(true);
    const res = await apiFetch<{
      shipments: {
        id: string;
        code: string;
        buyerName: string;
        stage: string;
      }[];
    }>("/api/admin/shipments");
    if (res.ok && res.data?.shipments) {
      setActiveShipments(res.data.shipments);
      if (!selectedShipmentId && res.data.shipments[0]?.id) {
        setSelectedShipmentId(res.data.shipments[0].id);
      }
    }
  };

  const handleSaveToCont = async () => {
    if (!result) return;
    if (saveContTab === "create" && newBuyerName.trim().length < 2) {
      setSaveContMsg({
        type: "err",
        text: "Vui lòng nhập tên khách hàng (tối thiểu 2 ký tự).",
      });
      return;
    }
    if (saveContTab === "existing" && !selectedShipmentId) {
      setSaveContMsg({ type: "err", text: "Vui lòng chọn hồ sơ CONT có sẵn." });
      return;
    }

    setSavingToCont(true);
    setSaveContMsg(null);
    try {
      const containerType = result.containers[0]?.spec.id || "40HC";
      const containerCount = Math.max(1, result.containers.length);
      let targetShipmentId = selectedShipmentId;
      let createdCode: string | undefined;

      if (saveContTab === "create") {
        const createRes = await apiFetch<{
          shipment: { id: string; code: string };
        }>("/api/admin/shipments", {
          method: "POST",
          body: JSON.stringify({
            buyerName: newBuyerName.trim(),
            commodityType: cargoMode === "charcoal" ? "CHARCOAL" : "GENERAL",
            charcoalNylonWrap: cargoMode === "charcoal",
            containerCount,
            containerType,
            polPort: newPolPort.trim() || "HCM",
            podPort: newPodPort.trim() || undefined,
          }),
        });
        if (!createRes.ok || !createRes.data?.shipment?.id) {
          setSaveContMsg({
            type: "err",
            text: createRes.error || "Không thể khởi tạo hồ sơ CONT mới",
          });
          return;
        }
        targetShipmentId = createRes.data.shipment.id;
        createdCode = createRes.data.shipment.code;
      }

      const weightBySku = new Map(items.map((it) => [it.id, it.weightKg]));
      const plannedContainers = result.containers.map((c, idx) => ({
        seqNo: idx + 1,
        items: c.skuSummary.map((s) => ({
          skuLabel: s.skuName,
          plannedQty: s.count,
          unitNetWeightKg: weightBySku.get(s.skuId) ?? 10,
        })),
      }));

      const res = await apiFetch(
        `/api/admin/shipments/${targetShipmentId}/packing`,
        {
          method: "PATCH",
          body: JSON.stringify({
            cargoMode,
            containerType,
            containerCount,
            syncPlannedItems:
              saveContTab === "create" ? true : syncPlannedItems,
            plannedContainers,
            packingPlanJson: {
              savedAt: new Date().toISOString(),
              cargoMode,
              shipmentMode: effectiveShipmentMode,
              totalPlacedBoxes: result.totalPlacedBoxes,
              totalWeightKg: result.totalWeightKg,
              overallFillPct: result.overallFillPct,
              containers: result.containers.map((c, idx) => ({
                seqNo: idx + 1,
                containerType: c.spec.id,
                fillPct: c.fillPct,
                totalBoxes: c.totalBoxes,
                totalWeightKg: c.totalWeightKg,
                skuSummary: c.skuSummary,
              })),
            },
          }),
        },
      );
      if (!res.ok) {
        setSaveContMsg({
          type: "err",
          text: res.error || "Không thể lưu phương án 3D",
        });
        return;
      }

      if (saveContTab === "create") {
        setNewBuyerName("");
        setNewPodPort("");
      }

      setSaveContMsg({
        type: "ok",
        text: createdCode
          ? `Đã khởi tạo mới hồ sơ ${createdCode} kèm 17 dòng chi phí, tỷ giá dự toán và sản lượng 3D!`
          : "Đã cập nhật phương án 3D và đồng bộ số lượng dự kiến vào hồ sơ CONT.",
        shipmentId: targetShipmentId,
        code: createdCode,
      });
    } finally {
      setSavingToCont(false);
    }
  };

  // Web Worker setup with safe onerror fallback
  const workerRef = useRef<Worker | null>(null);
  const reqIdRef = useRef<number>(0);
  const pendingPayloadRef = useRef<ContainerPlanInput | null>(null);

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

    try {
      const worker = new Worker(
        new URL("../engine/worker.ts", import.meta.url),
        { type: "module" },
      );
      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const { id, result: res, error } = event.data;
        if (id !== reqIdRef.current) return;
        pendingPayloadRef.current = null;
        setIsCalculating(false);
        if (!error && res) {
          startTransition(() => {
            setResult(res as ContainerPlanResult);
            setActiveContainerIdx(0);
            setIsDirty(false);
          });
        }
      };
      worker.onerror = () => {
        worker.terminate();
        workerRef.current = null;
        setIsCalculating(false);
        const fallbackPayload = pendingPayloadRef.current ?? initialInput;
        pendingPayloadRef.current = null;
        const res = solveContainerPlan(fallbackPayload);
        startTransition(() => {
          setResult(res);
          setActiveContainerIdx(0);
          setIsDirty(false);
        });
      };
      workerRef.current = worker;

      const initId = ++reqIdRef.current;
      pendingPayloadRef.current = initialInput;
      setIsCalculating(true);
      worker.postMessage({
        id: initId,
        type: "solve-container",
        payload: initialInput,
      } satisfies WorkerRequest);

      return () => {
        worker.terminate();
        workerRef.current = null;
      };
    } catch {
      workerRef.current = null;
      const timer = window.setTimeout(() => {
        setResult(solveContainerPlan(initialInput));
      }, 0);
      return () => window.clearTimeout(timer);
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
        pendingPayloadRef.current = payload;
        setIsCalculating(true);
        const msg: WorkerRequest = {
          id: nextId,
          type: "solve-container",
          payload,
        };
        workerRef.current.postMessage(msg);
      } else {
        const res = solveContainerPlan(payload);
        startTransition(() => {
          setResult(res);
          setActiveContainerIdx(0);
          setIsDirty(false);
        });
      }
    },
    [buildInput],
  );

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
    setItems((prev) => {
      const idx = prev.length + 1;
      const nextColor = pickDistinctSkuColor(prev.map((i) => i.color));
      return [
        ...prev,
        {
          id: `sku-${Date.now()}`,
          name: `Loại ${idx}`,
          color: nextColor,
          lengthMm: 500,
          widthMm: 400,
          heightMm: 300,
          quantity: 100,
          weightKg: 10,
          orientation: "rotatable",
          maxStack: 0,
          cargoType: "carton",
          compressionPct: 0,
          bulgeMm: 0,
        },
      ];
    });
  };

  const handleAddPreset = (preset: CharcoalPreset) => {
    setItems((prev) => {
      const nextColor = pickDistinctSkuColor(prev.map((i) => i.color));
      return [
        ...prev,
        {
          id: `sku-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: preset.name,
          color: nextColor,
          lengthMm: preset.lengthMm,
          widthMm: preset.widthMm,
          heightMm: preset.heightMm,
          quantity: preset.defaultQty,
          weightKg: preset.weightKg,
          orientation: "rotatable",
          maxStack: 0,
          cargoType: preset.cargoType,
          compressionPct: preset.compressionPct,
          bulgeMm: preset.bulgeMm,
        },
      ];
    });
  };

  const handleRemoveSku = useCallback((id: string) => {
    setItems((prev) =>
      prev.length > 1 ? prev.filter((i) => i.id !== id) : prev,
    );
    setIsDirty(true);
  }, []);

  const updateSku = useCallback((id: string, patch: Partial<SkuInput>) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
    setIsDirty(true);
  }, []);

  const handleAutoSplitFirstContainer = () => {
    setSplitStrategy("first-full-mix");
    setItems((prev) =>
      prev.map((item) => ({
        ...item,
        firstContainerQty: Math.max(1, Math.round(item.quantity / 2)),
      })),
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

  // Per-container breakdown: what went INTO activeContainer vs what did NOT fit into activeContainer
  const activeContainerBreakdown = useMemo(() => {
    if (!result || !activeContainer) {
      return {
        inCont: [],
        notInCont: [],
        totalInCont: 0,
        totalNotInCont: 0,
        totalOtherConts: 0,
        totalUnplaced: 0,
      };
    }

    const skuWeightMap = new Map<string, number>();
    for (const item of items) {
      skuWeightMap.set(item.id, item.weightKg || 0);
    }

    const rows = result.skuBreakdown.map((row) => {
      const unitWeightKg = skuWeightMap.get(row.skuId) ?? 0;
      const inThisEntry = activeContainer.skuSummary.find(
        (s) => s.skuId === row.skuId,
      );
      const inThisCont = inThisEntry?.count ?? 0;
      const weightInThisContKg = inThisCont * unitWeightKg;

      const otherConts = result.containers
        .filter((c) => c.index !== activeContainer.index)
        .map((c) => {
          const match = c.skuSummary.find((s) => s.skuId === row.skuId);
          return match && match.count > 0
            ? {
                index: c.index,
                shortName: c.spec.shortName,
                count: match.count,
              }
            : null;
        })
        .filter(
          (x): x is { index: number; shortName: string; count: number } =>
            x !== null,
        );

      const inOtherConts = otherConts.reduce((sum, c) => sum + c.count, 0);
      const notInThisCont = Math.max(0, row.requestedQty - inThisCont);
      const weightNotInThisContKg = notInThisCont * unitWeightKg;

      return {
        ...row,
        unitWeightKg,
        inThisCont,
        weightInThisContKg,
        otherConts,
        inOtherConts,
        notInThisCont,
        weightNotInThisContKg,
      };
    });

    const inCont = rows.filter((r) => r.inThisCont > 0);
    const notInCont = rows.filter((r) => r.notInThisCont > 0);

    return {
      inCont,
      notInCont,
      totalInCont: inCont.reduce((s, r) => s + r.inThisCont, 0),
      totalNotInCont: notInCont.reduce((s, r) => s + r.notInThisCont, 0),
      totalOtherConts: notInCont.reduce((s, r) => s + r.inOtherConts, 0),
      totalUnplaced: notInCont.reduce((s, r) => s + r.unplacedQty, 0),
    };
  }, [result, activeContainer, items]);

  const effectiveShipmentMode: ShipmentLoadMode =
    cargoMode === "charcoal" ? "fcl" : shipmentMode;

  const lclSummary = useMemo(() => calculateLclSummary(items), [items]);

  return (
    <div className="space-y-4 pb-12 sm:space-y-5 sm:pb-14">
      {/* Compact Header Row */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <h1 className="text-xl font-extrabold tracking-tight text-[#0d1b2a] sm:text-3xl">
          Xếp hàng vô container
        </h1>

        <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
          {/* Cargo Mode Segmented Toggle */}
          <div className="inline-flex flex-1 rounded-full border border-[#d6cfc2] bg-white p-0.5 sm:flex-initial">
            <button
              type="button"
              onClick={() => {
                setCargoMode("charcoal");
                setShipmentMode("fcl");
              }}
              className={`flex-1 rounded-full px-3 py-1.5 text-xs font-bold transition sm:flex-initial sm:py-1 ${
                cargoMode === "charcoal"
                  ? "bg-[#217d3d] text-white"
                  : "text-slate-600 hover:text-[#0d1b2a]"
              }`}
            >
              Hàng than
            </button>
            <button
              type="button"
              onClick={() => setCargoMode("standard")}
              className={`flex-1 rounded-full px-3 py-1.5 text-xs font-bold transition sm:flex-initial sm:py-1 ${
                cargoMode === "standard"
                  ? "bg-[#0d1b2a] text-white"
                  : "text-slate-600 hover:text-[#0d1b2a]"
              }`}
            >
              Hàng thường
            </button>
          </div>

          {/* FCL / LCL Mode Toggle (Charcoal strictly locked to FCL) */}
          {cargoMode === "charcoal" ? (
            <span
              title="Hàng than xuất khẩu bắt buộc đi nguyên container (FCL)"
              className="inline-flex items-center gap-1 rounded-full border border-[#cbe3d4] bg-[#eef7f1] px-3 py-1.5 text-xs font-bold text-[#1f5c3a] sm:py-1"
            >
              FCL · Nguyên cont
            </span>
          ) : (
            <div className="inline-flex rounded-full border border-[#d6cfc2] bg-white p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setShipmentMode("fcl")}
                className={`rounded-full px-3 py-1.5 font-bold transition sm:py-1 ${
                  effectiveShipmentMode === "fcl"
                    ? "bg-[#217d3d] text-white"
                    : "text-slate-600 hover:text-[#0d1b2a]"
                }`}
              >
                FCL (Nguyên cont)
              </button>
              <button
                type="button"
                onClick={() => setShipmentMode("lcl")}
                className={`rounded-full px-3 py-1.5 font-bold transition sm:py-1 ${
                  effectiveShipmentMode === "lcl"
                    ? "bg-[#f26b1d] text-white"
                    : "text-slate-600 hover:text-[#0d1b2a]"
                }`}
              >
                LCL (Hàng lẻ / Ghép)
              </button>
            </div>
          )}

          {/* Unit Toggle */}
          <div className="inline-flex shrink-0 rounded-full border border-[#d6cfc2] bg-white p-0.5 text-xs">
            {(["mm", "cm"] as const).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => setUnit(u)}
                className={`rounded-full px-2.5 py-1.5 font-bold transition sm:py-1 ${
                  unit === u ? "bg-[#0d1b2a] text-white" : "text-slate-600"
                }`}
              >
                {u}
              </button>
            ))}
          </div>

          {isAuthed && result && (
            <button
              type="button"
              onClick={openSaveToContModal}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#217d3d] px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs transition hover:bg-[#1a6531]"
            >
              <Save className="h-3.5 w-3.5" />
              Lưu vào Hồ sơ CONT
            </button>
          )}
        </div>
      </div>

      {/* Authenticated Save 3D Plan to CONT Modal (Create New OR Attach to Existing) */}
      <Modal
        open={saveModalOpen}
        onClose={() => setSaveModalOpen(false)}
        title="Lưu phương án 3D vào Hồ sơ CONT"
        subtitle={
          result
            ? `Phương án hiện tại: ${result.containers.length} × ${result.containers[0]?.spec.shortName || "40' HC"} · ${fmtInt(result.totalPlacedBoxes)} kiện · ${fmt(result.totalWeightKg / 1000, 2)} tấn`
            : undefined
        }
      >
        <div className="space-y-3.5 text-xs">
          {/* Mode Switcher: Create New (Default) vs Existing */}
          <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-[#d6cfc2] bg-[#fffbf6] p-1">
            <button
              type="button"
              onClick={() => {
                setSaveContTab("create");
                setSaveContMsg(null);
              }}
              className={`rounded-md py-1.5 text-xs font-bold transition ${
                saveContTab === "create"
                  ? "bg-[#217d3d] text-white"
                  : "text-slate-600 hover:text-[#0d1b2a]"
              }`}
            >
              + Khởi tạo CONT mới
            </button>
            <button
              type="button"
              onClick={() => {
                setSaveContTab("existing");
                setSaveContMsg(null);
              }}
              className={`rounded-md py-1.5 text-xs font-bold transition ${
                saveContTab === "existing"
                  ? "bg-[#0d1b2a] text-white"
                  : "text-slate-600 hover:text-[#0d1b2a]"
              }`}
            >
              Gắn vào hồ sơ có sẵn ({activeShipments.length})
            </button>
          </div>

          {saveContMsg && (
            <div
              className={`rounded-lg border px-3 py-2.5 font-semibold ${
                saveContMsg.type === "ok"
                  ? "border-[#cbe3d4] bg-[#eef7f1] text-[#1f5c3a]"
                  : "border-red-200 bg-red-50 text-red-800"
              }`}
            >
              <div>{saveContMsg.text}</div>
              {saveContMsg.shipmentId && (
                <Link
                  href={`/admin/shipments/${saveContMsg.shipmentId}`}
                  className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[#217d3d] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#1a6531]"
                >
                  Mở hồ sơ {saveContMsg.code || "CONT"} ngay →
                </Link>
              )}
            </div>
          )}

          {saveContTab === "create" ? (
            <div className="space-y-3">
              <div>
                <label className="mb-1 block font-bold text-slate-600">
                  Tên khách hàng <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={newBuyerName}
                  onChange={(e) => setNewBuyerName(e.target.value)}
                  placeholder="VD: Al-Noor Trading (Dubai)"
                  className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm font-medium focus:border-[#217d3d] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block font-bold text-slate-600">
                    Cảng đi (POL)
                  </label>
                  <input
                    type="text"
                    value={newPolPort}
                    onChange={(e) => setNewPolPort(e.target.value)}
                    placeholder="HCM"
                    className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-600">
                    Cảng đến (POD)
                  </label>
                  <input
                    type="text"
                    value={newPodPort}
                    onChange={(e) => setNewPodPort(e.target.value)}
                    placeholder="VD: JEBEL ALI"
                    className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="rounded-lg border border-[#e9e2d5] bg-[#fffbf6] p-2.5 text-[11px] text-slate-600">
                Tự động sinh mã lô{" "}
                <strong>VA-{new Date().getFullYear()}-XXX</strong>, khởi tạo sẵn{" "}
                <strong>
                  {result?.containers.length || 1} ×{" "}
                  {result?.containers[0]?.spec.shortName || "40' HC"}
                </strong>
                , tỷ giá dự toán hôm nay, 17 dòng chi phí nội địa và sản lượng
                3D dự kiến.
              </div>
              <div className="flex justify-end gap-2 border-t border-[#e9e2d5] pt-3">
                <button
                  type="button"
                  onClick={() => setSaveModalOpen(false)}
                  className="rounded-full border border-[#d6cfc2] px-4 py-2 font-bold text-slate-600"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  disabled={savingToCont || newBuyerName.trim().length < 2}
                  onClick={handleSaveToCont}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#217d3d] px-5 py-2 font-bold text-white hover:bg-[#1a6531] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingToCont
                    ? "Đang khởi tạo..."
                    : "Khởi tạo & Lưu hồ sơ CONT"}
                </button>
              </div>
            </div>
          ) : activeShipments.length === 0 ? (
            <p className="py-3 text-center text-slate-500">
              Chưa có hồ sơ CONT nào. Hãy chuyển sang tab{" "}
              <strong>+ Khởi tạo CONT mới</strong> ở trên.
            </p>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="mb-1 block font-bold text-slate-600">
                  Chọn hồ sơ CONT có sẵn
                </label>
                <select
                  value={selectedShipmentId}
                  onChange={(e) => setSelectedShipmentId(e.target.value)}
                  className="w-full rounded-lg border border-[#d6cfc2] bg-white px-3 py-2 text-sm font-semibold"
                >
                  {activeShipments.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} · {s.buyerName}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={syncPlannedItems}
                  onChange={(e) => setSyncPlannedItems(e.target.checked)}
                  className="h-4 w-4 accent-[#217d3d]"
                />
                Đồng bộ số lượng Dự kiến (3D) vào Tab 4 (giữ nguyên số Thực đóng
                nếu đã nhập)
              </label>

              <div className="flex justify-end gap-2 border-t border-[#e9e2d5] pt-3">
                <button
                  type="button"
                  onClick={() => setSaveModalOpen(false)}
                  className="rounded-full border border-[#d6cfc2] px-4 py-2 font-bold text-slate-600"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  disabled={savingToCont || !selectedShipmentId}
                  onClick={handleSaveToCont}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#217d3d] px-5 py-2 font-bold text-white hover:bg-[#1a6531] disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingToCont ? "Đang lưu..." : "Cập nhật phương án 3D"}
                </button>
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* LCL Consolidation Summary Card (shown when Hàng thường + LCL) */}
      {effectiveShipmentMode === "lcl" && (
        <section className="space-y-3 rounded-xl border-2 border-[#f26b1d]/40 bg-orange-50/50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="inline-block rounded-full bg-[#f26b1d] px-2.5 py-0.5 text-[11px] font-bold text-white">
                LCL · HÀNG LẺ / GHÉP CONTAINER
              </span>
              <h2 className="mt-1 text-base font-extrabold text-[#0d1b2a]">
                Tóm tắt thể tích &amp; cước ghép hàng lẻ (W/M)
              </h2>
            </div>
            {lclSummary.recommendSwitchToFcl20 && (
              <button
                type="button"
                onClick={() => setShipmentMode("fcl")}
                className="rounded-full bg-[#217d3d] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#1a6531]"
              >
                Chuyển sang FCL 20&apos; →
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-lg border border-[#e9e2d5] bg-white p-3">
              <div className="text-[11px] font-semibold text-slate-500">
                Tổng số kiện
              </div>
              <div className="mt-0.5 font-mono text-lg font-extrabold text-[#0d1b2a]">
                {fmtInt(lclSummary.totalPackages)}
              </div>
            </div>
            <div className="rounded-lg border border-[#e9e2d5] bg-white p-3">
              <div className="text-[11px] font-semibold text-slate-500">
                Tổng thể tích (CBM)
              </div>
              <div className="mt-0.5 font-mono text-lg font-extrabold text-[#217d3d]">
                {fmt(lclSummary.totalVolumeCbm, 2)} m³
              </div>
            </div>
            <div className="rounded-lg border border-[#e9e2d5] bg-white p-3">
              <div className="text-[11px] font-semibold text-slate-500">
                Tổng trọng lượng
              </div>
              <div className="mt-0.5 font-mono text-lg font-extrabold text-[#0d1b2a]">
                {fmt(lclSummary.totalGrossWeightMt, 2)} MT
              </div>
              <div className="text-[11px] text-slate-500">
                {fmtInt(lclSummary.totalGrossWeightKg)} kg
              </div>
            </div>
            <div className="rounded-lg border-2 border-[#f26b1d] bg-white p-3">
              <div className="text-[11px] font-bold text-[#b84d0f]">
                Cước tính theo W/M ({lclSummary.billingBasis})
              </div>
              <div className="mt-0.5 font-mono text-lg font-extrabold text-[#0d1b2a]">
                {fmt(lclSummary.chargeableWm, 2)} W/M
              </div>
              <div className="text-[11px] text-slate-500">
                ~{fmt(lclSummary.estimated20FtFillPct, 0)}% cont 20&apos;
              </div>
            </div>
          </div>

          <div
            className={`rounded-lg px-3 py-2 text-xs font-semibold ${
              lclSummary.recommendSwitchToFcl20
                ? "border border-amber-300 bg-amber-50 text-amber-950"
                : "border border-[#cbe3d4] bg-white text-slate-700"
            }`}
          >
            {lclSummary.advisoryMessage}
          </div>
        </section>
      )}

      {/* SECTION 1: RESPONSIVE INPUT WORKBENCH (CARDS ON MOBILE, EXCEL TABLE ON DESKTOP) */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          runCalculation();
        }}
        className="space-y-3.5 rounded-xl border border-[#e9e2d5] bg-white p-3.5 shadow-2xs sm:space-y-4 sm:p-5"
      >
        {/* Presets Bar (scrollable on mobile) */}
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
            <span className="shrink-0 text-xs font-semibold text-slate-500">
              Thêm nhanh:
            </span>
            {VIETARGO_CHARCOAL_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => handleAddPreset(p)}
                className="shrink-0 rounded-full border border-[#cbe3d4] bg-[#eef7f1] px-2.5 py-1.5 text-xs font-semibold text-[#1f5c3a] transition hover:bg-[#217d3d] hover:text-white sm:py-1"
              >
                + {p.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleAddSku}
            className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-full border border-[#0d1b2a] bg-white px-3.5 py-1.5 text-xs font-bold text-[#0d1b2a] hover:bg-stone-50 sm:min-h-0 sm:py-1"
          >
            <Plus className="h-3.5 w-3.5" /> Thêm dòng
          </button>
        </div>

        {/* MOBILE SKU CARDS (< md) */}
        <div className="space-y-3 md:hidden">
          {items.map((item) => (
            <div
              key={item.id}
              style={skuCardStyle(item.color)}
              className="space-y-2.5 rounded-xl border p-3 shadow-2xs"
            >
              {/* Card Top: Color + Name + Type + Delete */}
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Chọn màu hàng"
                  value={item.color.startsWith("#") ? item.color : "#2563eb"}
                  onChange={(e) =>
                    updateSku(item.id, { color: e.target.value })
                  }
                  className="h-7 w-7 shrink-0 cursor-pointer rounded border border-white/80 bg-transparent p-0 shadow-2xs"
                />
                <input
                  type="text"
                  value={item.name}
                  onChange={(e) => updateSku(item.id, { name: e.target.value })}
                  placeholder="Tên hàng"
                  className="min-w-0 flex-1 rounded-lg border border-[#d6cfc2] bg-white px-2.5 py-2 text-base font-bold text-[#0d1b2a] focus:border-[#217d3d] focus:outline-none"
                />
                <select
                  value={item.cargoType ?? "carton"}
                  onChange={(e) => {
                    const nextType = e.target.value as CargoType;
                    updateSku(item.id, {
                      cargoType: nextType,
                      compressionPct:
                        nextType === "bag" ? item.compressionPct || 8 : 0,
                      bulgeMm: nextType === "bag" ? item.bulgeMm || 15 : 0,
                    });
                  }}
                  className="rounded-lg border border-[#d6cfc2] bg-white px-2.5 py-2 text-sm font-bold text-[#0d1b2a]"
                >
                  <option value="carton">Thùng</option>
                  <option value="bag">Bao</option>
                </select>
                <button
                  type="button"
                  onClick={() => handleRemoveSku(item.id)}
                  disabled={items.length <= 1}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-transparent text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                  title="Xoá dòng"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              {/* Dimensions 3-col */}
              <div className="grid grid-cols-3 gap-2">
                <label className="block">
                  <span className="mb-0.5 block text-[11px] font-semibold text-slate-500">
                    Dài ({unit})
                  </span>
                  <CleanNumberInput
                    allowDecimal={unit === "cm"}
                    min={1}
                    value={toDisplayDim(item.lengthMm)}
                    onChange={(val) =>
                      updateSku(item.id, {
                        lengthMm: fromDisplayDim(String(val)),
                      })
                    }
                    className="w-full rounded-lg border border-[#d6cfc2] bg-white px-2.5 py-2 text-base font-medium text-[#0d1b2a]"
                  />
                </label>
                <label className="block">
                  <span className="mb-0.5 block text-[11px] font-semibold text-slate-500">
                    Rộng ({unit})
                  </span>
                  <CleanNumberInput
                    allowDecimal={unit === "cm"}
                    min={1}
                    value={toDisplayDim(item.widthMm)}
                    onChange={(val) =>
                      updateSku(item.id, {
                        widthMm: fromDisplayDim(String(val)),
                      })
                    }
                    className="w-full rounded-lg border border-[#d6cfc2] bg-white px-2.5 py-2 text-base font-medium text-[#0d1b2a]"
                  />
                </label>
                <label className="block">
                  <span className="mb-0.5 block text-[11px] font-semibold text-slate-500">
                    Cao ({unit})
                  </span>
                  <CleanNumberInput
                    allowDecimal={unit === "cm"}
                    min={1}
                    value={toDisplayDim(item.heightMm)}
                    onChange={(val) =>
                      updateSku(item.id, {
                        heightMm: fromDisplayDim(String(val)),
                      })
                    }
                    className="w-full rounded-lg border border-[#d6cfc2] bg-white px-2.5 py-2 text-base font-medium text-[#0d1b2a]"
                  />
                </label>
              </div>

              {/* Quantity & Weight 2-col */}
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="mb-0.5 block text-[11px] font-semibold text-slate-500">
                    Số lượng
                  </span>
                  <CleanNumberInput
                    min={0}
                    value={item.quantity}
                    onChange={(val) => updateSku(item.id, { quantity: val })}
                    className="w-full rounded-lg border border-[#217d3d]/50 bg-white px-2.5 py-2 text-base font-extrabold text-[#0d1b2a]"
                  />
                </label>
                <label className="block">
                  <span className="mb-0.5 block text-[11px] font-semibold text-slate-500">
                    Kg / đơn vị
                  </span>
                  <CleanNumberInput
                    allowDecimal
                    min={0}
                    value={item.weightKg}
                    onChange={(val) => updateSku(item.id, { weightKg: val })}
                    className="w-full rounded-lg border border-[#d6cfc2] bg-white px-2.5 py-2 text-base font-medium text-[#0d1b2a]"
                  />
                </label>
              </div>

              {/* Orientation & Max Stack */}
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="mb-0.5 block text-[11px] font-semibold text-slate-500">
                    Cách đặt
                  </span>
                  <select
                    value={item.orientation}
                    onChange={(e) =>
                      updateSku(item.id, {
                        orientation: e.target.value as OrientationMode,
                      })
                    }
                    className="w-full rounded-lg border border-[#d6cfc2] bg-white px-2 py-2 text-sm text-[#0d1b2a]"
                  >
                    <option value="rotatable">Xoay lật tự do</option>
                    <option value="upright">Đứng thẳng</option>
                    <option value="fixed">Cố định</option>
                  </select>
                </label>
                <label className="block">
                  <span className="mb-0.5 block text-[11px] font-semibold text-slate-500">
                    Chồng tối đa
                  </span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    placeholder="Không giới hạn"
                    value={item.maxStack || ""}
                    onChange={(e) =>
                      updateSku(item.id, {
                        maxStack: Math.max(
                          0,
                          parseInt(e.target.value || "0", 10),
                        ),
                      })
                    }
                    className="w-full rounded-lg border border-[#d6cfc2] bg-white px-2.5 py-2 text-sm text-[#0d1b2a]"
                  />
                </label>
              </div>

              {splitStrategy === "first-full-mix" && (
                <label className="block">
                  <span className="mb-0.5 block text-[11px] font-semibold text-amber-800">
                    SL ưu tiên Cont đầu
                  </span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    placeholder="—"
                    value={item.firstContainerQty || ""}
                    onChange={(e) =>
                      updateSku(item.id, {
                        firstContainerQty: Math.max(
                          0,
                          parseInt(e.target.value || "0", 10),
                        ),
                      })
                    }
                    className="w-full rounded-lg border border-amber-300 bg-white px-2.5 py-2 text-sm"
                  />
                </label>
              )}

              {item.cargoType === "bag" && (
                <div className="grid grid-cols-2 gap-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-950">
                  <label className="block">
                    <span className="mb-0.5 block text-[11px] font-semibold">
                      Nén cao (%)
                    </span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={30}
                      value={item.compressionPct ?? 0}
                      onChange={(e) =>
                        updateSku(item.id, {
                          compressionPct: Math.min(
                            30,
                            Math.max(0, Number(e.target.value || 0)),
                          ),
                        })
                      }
                      className="w-full rounded border border-amber-300 bg-white px-2 py-1.5 font-semibold"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-0.5 block text-[11px] font-semibold">
                      Phình ngang (mm)
                    </span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={80}
                      value={item.bulgeMm ?? 0}
                      onChange={(e) =>
                        updateSku(item.id, {
                          bulgeMm: Math.min(
                            80,
                            Math.max(0, Number(e.target.value || 0)),
                          ),
                        })
                      }
                      className="w-full rounded border border-amber-300 bg-white px-2 py-1.5 font-semibold"
                    />
                  </label>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* DESKTOP EXCEL-STYLE SKU TABLE (md+) */}
        <div className="hidden overflow-x-auto md:block">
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
                  <tr
                    style={skuRowStyle(item.color)}
                    className="align-middle transition-colors"
                  >
                    <td className="px-2.5 py-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          aria-label="Chọn màu hàng"
                          value={
                            item.color.startsWith("#") ? item.color : "#2563eb"
                          }
                          onChange={(e) =>
                            updateSku(item.id, { color: e.target.value })
                          }
                          className="h-6 w-6 shrink-0 cursor-pointer rounded border border-white/80 bg-transparent p-0"
                        />
                        <input
                          type="text"
                          value={item.name}
                          onChange={(e) =>
                            updateSku(item.id, { name: e.target.value })
                          }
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
                            compressionPct:
                              nextType === "bag" ? item.compressionPct || 8 : 0,
                            bulgeMm:
                              nextType === "bag" ? item.bulgeMm || 15 : 0,
                          });
                        }}
                        className="rounded border border-[#d6cfc2] bg-white px-2 py-1 text-xs font-bold"
                      >
                        <option value="carton">Thùng</option>
                        <option value="bag">Bao</option>
                      </select>
                    </td>
                    <td className="px-1.5 py-2">
                      <CleanNumberInput
                        allowDecimal={unit === "cm"}
                        min={1}
                        value={toDisplayDim(item.lengthMm)}
                        onChange={(val) =>
                          updateSku(item.id, {
                            lengthMm: fromDisplayDim(String(val)),
                          })
                        }
                        className="w-16 rounded border border-[#d6cfc2] bg-white px-2 py-1 text-sm"
                      />
                    </td>
                    <td className="px-1.5 py-2">
                      <CleanNumberInput
                        allowDecimal={unit === "cm"}
                        min={1}
                        value={toDisplayDim(item.widthMm)}
                        onChange={(val) =>
                          updateSku(item.id, {
                            widthMm: fromDisplayDim(String(val)),
                          })
                        }
                        className="w-16 rounded border border-[#d6cfc2] bg-white px-2 py-1 text-sm"
                      />
                    </td>
                    <td className="px-1.5 py-2">
                      <CleanNumberInput
                        allowDecimal={unit === "cm"}
                        min={1}
                        value={toDisplayDim(item.heightMm)}
                        onChange={(val) =>
                          updateSku(item.id, {
                            heightMm: fromDisplayDim(String(val)),
                          })
                        }
                        className="w-16 rounded border border-[#d6cfc2] bg-white px-2 py-1 text-sm"
                      />
                    </td>
                    <td className="px-1.5 py-2">
                      <CleanNumberInput
                        min={0}
                        value={item.quantity}
                        onChange={(val) =>
                          updateSku(item.id, { quantity: val })
                        }
                        className="w-20 rounded border border-[#d6cfc2] bg-white px-2 py-1 text-sm font-bold text-[#0d1b2a]"
                      />
                    </td>
                    <td className="px-1.5 py-2">
                      <CleanNumberInput
                        allowDecimal
                        min={0}
                        value={item.weightKg}
                        onChange={(val) =>
                          updateSku(item.id, { weightKg: val })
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
                        <option value="rotatable">Xoay lật tự do</option>
                        <option value="upright">Đứng thẳng</option>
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
                            maxStack: Math.max(
                              0,
                              parseInt(e.target.value || "0", 10),
                            ),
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
                                parseInt(e.target.value || "0", 10),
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
                      <td
                        colSpan={splitStrategy === "first-full-mix" ? 11 : 10}
                        className="px-3 py-1.5"
                      >
                        <div className="flex flex-wrap items-center gap-4 text-[11px] text-amber-950">
                          <span className="font-bold">
                            Thông số bao (xếp phía ngoài):
                          </span>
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
                                    Math.max(0, Number(e.target.value || 0)),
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
                                    Math.max(0, Number(e.target.value || 0)),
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

        {/* Bottom Control Bar: Container Selector + Advanced Toggle + Calculate */}
        <div className="flex flex-col gap-3 border-t border-[#e9e2d5] pt-3.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as "auto" | "manual")}
              className="min-h-[36px] rounded-lg border border-[#d6cfc2] bg-[#fffbf6] px-2.5 py-1.5 text-xs font-bold text-[#0d1b2a]"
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
                      className={`min-h-[36px] rounded-full px-3 py-1 text-xs font-bold transition sm:min-h-0 ${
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
              <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
                {CONTAINER_ORDER.map((typeId) => (
                  <label
                    key={typeId}
                    className="inline-flex items-center justify-between gap-1.5 rounded-lg border border-[#e9e2d5] bg-[#fffbf6] px-2.5 py-1.5 text-xs font-semibold sm:border-0 sm:bg-transparent sm:p-0"
                  >
                    <span>{CONTAINER_SPECS[typeId].shortName}:</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={20}
                      value={manualCounts[typeId]}
                      onChange={(e) =>
                        setManualCounts((prev) => ({
                          ...prev,
                          [typeId]: Math.max(
                            0,
                            parseInt(e.target.value || "0", 10),
                          ),
                        }))
                      }
                      className="w-14 rounded border border-[#d6cfc2] bg-white px-1.5 py-1 text-center font-bold"
                    />
                  </label>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className={`inline-flex min-h-[36px] items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold transition sm:min-h-0 ${
                showAdvanced
                  ? "border-[#217d3d] bg-[#eef7f1] text-[#217d3d]"
                  : "border-[#d6cfc2] bg-white text-slate-600 hover:bg-stone-50"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" /> Nâng cao
            </button>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between lg:justify-end">
            <div className="text-xs font-bold text-slate-700">
              Tổng: {fmtInt(liveTotals.qty)} đơn vị · {fmtInt(liveTotals.kg)} kg
              · {fmt(liveTotals.volM3, 1)} m³
            </div>
            <button
              type="submit"
              disabled={isCalculating}
              className={`relative inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#f26b1d] px-6 py-3 text-sm font-extrabold text-white shadow-xs transition hover:bg-[#d95b14] disabled:opacity-60 sm:w-auto sm:py-2 ${
                isDirty && !isCalculating
                  ? "ring-2 ring-[#f26b1d]/40 ring-offset-2"
                  : ""
              }`}
            >
              {isDirty && !isCalculating && (
                <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
              )}
              {isCalculating
                ? "Đang tính..."
                : isDirty
                  ? "Tính lại"
                  : "Tính xếp hàng"}
            </button>
          </div>
        </div>

        {/* Collapsible Advanced Drawer */}
        {showAdvanced && (
          <div className="grid gap-3 rounded-lg border border-[#e9e2d5] bg-[#fffbf6] p-4 text-xs sm:grid-cols-3 lg:grid-cols-6">
            <div>
              <label className="mb-1 block font-semibold text-slate-600">
                Chia nhiều cont
              </label>
              <select
                value={splitStrategy}
                onChange={(e) =>
                  setSplitStrategy(e.target.value as SplitStrategy)
                }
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
              <label className="mb-1 block text-slate-600">
                Khe ngang (mm)
              </label>
              <input
                type="number"
                min={0}
                value={gapMm}
                onChange={(e) => setGapMm(Math.max(0, Number(e.target.value)))}
                className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1.5"
              />
            </div>
            <div>
              <label className="mb-1 block text-slate-600">
                Khe chồng (mm)
              </label>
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
                onChange={(e) =>
                  setDoorClearanceMm(Math.max(0, Number(e.target.value)))
                }
                className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1.5"
              />
            </div>
            <div>
              <label className="mb-1 block text-slate-600">
                Ngưỡng lấp (%)
              </label>
              <input
                type="number"
                min={50}
                max={100}
                value={safeFillPct}
                onChange={(e) =>
                  setSafeFillPct(
                    Math.min(100, Math.max(50, Number(e.target.value))),
                  )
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
                  onChange={(e) =>
                    setNylonDeductHMm(Math.max(0, Number(e.target.value)))
                  }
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
                      onChange={(e) =>
                        setNylonDeductLMm(Math.max(0, Number(e.target.value)))
                      }
                      className="w-14 rounded border border-[#d6cfc2] bg-white px-1.5 py-0.5"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1">
                    Trừ rộng:
                    <input
                      type="number"
                      min={0}
                      value={nylonDeductWMm}
                      onChange={(e) =>
                        setNylonDeductWMm(Math.max(0, Number(e.target.value)))
                      }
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
                  onChange={(e) =>
                    setGlobalMaxStack(Math.max(0, Number(e.target.value)))
                  }
                  className="w-14 rounded border border-[#d6cfc2] bg-white px-1.5 py-0.5"
                />
              </label>
            </div>
          </div>
        )}
      </form>

      {/* SECTION 2: COMPACT VERDICT + CONTAINER SWITCHER + 4-TAB RESULT WORKSPACE */}
      {result && (
        <div className="space-y-4">
          {/* Compact Verdict Strip */}
          <section
            className={`rounded-xl border-2 p-3.5 sm:p-4 ${
              result.allPlaced
                ? "border-[#217d3d] bg-[#eef7f1]"
                : "border-red-600 bg-red-50"
            }`}
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-extrabold text-[#0d1b2a] sm:text-xl">
                  {result.allPlaced
                    ? `Vào đủ ${fmtInt(result.totalPlacedBoxes)} đơn vị · Cần ${containerSummaryText}`
                    : `Chưa vào hết: xếp được ${fmtInt(result.totalPlacedBoxes)} / ${fmtInt(
                        result.totalRequestedBoxes,
                      )} đơn vị`}
                </h2>
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-xs sm:flex sm:flex-wrap sm:gap-2">
                <span className="rounded-md bg-white px-2.5 py-1.5 font-bold text-[#0d1b2a] shadow-2xs sm:px-3">
                  Lấp đầy:{" "}
                  <strong className="text-[#217d3d]">
                    {fmt(result.overallFillPct, 1)}%
                  </strong>
                </span>
                <span className="rounded-md bg-white px-2.5 py-1.5 font-bold text-[#0d1b2a] shadow-2xs sm:px-3">
                  Nặng:{" "}
                  <strong>{fmt(result.totalWeightKg / 1000, 2)} tấn</strong>
                </span>
                <span className="rounded-md bg-white px-2.5 py-1.5 font-bold text-[#0d1b2a] shadow-2xs sm:px-3">
                  Hàng: <strong>{fmt(result.totalCargoVolumeM3, 2)} m³</strong>
                </span>
                <span className="rounded-md bg-white px-2.5 py-1.5 font-bold text-[#0d1b2a] shadow-2xs sm:px-3">
                  Trống: <strong>{fmt(result.totalEmptyVolumeM3, 2)} m³</strong>
                </span>
              </div>
            </div>
          </section>

          {/* Prominent Container Switcher Strip (when >= 2 containers) */}
          {result.containers.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {result.containers.map((c, idx) => {
                const isActive = idx === activeContainerIdx;
                const remainingPayloadT = Math.max(
                  0,
                  (c.spec.maxPayloadKg - c.totalWeightKg) / 1000,
                );
                return (
                  <button
                    key={c.index}
                    type="button"
                    onClick={() =>
                      startTransition(() => setActiveContainerIdx(idx))
                    }
                    className={`shrink-0 rounded-xl border px-3.5 py-2 text-left transition ${
                      isActive
                        ? "border-[#0d1b2a] bg-[#0d1b2a] text-white shadow-xs"
                        : "border-[#d6cfc2] bg-white text-[#0d1b2a] hover:bg-stone-50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold">
                        Cont {c.index} · {c.spec.shortName}
                      </span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                          isActive
                            ? "bg-white/15 text-emerald-300"
                            : "bg-[#eef7f1] text-[#217d3d]"
                        }`}
                      >
                        {fmt(c.fillPct, 0)}%
                      </span>
                    </div>
                    <div
                      className={`mt-0.5 text-[11px] font-medium ${
                        isActive ? "text-stone-200" : "text-slate-600"
                      }`}
                    >
                      Chứa: {fmtInt(c.totalBoxes)} đv ·{" "}
                      {fmt(c.totalWeightKg / 1000, 1)}t
                    </div>
                    <div
                      className={`text-[10px] ${
                        isActive ? "text-amber-300" : "text-amber-700"
                      }`}
                    >
                      Còn trống: {fmt(c.emptyVolumeM3, 1)} m³ · dư tải{" "}
                      {fmt(remainingPayloadT, 1)}t
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* 4 Clean Result Tabs (horizontal scroll on mobile) */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(
              [
                ["3d", "Mô phỏng 3D & Chi tiết", Eye],
                [
                  "warnings",
                  `Cảnh báo (${result.warnings.length})`,
                  AlertTriangle,
                ],
                ["2d", "Bản vẽ 2D & Phiếu xếp", Ruler],
                ["sales", "Thêm hàng & So cont", PackagePlus],
              ] as [
                ResultTab,
                string,
                React.ComponentType<{ className?: string }>,
              ][]
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => startTransition(() => setResultTab(id))}
                className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition sm:px-4 ${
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

          {/* TAB 1: 3D VIEWER + PER-CONTAINER BREAKDOWN ("TRONG CONT X" VS "CHƯA VÀO CONT X") */}
          {resultTab === "3d" && activeContainer && (
            <div className="space-y-4 sm:space-y-5">
              <section className="rounded-xl border border-[#e9e2d5] bg-white p-3.5 sm:p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#0d1b2a]">
                      Cont {activeContainer.index} ·{" "}
                      {activeContainer.spec.shortName}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Lòng {fmtInt(activeContainer.spec.innerL)} ×{" "}
                      {fmtInt(activeContainer.spec.innerW)} ×{" "}
                      {fmtInt(activeContainer.spec.innerH)} mm · Tải tối đa{" "}
                      {fmt(activeContainer.spec.maxPayloadKg / 1000, 1)} tấn
                    </p>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {result.computeMs} ms
                  </span>
                </div>

                {/* 4-KPI Per-Container Strip: Contains vs Remaining Capacity vs Overflow */}
                <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <div className="rounded-lg border border-[#cbe3d4] bg-[#eef7f1]/70 px-3 py-2">
                    <div className="text-[11px] font-semibold text-slate-600">
                      Đang chứa (Cont {activeContainer.index})
                    </div>
                    <div className="text-sm font-extrabold text-[#217d3d]">
                      {fmtInt(activeContainer.totalBoxes)} đv
                    </div>
                    <div className="text-[11px] text-slate-600">
                      {fmt(activeContainer.totalWeightKg / 1000, 2)} tấn ·{" "}
                      {fmt(activeContainer.fillPct, 1)}%
                    </div>
                  </div>

                  <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2">
                    <div className="text-[11px] font-semibold text-slate-600">
                      Thể tích còn thừa
                    </div>
                    <div className="text-sm font-extrabold text-amber-800">
                      {fmt(activeContainer.emptyVolumeM3, 2)} m³
                    </div>
                    <div className="text-[11px] text-slate-600">
                      Trống {fmt(Math.max(0, 100 - activeContainer.fillPct), 1)}
                      % lòng cont
                    </div>
                  </div>

                  <div className="rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2">
                    <div className="text-[11px] font-semibold text-slate-600">
                      Tải trọng còn dư
                    </div>
                    <div className="text-sm font-extrabold text-sky-800">
                      {fmt(
                        Math.max(
                          0,
                          (activeContainer.spec.maxPayloadKg -
                            activeContainer.totalWeightKg) /
                            1000,
                        ),
                        2,
                      )}{" "}
                      tấn
                    </div>
                    <div className="text-[11px] text-slate-600">
                      Còn hở cửa {fmtInt(activeContainer.doorGapMm)} mm
                    </div>
                  </div>

                  <div
                    className={`rounded-lg border px-3 py-2 ${
                      activeContainerBreakdown.totalUnplaced > 0
                        ? "border-red-200 bg-red-50/70"
                        : activeContainerBreakdown.totalNotInCont > 0
                          ? "border-orange-200 bg-orange-50/70"
                          : "border-stone-200 bg-stone-50"
                    }`}
                  >
                    <div className="text-[11px] font-semibold text-slate-600">
                      Hàng thừa ngoài Cont {activeContainer.index}
                    </div>
                    <div
                      className={`text-sm font-extrabold ${
                        activeContainerBreakdown.totalUnplaced > 0
                          ? "text-red-700"
                          : activeContainerBreakdown.totalNotInCont > 0
                            ? "text-orange-800"
                            : "text-slate-500"
                      }`}
                    >
                      {fmtInt(activeContainerBreakdown.totalNotInCont)} đv
                    </div>
                    <div className="text-[11px] text-slate-600">
                      {activeContainerBreakdown.totalNotInCont === 0
                        ? "Không thừa hàng"
                        : `${
                            activeContainerBreakdown.totalOtherConts > 0
                              ? `${fmtInt(activeContainerBreakdown.totalOtherConts)} ở cont khác`
                              : ""
                          }${
                            activeContainerBreakdown.totalOtherConts > 0 &&
                            activeContainerBreakdown.totalUnplaced > 0
                              ? " · "
                              : ""
                          }${
                            activeContainerBreakdown.totalUnplaced > 0
                              ? `${fmtInt(activeContainerBreakdown.totalUnplaced)} chưa xếp`
                              : ""
                          }`}
                    </div>
                  </div>
                </div>

                <TouchSafe3DWrapper unlockLabel="Chạm để xoay 3D Container">
                  <Container3DViewer container={activeContainer} />
                </TouchSafe3DWrapper>
              </section>

              {/* PER-CONTAINER BREAKDOWN: WHAT IS INSIDE CONT X vs WHAT DID NOT FIT IN CONT X */}
              <section className="space-y-4 rounded-xl border border-[#e9e2d5] bg-white p-3.5 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e9e2d5] pb-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#0d1b2a] sm:text-base">
                      Hàng trong Cont {activeContainer.index} (
                      {activeContainer.spec.shortName})
                    </h3>
                    <p className="text-xs text-slate-500">
                      Đã vào:{" "}
                      <strong className="text-[#217d3d]">
                        {fmtInt(activeContainerBreakdown.totalInCont)} đơn vị
                      </strong>{" "}
                      ({fmt(activeContainer.totalWeightKg / 1000, 2)} tấn)
                      {activeContainerBreakdown.totalNotInCont > 0 && (
                        <>
                          {" "}
                          · Ngoài cont này:{" "}
                          <strong
                            className={
                              activeContainerBreakdown.totalUnplaced > 0
                                ? "text-red-600"
                                : "text-amber-700"
                            }
                          >
                            {fmtInt(activeContainerBreakdown.totalNotInCont)}{" "}
                            đơn vị
                          </strong>
                        </>
                      )}
                    </p>
                  </div>
                  {activeContainerBreakdown.totalNotInCont === 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#eef7f1] px-3 py-1 text-xs font-bold text-[#217d3d]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Vào đủ 100% trong Cont {activeContainer.index}
                    </span>
                  )}
                </div>

                {/* PART A: ITEMS INSIDE THIS CONTAINER */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-extrabold uppercase tracking-wide text-[#217d3d]">
                      1. Đã vào Cont {activeContainer.index} (
                      {activeContainerBreakdown.inCont.length} mặt hàng ·{" "}
                      {fmtInt(activeContainerBreakdown.totalInCont)} đơn vị)
                    </h4>
                  </div>

                  {/* Mobile Cards (< md) */}
                  <div className="space-y-2 md:hidden">
                    {activeContainerBreakdown.inCont.map((row) => (
                      <div
                        key={row.skuId}
                        style={skuCardStyle(row.color)}
                        className="rounded-lg border p-3 text-xs shadow-2xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 font-bold text-[#0d1b2a]">
                            <span
                              className="h-3 w-3 shrink-0 rounded-xs"
                              style={{ backgroundColor: row.color }}
                            />
                            <span>{row.skuName}</span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                row.cargoType === "bag"
                                  ? "bg-amber-100 text-amber-900"
                                  : "bg-sky-100 text-sky-900"
                              }`}
                            >
                              {row.cargoType === "bag" ? "Bao" : "Thùng"}
                            </span>
                          </div>
                          <span className="shrink-0 font-extrabold text-[#217d3d]">
                            {fmtInt(row.inThisCont)} /{" "}
                            {fmtInt(row.requestedQty)}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                          <span className="font-mono">{row.dimsLabel}</span>
                          <span className="font-semibold text-[#0d1b2a]">
                            {fmtInt(row.weightInThisContKg)} kg
                          </span>
                        </div>
                        {(row.otherConts.length > 0 || row.unplacedQty > 0) && (
                          <div className="mt-2 flex flex-wrap gap-1.5 border-t border-[#cbe3d4]/70 pt-1.5 text-[11px]">
                            {row.otherConts.map((oc) => (
                              <button
                                key={oc.index}
                                type="button"
                                onClick={() =>
                                  setActiveContainerIdx(oc.index - 1)
                                }
                                className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-900"
                              >
                                Cont {oc.index}: {fmtInt(oc.count)}
                              </button>
                            ))}
                            {row.unplacedQty > 0 && (
                              <span className="rounded-full bg-red-100 px-2 py-0.5 font-bold text-red-700">
                                Chưa xếp: {fmtInt(row.unplacedQty)}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Desktop Table (md+) */}
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full border-collapse text-left text-xs sm:text-sm">
                      <thead>
                        <tr className="border-b border-[#e9e2d5] bg-[#fffbf6] text-xs font-semibold text-slate-600">
                          <th className="px-2.5 py-2">Tên hàng</th>
                          <th className="px-2.5 py-2">Loại</th>
                          <th className="px-2.5 py-2">Kích thước</th>
                          <th className="px-2.5 py-2 text-right">
                            SL trong Cont {activeContainer.index}
                          </th>
                          <th className="px-2.5 py-2 text-right">
                            Tổng yêu cầu
                          </th>
                          <th className="px-2.5 py-2 text-right">Khối lượng</th>
                          <th className="px-2.5 py-2">Phần còn lại</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100">
                        {activeContainerBreakdown.inCont.map((row) => (
                          <tr key={row.skuId} className="hover:bg-stone-50/50">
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
                            <td className="px-2.5 py-2 text-right font-extrabold text-[#217d3d]">
                              {fmtInt(row.inThisCont)}
                            </td>
                            <td className="px-2.5 py-2 text-right text-slate-600">
                              {fmtInt(row.requestedQty)}
                            </td>
                            <td className="px-2.5 py-2 text-right font-medium text-[#0d1b2a]">
                              {fmtInt(row.weightInThisContKg)} kg
                            </td>
                            <td className="px-2.5 py-2 text-xs">
                              {row.notInThisCont === 0 ? (
                                <span className="font-semibold text-[#217d3d]">
                                  Vào đủ
                                </span>
                              ) : (
                                <div className="flex flex-wrap gap-1">
                                  {row.otherConts.map((oc) => (
                                    <button
                                      key={oc.index}
                                      type="button"
                                      onClick={() =>
                                        setActiveContainerIdx(oc.index - 1)
                                      }
                                      className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-200"
                                    >
                                      Cont {oc.index}: {fmtInt(oc.count)}
                                    </button>
                                  ))}
                                  {row.unplacedQty > 0 && (
                                    <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700">
                                      Chưa xếp: {fmtInt(row.unplacedQty)}
                                    </span>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* PART B: ITEMS NOT IN THIS CONTAINER (OVERFLOWED TO OTHER CONTS OR UNPLACED) */}
                {activeContainerBreakdown.notInCont.length > 0 && (
                  <div className="space-y-2.5 border-t border-[#e9e2d5] pt-4">
                    <h4 className="text-xs font-extrabold uppercase tracking-wide text-amber-800">
                      2. Chưa vào Cont {activeContainer.index} (
                      {activeContainerBreakdown.notInCont.length} mặt hàng ·{" "}
                      {fmtInt(activeContainerBreakdown.totalNotInCont)} đơn vị)
                    </h4>

                    {/* Mobile Cards (< md) */}
                    <div className="space-y-2 md:hidden">
                      {activeContainerBreakdown.notInCont.map((row) => (
                        <div
                          key={row.skuId}
                          style={skuCardStyle(row.color)}
                          className="rounded-lg border p-3 text-xs shadow-2xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2 font-bold text-[#0d1b2a]">
                              <span
                                className="h-3 w-3 shrink-0 rounded-xs"
                                style={{ backgroundColor: row.color }}
                              />
                              <span>{row.skuName}</span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  row.cargoType === "bag"
                                    ? "bg-amber-100 text-amber-900"
                                    : "bg-sky-100 text-sky-900"
                                }`}
                              >
                                {row.cargoType === "bag" ? "Bao" : "Thùng"}
                              </span>
                            </div>
                            <span
                              className={`shrink-0 font-extrabold ${
                                row.unplacedQty > 0
                                  ? "text-red-700"
                                  : "text-amber-800"
                              }`}
                            >
                              {fmtInt(row.notInThisCont)} đv
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                            <span className="font-mono">{row.dimsLabel}</span>
                            <span>{fmtInt(row.weightNotInThisContKg)} kg</span>
                          </div>
                          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                            {row.otherConts.map((oc) => (
                              <button
                                key={oc.index}
                                type="button"
                                onClick={() =>
                                  setActiveContainerIdx(oc.index - 1)
                                }
                                className="rounded-full bg-amber-200/80 px-2.5 py-0.5 font-bold text-amber-950"
                              >
                                → Đã xếp Cont {oc.index}: {fmtInt(oc.count)}
                              </button>
                            ))}
                            {row.unplacedQty > 0 && (
                              <span className="rounded-full bg-red-100 px-2.5 py-0.5 font-bold text-red-700">
                                Chưa xếp được: {fmtInt(row.unplacedQty)}
                                {row.unplacedReason
                                  ? ` (${row.unplacedReason})`
                                  : ""}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Desktop Table (md+) */}
                    <div className="hidden overflow-x-auto md:block">
                      <table className="w-full border-collapse text-left text-xs sm:text-sm">
                        <thead>
                          <tr className="border-b border-[#e9e2d5] bg-[#fffbf6] text-xs font-semibold text-slate-600">
                            <th className="px-2.5 py-2">Tên hàng</th>
                            <th className="px-2.5 py-2">Loại</th>
                            <th className="px-2.5 py-2">Kích thước</th>
                            <th className="px-2.5 py-2 text-right">
                              Ngoài Cont {activeContainer.index}
                            </th>
                            <th className="px-2.5 py-2 text-right">
                              Khối lượng
                            </th>
                            <th className="px-2.5 py-2">Phân bổ / Lý do</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100">
                          {activeContainerBreakdown.notInCont.map((row) => (
                            <tr
                              key={row.skuId}
                              className={
                                row.unplacedQty > 0
                                  ? "bg-red-50/40"
                                  : "bg-amber-50/30"
                              }
                            >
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
                              <td
                                className={`px-2.5 py-2 text-right font-extrabold ${
                                  row.unplacedQty > 0
                                    ? "text-red-700"
                                    : "text-amber-800"
                                }`}
                              >
                                {fmtInt(row.notInThisCont)}
                              </td>
                              <td className="px-2.5 py-2 text-right text-slate-700">
                                {fmtInt(row.weightNotInThisContKg)} kg
                              </td>
                              <td className="px-2.5 py-2 text-xs">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {row.otherConts.map((oc) => (
                                    <button
                                      key={oc.index}
                                      type="button"
                                      onClick={() =>
                                        setActiveContainerIdx(oc.index - 1)
                                      }
                                      className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-950 hover:bg-amber-200"
                                    >
                                      → Cont {oc.index}: {fmtInt(oc.count)}
                                    </button>
                                  ))}
                                  {row.unplacedQty > 0 && (
                                    <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-bold text-red-700">
                                      Chưa xếp: {fmtInt(row.unplacedQty)}
                                      {row.unplacedReason
                                        ? ` · ${row.unplacedReason}`
                                        : ""}
                                    </span>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* PART C: MULTI-CONTAINER DISTRIBUTION MATRIX (when >= 2 containers) */}
                {result.containers.length > 1 && (
                  <div className="space-y-2 border-t border-[#e9e2d5] pt-4">
                    <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-600">
                      Tổng hợp phân bổ toàn đơn ({result.containers.length}{" "}
                      cont)
                    </h4>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[460px] border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-[#e9e2d5] bg-[#fffbf6] font-semibold text-slate-600">
                            <th className="px-2 py-2">Tên hàng</th>
                            <th className="px-2 py-2 text-right">Yêu cầu</th>
                            {result.containers.map((c, idx) => (
                              <th
                                key={c.index}
                                className={`cursor-pointer px-2 py-2 text-right ${
                                  idx === activeContainerIdx
                                    ? "bg-[#eef7f1] font-extrabold text-[#217d3d]"
                                    : ""
                                }`}
                                onClick={() => setActiveContainerIdx(idx)}
                              >
                                Cont {c.index}
                              </th>
                            ))}
                            <th className="px-2 py-2 text-right">Chưa xếp</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100">
                          {result.skuBreakdown.map((row) => (
                            <tr key={row.skuId}>
                              <td className="px-2 py-2 font-semibold text-[#0d1b2a]">
                                <span
                                  className="mr-1.5 inline-block h-2.5 w-2.5 rounded-xs align-middle"
                                  style={{ backgroundColor: row.color }}
                                />
                                {row.skuName}
                              </td>
                              <td className="px-2 py-2 text-right text-slate-600">
                                {fmtInt(row.requestedQty)}
                              </td>
                              {result.containers.map((c, idx) => {
                                const cnt =
                                  c.skuSummary.find(
                                    (s) => s.skuId === row.skuId,
                                  )?.count ?? 0;
                                return (
                                  <td
                                    key={c.index}
                                    className={`px-2 py-2 text-right ${
                                      idx === activeContainerIdx
                                        ? "bg-[#eef7f1]/60 font-extrabold text-[#217d3d]"
                                        : cnt > 0
                                          ? "font-semibold text-[#0d1b2a]"
                                          : "text-slate-300"
                                    }`}
                                  >
                                    {cnt > 0 ? fmtInt(cnt) : "—"}
                                  </td>
                                );
                              })}
                              <td className="px-2 py-2 text-right">
                                {row.unplacedQty > 0 ? (
                                  <span className="rounded-full bg-red-100 px-2 py-0.5 font-bold text-red-700">
                                    {fmtInt(row.unplacedQty)}
                                  </span>
                                ) : (
                                  <span className="text-slate-300">0</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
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
                <p className="text-sm text-[#217d3d]">
                  Không có cảnh báo rủi ro nào.
                </p>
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
                        <th className="px-2 py-2 text-right">
                          Cách vách trong
                        </th>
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
                          <td className="px-2 py-2 text-slate-600">
                            {b.orientationLabel}
                          </td>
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
                        {fmt(
                          result.containers[result.containers.length - 1]
                            .emptyVolumeM3,
                          2,
                        )}{" "}
                        m³, thêm được gì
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
                          <td className="py-1.5 pr-2 font-semibold">
                            {c.label}
                          </td>
                          <td className="px-2 py-1.5 text-right font-bold">
                            {c.count}
                          </td>
                          <td className="px-2 py-1.5 text-right">
                            {fmt(c.fillPct, 1)}%
                          </td>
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
                        <th className="px-2 py-1.5">
                          Lòng: Dài × Rộng × Cao (mm)
                        </th>
                        <th className="px-2 py-1.5">Cửa: Rộng × Cao (mm)</th>
                        <th className="py-1.5 pl-2 text-right">
                          Tải hàng (kg)
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {CONTAINER_ORDER.map((typeId) => {
                        const s = CONTAINER_SPECS[typeId];
                        return (
                          <tr key={typeId}>
                            <td className="py-1.5 pr-3 font-semibold">
                              {s.name}
                            </td>
                            <td className="px-2 py-1.5 font-mono text-xs">
                              {fmtInt(s.innerL)} × {fmtInt(s.innerW)} ×{" "}
                              {fmtInt(s.innerH)}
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
