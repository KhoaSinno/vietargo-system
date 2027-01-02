"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  DollarSign,
  FileSpreadsheet,
  Package,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { formatVnd as fmtVnd } from "@/lib/format";
import {
  ImageLightbox,
  type LightboxImageItem,
} from "@/components/ui/ImageLightbox";
import type { ContainerLoadingRowDto } from "./Tab4LoadingLog";
import type { GalleryPhotoItem } from "./MobilePhotoGallery";
import {
  calculateShipmentCosting,
  type ChargeBasisType,
  type CostGroupType,
  type CurrencyType,
  type FactoryCostInputRow,
  type LocalChargeInputRow,
  type PackagingCostInputRow,
} from "@/lib/costing";
import { ShipmentTab1Overview } from "./shipment/ShipmentTab1Overview";
import { ShipmentTab2FactoryCosts } from "./shipment/ShipmentTab2FactoryCosts";
import { ShipmentTab3LocalCharges } from "./shipment/ShipmentTab3LocalCharges";
import { ShipmentTab4Actuals } from "./shipment/ShipmentTab4Actuals";
import {
  SHIPMENT_STAGE_STYLES,
  type CatalogLists,
  type ContainerPhotoRow,
  type ContainerRow,
  type WorkspaceTab,
} from "./shipment/types";

export function ShipmentWorkspace({
  shipmentId,
  initialShipment,
  initialCanViewCosts,
  initialCatalog,
}: {
  shipmentId: string;
  initialShipment?: Record<string, unknown> | null;
  initialCanViewCosts?: boolean;
  initialCatalog?: CatalogLists;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<WorkspaceTab>("overview");
  const [loading, setLoading] = useState(!initialShipment);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lightboxState, setLightboxState] = useState<{
    images: LightboxImageItem[];
    index: number;
  } | null>(null);
  const didAutoSelectTabRef = useRef(false);

  const [canViewCosts, setCanViewCosts] = useState(
    Boolean(initialCanViewCosts),
  );
  const [catalog, setCatalog] = useState<CatalogLists>(
    initialCatalog ?? {
      suppliers: [],
      shippingLines: [],
      locations: [],
    },
  );

  // Header state
  const [code, setCode] = useState("");
  const [buyerName, setBuyerName] = useState("");
  const [stage, setStage] = useState("PLANNING");
  const [containerCount, setContainerCount] = useState(1);
  const [containerType, setContainerType] = useState("40HC");
  const [bookingNumber, setBookingNumber] = useState("");
  const [billOfLading, setBillOfLading] = useState("");
  const [shippingLineId, setShippingLineId] = useState("");
  const [forwarderAgent, setForwarderAgent] = useState("");
  const [polPort, setPolPort] = useState("HCM");
  const [podPort, setPodPort] = useState("");
  const [loadingLocationId, setLoadingLocationId] = useState("");
  const [etd, setEtd] = useState("");
  const [eta, setEta] = useState("");

  // Costing state (ADMIN/SUPER_ADMIN)
  const [estimatedFxRate, setEstimatedFxRate] = useState(26110);
  const [actualFxRate, setActualFxRate] = useState<string>("");
  const [hasPackagingCost, setHasPackagingCost] = useState(false);
  const [sellingIncoterm, setSellingIncoterm] = useState<"FOB" | "CFR" | "CIF">(
    "FOB",
  );
  const [sellingPriceUsd, setSellingPriceUsd] = useState<string>("");
  const [factoryCosts, setFactoryCosts] = useState<FactoryCostInputRow[]>([]);
  const [packagingCosts, setPackagingCosts] = useState<PackagingCostInputRow[]>(
    [],
  );
  const [packagingSkus, setPackagingSkus] = useState<
    {
      id: string;
      skuCode: string;
      name: string;
      balanceQty: number;
      defaultUnitPrice: string | number;
    }[]
  >([]);
  const [localCharges, setLocalCharges] = useState<LocalChargeInputRow[]>([]);

  // Stage 2 Actuals & 6 Photos
  const [containers, setContainers] = useState<ContainerRow[]>([]);

  const applyShipmentData = useCallback(
    (s: Record<string, unknown>, viewCosts: boolean) => {
      setCanViewCosts(viewCosts);
      setCode(String(s.code || ""));
      setBuyerName(String(s.buyerName || ""));
      setStage(String(s.stage || "PLANNING"));
      setContainerCount(Number(s.containerCount || 1));
      setContainerType(String(s.containerType || "40HC"));
      setBookingNumber(String(s.bookingNumber || ""));
      setBillOfLading(String(s.billOfLading || ""));
      setShippingLineId(String(s.shippingLineId || ""));
      setForwarderAgent(String(s.forwarderAgent || ""));
      setPolPort(String(s.polPort || "HCM"));
      setPodPort(String(s.podPort || ""));
      setLoadingLocationId(String(s.loadingLocationId || ""));
      setEtd(s.etd ? String(s.etd).slice(0, 10) : "");
      setEta(s.eta ? String(s.eta).slice(0, 10) : "");

      setEstimatedFxRate(Number(s.estimatedFxRate || 26110));
      setActualFxRate(s.actualFxRate ? String(Number(s.actualFxRate)) : "");
      setHasPackagingCost(Boolean(s.hasPackagingCost));
      setSellingIncoterm((s.sellingIncoterm as "FOB" | "CFR" | "CIF") || "FOB");
      setSellingPriceUsd(
        s.sellingPriceUsd ? String(Number(s.sellingPriceUsd)) : "",
      );

      setFactoryCosts(
        ((s.factoryCosts as Record<string, unknown>[]) || []).map((f) => ({
          supplierId: (f.supplierId as string) || null,
          productName: String(f.productName || ""),
          category: (f.category as string) || "",
          quantityKg: Number(f.quantityKg || 0),
          unitPrice: Number(f.unitPrice || 0),
          currency: (f.currency as CurrencyType) || "VND",
          taxMode: (f.taxMode as "PERCENT" | "FIXED_AMOUNT") || "PERCENT",
          manualTax: Number(f.manualTax || 0),
        })),
      );
      setPackagingCosts(
        ((s.packagingCosts as Record<string, unknown>[]) || []).map((p) => ({
          packagingSkuId: (p.packagingSkuId as string) || null,
          packagingType: String(p.packagingType || "Thùng carton"),
          quantity: Number(p.quantity || 0),
          unitPrice: Number(p.unitPrice || 0),
          currency: (p.currency as CurrencyType) || "VND",
          taxMode: (p.taxMode as "PERCENT" | "FIXED_AMOUNT") || "PERCENT",
          manualTax: Number(p.manualTax || 0),
        })),
      );
      setLocalCharges(
        ((s.localCharges as Record<string, unknown>[]) || []).map((c) => ({
          sortOrder: Number(c.sortOrder || 1),
          chargeName: String(c.chargeName || ""),
          costGroup: (c.costGroup as CostGroupType) || "LOCAL_FOB",
          chargeBasis: (c.chargeBasis as ChargeBasisType) || "PER_CONTAINER",
          unitLabel: String(c.unitLabel || "Cont"),
          quantity: Number(c.quantity || 1),
          rateAmount: Number(c.rateAmount || 0),
          currency: (c.currency as CurrencyType) || "VND",
          taxMode: (c.taxMode as "PERCENT" | "FIXED_AMOUNT") || "PERCENT",
          vatPct: Number(c.vatPct ?? 8),
          fixedVatAmount: Number(c.fixedVatAmount ?? 0),
          notes: (c.notes as string) || "",
        })),
      );
      if (viewCosts) {
        apiFetch<{
          skus?: {
            id: string;
            skuCode: string;
            name: string;
            balanceQty: number;
            defaultUnitPrice: string | number;
          }[];
        }>("/api/admin/packaging").then((pkgRes) => {
          if (pkgRes.ok && pkgRes.data?.skus) {
            setPackagingSkus(pkgRes.data.skus);
          }
        });
      }

      setContainers(
        ((s.containers as Record<string, unknown>[]) || []).map((c) => ({
          id: String(c.id),
          seqNo: Number(c.seqNo),
          containerNumber: String(c.containerNumber || ""),
          sealNumber: String(c.sealNumber || ""),
          loadingDate: c.loadingDate ? String(c.loadingDate).slice(0, 10) : "",
          truckPlate: String(c.truckPlate || ""),
          driverName: String(c.driverName || ""),
          driverPhone: String(c.driverPhone || ""),
          supervisorName: String(c.supervisorName || ""),
          loadingRows: ((c.loadingRows as Record<string, unknown>[]) || []).map(
            (r) => ({
              id: String(r.id || ""),
              rowIndex: Number(r.rowIndex || 1),
              positionNote: (r.positionNote as string) || null,
              skuBreakdownJson: Array.isArray(r.skuBreakdownJson)
                ? (r.skuBreakdownJson as ContainerLoadingRowDto["skuBreakdownJson"])
                : [],
            }),
          ),
          loadItems: ((c.loadItems as Record<string, unknown>[]) || []).map(
            (li) => ({
              skuLabel: String(li.skuLabel || ""),
              plannedQty: Number(li.plannedQty || 0),
              actualQty: Number(li.actualQty || 0),
              unitNetWeightKg: Number(li.unitNetWeightKg || 0),
            }),
          ),
          photos: ((c.photos as ContainerPhotoRow[]) || []).map((ph) => ({
            slotIndex: ph.slotIndex,
            caption: ph.caption,
            storageKey: ph.storageKey,
            url: ph.url,
          })),
        })),
      );
    },
    [],
  );

  const loadShipment = useCallback(
    async (showSpinner = true) => {
      if (showSpinner) setLoading(true);
      setError(null);
      try {
        const [shipRes, catRes] = await Promise.all([
          apiFetch<{
            shipment: Record<string, unknown>;
            canViewCosts?: boolean;
          }>(`/api/admin/shipments/${shipmentId}`),
          apiFetch<CatalogLists>("/api/admin/catalog"),
        ]);
        if (!shipRes.ok || !shipRes.data) {
          setError(shipRes.error || "Không tìm thấy hồ sơ CONT");
          return;
        }
        if (catRes.ok && catRes.data) {
          setCatalog({
            suppliers: catRes.data.suppliers || [],
            shippingLines: catRes.data.shippingLines || [],
            locations: catRes.data.locations || [],
            categories: catRes.data.categories || [],
          });
        }

        applyShipmentData(
          shipRes.data.shipment,
          Boolean(shipRes.data.canViewCosts),
        );
      } finally {
        if (showSpinner) setLoading(false);
      }
    },
    [shipmentId, applyShipmentData],
  );

  useEffect(() => {
    if (initialShipment) {
      applyShipmentData(initialShipment, Boolean(initialCanViewCosts));
      setLoading(false);
      return;
    }
    loadShipment(true);
  }, [initialShipment, initialCanViewCosts, applyShipmentData, loadShipment]);

  const totalActualNetKg = useMemo(() => {
    return containers.reduce(
      (sum, c) =>
        sum +
        c.loadItems.reduce((s, li) => s + li.actualQty * li.unitNetWeightKg, 0),
      0,
    );
  }, [containers]);

  // Tab completion rules (left -> right):
  // Green when complete; on first load automatically opens first incomplete tab
  const tabCompletion = useMemo(() => {
    const overviewDone =
      buyerName.trim().length >= 2 &&
      Boolean(shippingLineId) &&
      polPort.trim().length > 0 &&
      podPort.trim().length > 0 &&
      (bookingNumber.trim().length > 0 || billOfLading.trim().length > 0);

    const factoryDone =
      factoryCosts.length > 0 &&
      factoryCosts.every((r) => r.quantityKg > 0 && r.unitPrice > 0);

    const needsActualFx =
      stage === "EXPORTED" || stage === "IN_TRANSIT" || stage === "DELIVERED";
    const localDone =
      localCharges.some((r) => r.rateAmount > 0) &&
      (!needsActualFx || parseFloat(actualFxRate) > 0);

    const actualsDone =
      containers.length > 0 &&
      containers.every((c) => {
        const contPhotosCount = c.photos.filter((p) => p.slotIndex <= 6).length;
        const hasActualQty = c.loadItems.some((li) => li.actualQty > 0);
        return (
          c.containerNumber.trim().length > 0 &&
          c.sealNumber.trim().length > 0 &&
          hasActualQty &&
          contPhotosCount >= 6
        );
      });

    return {
      overview: overviewDone,
      factory: factoryDone,
      local: localDone,
      actuals: actualsDone,
    };
  }, [
    buyerName,
    shippingLineId,
    polPort,
    podPort,
    bookingNumber,
    billOfLading,
    factoryCosts,
    localCharges,
    stage,
    actualFxRate,
    containers,
  ]);

  // Auto-open the first incomplete tab (left -> right) once initial load finishes
  useEffect(() => {
    if (loading || didAutoSelectTabRef.current) return;
    didAutoSelectTabRef.current = true;
    const orderedTabs: ("overview" | "factory" | "local" | "actuals")[] =
      canViewCosts
        ? ["overview", "factory", "local", "actuals"]
        : ["overview", "actuals"];
    const firstIncomplete = orderedTabs.find((t) => !tabCompletion[t]);
    setTab(firstIncomplete ?? "overview");
  }, [loading, canViewCosts, tabCompletion]);

  // Stage transition readiness hints
  const stageMissingHints = useMemo(() => {
    const hints: string[] = [];
    if (
      stage === "EXPORTED" ||
      stage === "IN_TRANSIT" ||
      stage === "DELIVERED"
    ) {
      if (!tabCompletion.actuals) {
        hints.push(
          "Tab 4 chưa đủ Số Cont/Seal, sản lượng thực đóng hoặc đủ 6 ảnh đóng CONT",
        );
      }
      if (canViewCosts && !(parseFloat(actualFxRate) > 0)) {
        hints.push(
          "Tab 3 chưa nhập Tỷ giá thực xuất (GĐ 2) để chốt lãi thực tế",
        );
      }
    }
    if (stage === "IN_TRANSIT" || stage === "DELIVERED") {
      if (!bookingNumber.trim() && !billOfLading.trim()) {
        hints.push(
          "Cần nhập Số Booking hoặc Số B/L để khách tra cứu được trên trang /tracking",
        );
      }
      if (!etd || !eta) {
        hints.push("Nên điền đủ ngày ETD và ETA để hiển thị lịch tàu");
      }
    }
    return hints;
  }, [
    stage,
    tabCompletion.actuals,
    canViewCosts,
    actualFxRate,
    bookingNumber,
    billOfLading,
    etd,
    eta,
  ]);

  const costing = useMemo(() => {
    const parsedActualFx = parseFloat(actualFxRate);
    const parsedSell = parseFloat(sellingPriceUsd);
    return calculateShipmentCosting({
      containerCount,
      estimatedFxRate,
      actualFxRate:
        Number.isFinite(parsedActualFx) && parsedActualFx > 0
          ? parsedActualFx
          : null,
      hasPackagingCost,
      factoryCosts,
      packagingCosts,
      localCharges,
      totalNetWeightKg: totalActualNetKg > 0 ? totalActualNetKg : undefined,
      sellingIncoterm,
      sellingPriceUsd:
        Number.isFinite(parsedSell) && parsedSell > 0 ? parsedSell : null,
    });
  }, [
    containerCount,
    estimatedFxRate,
    actualFxRate,
    hasPackagingCost,
    factoryCosts,
    packagingCosts,
    localCharges,
    totalActualNetKg,
    sellingIncoterm,
    sellingPriceUsd,
  ]);

  const showToast = (text: string) => {
    setToast(text);
    setTimeout(() => setToast(null), 3500);
  };

  const handleSaveHeader = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await apiFetch(`/api/admin/shipments/${shipmentId}`, {
        method: "PATCH",
        body: JSON.stringify({
          buyerName,
          stage,
          containerCount,
          containerType,
          bookingNumber: bookingNumber || null,
          billOfLading: billOfLading || null,
          shippingLineId: shippingLineId || null,
          forwarderAgent: forwarderAgent || null,
          polPort: polPort || null,
          podPort: podPort || null,
          loadingLocationId: loadingLocationId || null,
          etd: etd || null,
          eta: eta || null,
        }),
      });
      if (!res.ok) {
        setError(res.error || "Không thể lưu thông tin chung");
        return;
      }
      showToast("Đã lưu thông tin chung CONT.");
      router.refresh();
      await loadShipment(false);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCosts = async () => {
    setSaving(true);
    setError(null);
    try {
      const parsedActualFx = parseFloat(actualFxRate);
      const parsedSell = parseFloat(sellingPriceUsd);
      const res = await apiFetch(`/api/admin/shipments/${shipmentId}/costs`, {
        method: "PUT",
        body: JSON.stringify({
          hasPackagingCost,
          actualFxRate:
            Number.isFinite(parsedActualFx) && parsedActualFx > 0
              ? parsedActualFx
              : null,
          sellingIncoterm,
          sellingPriceUsd:
            Number.isFinite(parsedSell) && parsedSell > 0 ? parsedSell : null,
          factoryCosts,
          packagingCosts,
          localCharges: localCharges.map((c, idx) => ({
            ...c,
            sortOrder: idx + 1,
          })),
        }),
      });
      if (!res.ok) {
        setError(res.error || "Không thể lưu chi phí");
        return;
      }
      showToast("Đã lưu Giá vốn, Chi phí nội địa & Tỷ giá thực xuất.");
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const handleSaveActuals = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await apiFetch(`/api/admin/shipments/${shipmentId}/actuals`, {
        method: "PUT",
        body: JSON.stringify({
          containers: containers.map((c) => ({
            id: c.id,
            containerNumber: c.containerNumber || null,
            sealNumber: c.sealNumber || null,
            loadingDate: c.loadingDate || null,
            loadItems: c.loadItems,
            photos: c.photos.map((p) => ({
              slotIndex: p.slotIndex,
              caption: p.caption,
              storageKey: p.storageKey,
            })),
          })),
        }),
      });
      if (!res.ok) {
        setError(res.error || "Không thể lưu đóng hàng thực tế");
        return;
      }
      showToast("Đã lưu số Cont/Seal, sản lượng thực đóng và ảnh.");
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const handleRangePhotosUpload = async (
    contIdx: number,
    files: FileList,
    minSlot: number,
    maxSlot: number,
    captionLabel?: string,
  ) => {
    const cont = containers[contIdx];
    if (!cont || files.length === 0) return;

    const usedSlots = new Set(
      cont.photos
        .filter((p) => p.slotIndex >= minSlot && p.slotIndex <= maxSlot)
        .map((p) => p.slotIndex),
    );
    const uploadedList: ContainerPhotoRow[] = [];

    setError(null);
    try {
      for (const file of Array.from(files)) {
        let slot = minSlot;
        while (usedSlots.has(slot) && slot <= maxSlot) slot++;
        if (slot > maxSlot) break;
        usedSlots.add(slot);

        const formData = new FormData();
        formData.append("file", file);
        formData.append("shipmentId", shipmentId);
        formData.append("containerSeqNo", String(cont.seqNo));
        formData.append("slotIndex", String(slot));

        const upRes = await apiFetch<{
          storageKey?: string;
          publicUrl?: string;
        }>("/api/media/upload", {
          method: "POST",
          body: formData,
          timeoutMs: 45_000,
        });
        if (!upRes.ok || !upRes.data?.storageKey) {
          throw new Error(upRes.error || "Không thể tải ảnh lên máy chủ");
        }
        uploadedList.push({
          slotIndex: slot,
          caption: captionLabel || `Ảnh #${slot - minSlot + 1}`,
          storageKey: upRes.data.storageKey,
          url: upRes.data.publicUrl,
        });
      }

      if (uploadedList.length > 0) {
        setContainers((prev) =>
          prev.map((c, idx) =>
            idx === contIdx
              ? {
                  ...c,
                  photos: [...c.photos, ...uploadedList].sort(
                    (a, b) => a.slotIndex - b.slotIndex,
                  ),
                }
              : c,
          ),
        );
        showToast(
          `Đã nén WebP & tải lên ${uploadedList.length} ảnh. Bấm "Lưu đóng hàng thực tế" để ghi vào DB.`,
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Lỗi tải ảnh lên hệ thống",
      );
    }
  };

  const handleReorderRangePhotos = (
    contIdx: number,
    nextOrdered: GalleryPhotoItem[],
    minSlot: number,
    maxSlot: number,
  ) => {
    setContainers((prev) =>
      prev.map((c, idx) => {
        if (idx !== contIdx) return c;
        const others = c.photos.filter(
          (p) => p.slotIndex < minSlot || p.slotIndex > maxSlot,
        );
        const reindexed = nextOrdered.map((p, i) => ({
          ...p,
          slotIndex: minSlot + i,
        }));
        return {
          ...c,
          photos: [...others, ...reindexed].sort(
            (a, b) => a.slotIndex - b.slotIndex,
          ),
        };
      }),
    );
  };

  const handleDeletePhotoSlot = (contIdx: number, slotIndex: number) => {
    setContainers((prev) =>
      prev.map((c, idx) =>
        idx === contIdx
          ? { ...c, photos: c.photos.filter((p) => p.slotIndex !== slotIndex) }
          : c,
      ),
    );
  };

  const handleFetchLiveActualFx = async () => {
    const res = await apiFetch<{ rateVndPerUsd: number; source: string }>(
      "/api/admin/fx/latest?refresh=1",
    );
    if (res.ok && res.data) {
      setActualFxRate(String(res.data.rateVndPerUsd));
      showToast(
        `Đã lấy tỷ giá USD/VND mới nhất: ${fmtVnd(res.data.rateVndPerUsd)} (${res.data.source})`,
      );
    }
  };

  if (loading) {
    return (
      <div className="p-6 text-sm text-slate-500">Đang tải hồ sơ CONT...</div>
    );
  }

  return (
    <div className="space-y-5 pb-12">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href="/admin/shipments"
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-[#0d1b2a]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Danh sách CONT
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold text-[#0d1b2a]">
              {code} · {buyerName}
            </h1>
            {SHIPMENT_STAGE_STYLES[stage] && (
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${SHIPMENT_STAGE_STYLES[stage].badgeCls}`}
              >
                {SHIPMENT_STAGE_STYLES[stage].label}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-600">
            {containerCount} × {containerType} · {polPort} → {podPort || "—"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/admin/shipments/${shipmentId}/print-loading`}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#217d3d] bg-[#eef7f1] px-3.5 py-1.5 text-xs font-bold text-[#217d3d] hover:bg-[#217d3d] hover:text-white"
          >
            Báo cáo Đóng CONT
          </Link>
          <Link
            href={`/admin/shipments/${shipmentId}/print-loading-en`}
            className="inline-flex items-center gap-1.5 rounded-full border border-sky-300 bg-sky-50 px-3.5 py-1.5 text-xs font-bold text-sky-800 hover:bg-sky-600 hover:text-white"
          >
            Báo cáo Khách
          </Link>
          {canViewCosts && (
            <Link
              href={`/admin/shipments/${shipmentId}/print-boss`}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0d1b2a] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
            >
              Báo cáo Chi phí
            </Link>
          )}
        </div>
      </div>

      {toast && (
        <div className="flex items-center gap-2 rounded-lg border border-[#cbe3d4] bg-[#eef7f1] px-4 py-2.5 text-xs font-bold text-[#1f5c3a]">
          <CheckCircle2 className="h-4 w-4" /> {toast}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-800">
          {error}
        </div>
      )}

      {/* 4 Workspace Tabs — Green when complete, dark when active-incomplete */}
      <div className="flex flex-wrap gap-2 border-b border-[#dce3df] pb-3">
        {(
          [
            {
              id: "overview" as const,
              label: "1. Thông tin tổng quan",
              icon: Package,
              show: true,
              done: tabCompletion.overview,
            },
            {
              id: "factory" as const,
              label: "2. Giá vốn tiền hàng",
              icon: DollarSign,
              show: canViewCosts,
              done: tabCompletion.factory,
            },
            {
              id: "local" as const,
              label: "3. Chi phí nội địa",
              icon: FileSpreadsheet,
              show: canViewCosts,
              done: tabCompletion.local,
            },
            {
              id: "actuals" as const,
              label: "4. Đóng hàng",
              icon: Camera,
              show: true,
              done: tabCompletion.actuals,
            },
          ] as const
        )
          .filter((t) => t.show)
          .map((t) => {
            const Icon = t.icon;
            const isActive = tab === t.id;
            const cls = t.done
              ? isActive
                ? "bg-[#217d3d] text-white shadow-2xs ring-2 ring-[#217d3d]/30"
                : "border border-[#217d3d] bg-[#eef7f1] text-[#1f5c3a] hover:bg-[#217d3d] hover:text-white"
              : isActive
                ? "bg-[#0d1b2a] text-white shadow-2xs"
                : "border border-[#cbd5d0] bg-white text-[#0d1b2a] hover:border-[#0d1b2a]";
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${cls}`}
              >
                {t.done ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  <Icon className="h-3.5 w-3.5" />
                )}
                {t.label}
              </button>
            );
          })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {tab === "overview" && (
        <ShipmentTab1Overview
          stageMissingHints={stageMissingHints}
          buyerName={buyerName}
          setBuyerName={setBuyerName}
          stage={stage}
          setStage={setStage}
          containerCount={containerCount}
          setContainerCount={setContainerCount}
          containerType={containerType}
          setContainerType={setContainerType}
          shippingLineId={shippingLineId}
          setShippingLineId={setShippingLineId}
          loadingLocationId={loadingLocationId}
          setLoadingLocationId={setLoadingLocationId}
          bookingNumber={bookingNumber}
          setBookingNumber={setBookingNumber}
          billOfLading={billOfLading}
          setBillOfLading={setBillOfLading}
          polPort={polPort}
          setPolPort={setPolPort}
          podPort={podPort}
          setPodPort={setPodPort}
          etd={etd}
          setEtd={setEtd}
          eta={eta}
          setEta={setEta}
          forwarderAgent={forwarderAgent}
          setForwarderAgent={setForwarderAgent}
          catalog={catalog}
          saving={saving}
          handleSaveHeader={handleSaveHeader}
        />
      )}

      {/* TAB 2: COST OF GOODS */}
      {tab === "factory" && canViewCosts && (
        <ShipmentTab2FactoryCosts
          factoryCosts={factoryCosts}
          setFactoryCosts={setFactoryCosts}
          hasPackagingCost={hasPackagingCost}
          setHasPackagingCost={setHasPackagingCost}
          packagingCosts={packagingCosts}
          setPackagingCosts={setPackagingCosts}
          packagingSkus={packagingSkus}
          catalog={catalog}
          costing={costing}
          saving={saving}
          handleSaveCosts={handleSaveCosts}
        />
      )}

      {/* TAB 3: LOCAL CHARGES & FOB / CFR / CIF */}
      {tab === "local" && canViewCosts && (
        <ShipmentTab3LocalCharges
          containerCount={containerCount}
          estimatedFxRate={estimatedFxRate}
          actualFxRate={actualFxRate}
          setActualFxRate={setActualFxRate}
          sellingIncoterm={sellingIncoterm}
          setSellingIncoterm={setSellingIncoterm}
          sellingPriceUsd={sellingPriceUsd}
          setSellingPriceUsd={setSellingPriceUsd}
          setLocalCharges={setLocalCharges}
          costing={costing}
          saving={saving}
          handleFetchLiveActualFx={handleFetchLiveActualFx}
          handleSaveCosts={handleSaveCosts}
        />
      )}

      {/* TAB 4: ACTUAL LOADING & PHOTOS */}
      {tab === "actuals" && (
        <ShipmentTab4Actuals
          shipmentId={shipmentId}
          containerType={containerType}
          canViewCosts={canViewCosts}
          factoryCosts={factoryCosts}
          catalog={catalog}
          containers={containers}
          setContainers={setContainers}
          saving={saving}
          handleRangePhotosUpload={handleRangePhotosUpload}
          handleReorderRangePhotos={handleReorderRangePhotos}
          handleDeletePhotoSlot={handleDeletePhotoSlot}
          handleSaveActuals={handleSaveActuals}
          setLightboxState={setLightboxState}
          loadShipment={loadShipment}
        />
      )}

      <ImageLightbox
        images={lightboxState?.images ?? []}
        index={lightboxState?.index ?? null}
        onClose={() => setLightboxState(null)}
        onChangeIndex={(nextIdx) =>
          setLightboxState((prev) =>
            prev ? { ...prev, index: nextIdx } : null,
          )
        }
      />
    </div>
  );
}

