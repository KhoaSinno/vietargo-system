"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  DollarSign,
  FileSpreadsheet,
  Package,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  ZoomIn,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { DateInputVN } from "@/components/ui/DateInputVN";
import {
  ImageLightbox,
  type LightboxImageItem,
} from "@/components/ui/ImageLightbox";
import { CleanNumberInput, CurrencyInput } from "@/components/ui/NumericInputs";
import { StickyActionBar } from "@/components/ui/StickyActionBar";
import type { ContainerLoadingRowDto } from "./Tab4LoadingLog";

const Tab4LoadingLog = dynamic(
  () => import("./Tab4LoadingLog").then((m) => m.Tab4LoadingLog),
  {
    ssr: false,
    loading: () => (
      <div className="rounded-xl border border-[#e9e2d5] bg-slate-50 p-6 text-center text-xs text-slate-500">
        Đang tải Nhật ký đóng hàng &amp; mô hình 3D...
      </div>
    ),
  },
);
import {
  MobilePhotoGallery,
  type GalleryPhotoItem,
} from "./MobilePhotoGallery";
import {
  calculateShipmentCosting,
  type ChargeBasisType,
  type CostGroupType,
  type CurrencyType,
  type FactoryCostInputRow,
  type LocalChargeInputRow,
  type PackagingCostInputRow,
} from "@/lib/costing";

interface ContainerPhotoRow {
  slotIndex: number;
  caption: string | null;
  storageKey: string;
  url?: string;
}

interface ContainerLoadItemRow {
  skuLabel: string;
  plannedQty: number;
  actualQty: number;
  unitNetWeightKg: number;
}

interface ContainerRow {
  id: string;
  seqNo: number;
  containerNumber: string;
  sealNumber: string;
  loadingDate: string;
  truckPlate: string;
  driverName: string;
  driverPhone: string;
  supervisorName: string;
  loadItems: ContainerLoadItemRow[];
  loadingRows: ContainerLoadingRowDto[];
  photos: ContainerPhotoRow[];
}

interface CatalogLists {
  suppliers: { id: string; name: string }[];
  shippingLines: { id: string; name: string }[];
  locations: { id: string; name: string }[];
  categories?: {
    name: string;
    products: {
      name: string;
      variants: { name: string; netWeightKg: string | number }[];
    }[];
  }[];
}

const BEFORE_PHOTO_SLOT_LABELS: Record<number, string> = {
  11: "Trước 1 · Cont trống",
  12: "Trước 2 · Sàn cont",
  13: "Trước 3 · Số cont",
  14: "Trước 4 · Lót / treo bạt",
  15: "Trước 5 · Seal & Phiếu nhận",
  16: "Trước 6 · Góc kiểm tra khác",
};

const PHOTO_SLOT_LABELS: Record<number, string> = {
  ...BEFORE_PHOTO_SLOT_LABELS,
  1: "Ảnh 1 · Lót bạt / nilon",
  2: "Ảnh 2 · Xếp lớp đầu",
  3: "Ảnh 3 · Xếp giữa cont",
  4: "Ảnh 4 · Đầy cửa cont",
  5: "Ảnh 5 · Đóng cửa & Seal",
  6: "Ảnh 6 · Biển số xe & Số cont",
};

function fmtVnd(n: number): string {
  return Math.round(n).toLocaleString("vi-VN");
}

function fmtUsd(n: number): string {
  return n.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

type WorkspaceTab = "overview" | "factory" | "local" | "actuals";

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

  const handlePhotoUpload = async (
    contIdx: number,
    slotIndex: number,
    file: File,
  ) => {
    setError(null);
    const cont = containers[contIdx];
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("shipmentId", shipmentId);
      formData.append("containerSeqNo", String(cont.seqNo));
      formData.append("slotIndex", String(slotIndex));

      const uploadRes = await fetch("/api/media/upload", {
        method: "POST",
        body: formData,
      });
      const uploadData = await uploadRes.json();
      if (!uploadRes.ok) {
        setError(uploadData.error || "Không thể tải ảnh lên hệ thống.");
        return;
      }

      setContainers((prev) =>
        prev.map((c, idx) => {
          if (idx !== contIdx) return c;
          const filtered = c.photos.filter((p) => p.slotIndex !== slotIndex);
          return {
            ...c,
            photos: [
              ...filtered,
              {
                slotIndex,
                caption: PHOTO_SLOT_LABELS[slotIndex],
                storageKey: uploadData.storageKey,
                url: uploadData.publicUrl,
              },
            ].sort((a, b) => a.slotIndex - b.slotIndex),
          };
        }),
      );
      showToast(
        `Đã tối ưu WebP & tải lên ${PHOTO_SLOT_LABELS[slotIndex] || `Ảnh hàng hóa`}. Bấm "Lưu đóng hàng thực tế" để ghi vào DB.`,
      );
    } catch {
      setError("Lỗi khi tải ảnh lên hệ thống.");
    }
  };

  const handleCargoPhotosUpload = async (contIdx: number, files: FileList) => {
    setError(null);
    const cont = containers[contIdx];
    const usedSlots = new Set(cont.photos.map((p) => p.slotIndex));
    let nextSlot = 101;
    const uploadedNew: ContainerPhotoRow[] = [];

    for (const file of Array.from(files)) {
      while (usedSlots.has(nextSlot) && nextSlot <= 120) nextSlot++;
      if (nextSlot > 120) {
        setError("Mỗi container chỉ hỗ trợ tối đa 20 ảnh hàng hóa bổ sung.");
        break;
      }
      const slot = nextSlot;
      usedSlots.add(slot);

      try {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("shipmentId", shipmentId);
        formData.append("containerSeqNo", String(cont.seqNo));
        formData.append("slotIndex", String(slot));

        const uploadRes = await fetch("/api/media/upload", {
          method: "POST",
          body: formData,
        });
        const uploadData = await uploadRes.json();
        if (!uploadRes.ok) {
          setError(uploadData.error || "Không thể tải ảnh hàng hóa.");
          continue;
        }
        uploadedNew.push({
          slotIndex: slot,
          caption: `Ảnh hàng hóa #${slot - 100}`,
          storageKey: uploadData.storageKey,
          url: uploadData.publicUrl,
        });
      } catch {
        setError("Lỗi mạng khi upload ảnh hàng hóa");
      }
    }

    if (uploadedNew.length > 0) {
      setContainers((prev) =>
        prev.map((c, idx) =>
          idx === contIdx
            ? {
                ...c,
                photos: [...c.photos, ...uploadedNew].sort(
                  (a, b) => a.slotIndex - b.slotIndex,
                ),
              }
            : c,
        ),
      );
      showToast(
        `Đã tối ưu WebP & thêm ${uploadedNew.length} ảnh hàng hóa. Bấm "Lưu đóng hàng thực tế" để ghi vào DB.`,
      );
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

        const upRes = await fetch("/api/media/upload", {
          method: "POST",
          body: formData,
        });
        const upData = await upRes.json().catch(() => null);
        if (!upRes.ok || !upData?.storageKey) {
          throw new Error(upData?.error || "Không thể tải ảnh lên máy chủ");
        }
        uploadedList.push({
          slotIndex: slot,
          caption: captionLabel || `Ảnh #${slot - minSlot + 1}`,
          storageKey: upData.storageKey,
          url: upData.publicUrl,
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
    const res = await fetch("/api/admin/fx/latest?refresh=1");
    if (res.ok) {
      const data = await res.json();
      setActualFxRate(String(data.rateVndPerUsd));
      showToast(
        `Đã lấy tỷ giá USD/VND mới nhất: ${fmtVnd(data.rateVndPerUsd)} (${data.source})`,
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
          <h1 className="mt-1 text-2xl font-extrabold text-[#0d1b2a]">
            {code} · {buyerName}
          </h1>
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
      <div className="flex flex-wrap gap-2 border-b border-[#e9e2d5] pb-3">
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
                : "border border-[#d6cfc2] bg-white text-[#0d1b2a] hover:border-[#0d1b2a]";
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
                className="w-full rounded-lg border border-[#d6cfc2] bg-white px-3 py-2 text-sm font-bold"
              >
                <option value="PLANNING">GĐ 1 · Khởi tạo &amp; Dự toán</option>
                <option value="LOADING">Đang đóng hàng tại kho</option>
                <option value="EXPORTED">GĐ 2 · Đã xuất hàng</option>
                <option value="IN_TRANSIT">Đang vận chuyển biển</option>
                <option value="DELIVERED">Đã giao hàng</option>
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
      )}

      {/* TAB 2: COST OF GOODS (FACTORY + OPTIONAL PACKAGING) */}
      {tab === "factory" && canViewCosts && (
        <div className="space-y-5">
          {/* Sub-tab 1: Giá xưởng */}
          <div className="space-y-3 rounded-xl border border-[#e9e2d5] bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#0d1b2a]">Giá xưởng</h2>
              <button
                type="button"
                onClick={() =>
                  setFactoryCosts((prev) => [
                    ...prev,
                    {
                      supplierId: catalog.suppliers[0]?.id || null,
                      productName: "Than đòn - Sì ke",
                      category: "Than xuất khẩu",
                      quantityKg: 10000,
                      unitPrice: 18000,
                      currency: "VND",
                      manualTax: 0,
                    },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-full bg-[#0d1b2a] px-3 py-1 text-xs font-bold text-white"
              >
                <Plus className="h-3.5 w-3.5" /> Thêm dòng hàng
              </button>
            </div>

            {/* Mobile Cards: Giá xưởng */}
            <div className="space-y-2.5 md:hidden">
              {factoryCosts.map((fc, idx) => {
                const rowTotal =
                  (fc.currency === "USD"
                    ? fc.quantityKg * fc.unitPrice * costing.fxRateUsed
                    : fc.quantityKg * fc.unitPrice) *
                  (1 + (fc.manualTax || 0) / 100);
                return (
                  <div
                    key={idx}
                    className="space-y-2.5 rounded-lg border border-[#e9e2d5] bg-[#fffbf6]/60 p-3 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <input
                        type="text"
                        placeholder="Tên hàng / Biến thể"
                        value={fc.productName}
                        onChange={(e) =>
                          setFactoryCosts((prev) =>
                            prev.map((r, i) =>
                              i === idx
                                ? { ...r, productName: e.target.value }
                                : r,
                            ),
                          )
                        }
                        className="min-w-0 flex-1 rounded border border-[#d6cfc2] bg-white px-2 py-1.5 font-bold text-[#0d1b2a]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setFactoryCosts((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                        className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        aria-label="Xóa dòng"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-0.5 block text-[11px] font-semibold text-slate-500">
                          Nhà cung cấp
                        </label>
                        <select
                          value={fc.supplierId || ""}
                          onChange={(e) =>
                            setFactoryCosts((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? { ...r, supplierId: e.target.value || null }
                                  : r,
                              ),
                            )
                          }
                          className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1.5"
                        >
                          <option value="">-- NCC --</option>
                          {catalog.suppliers.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-0.5 block text-[11px] font-semibold text-slate-500">
                          Danh mục
                        </label>
                        <input
                          type="text"
                          value={fc.category || ""}
                          onChange={(e) =>
                            setFactoryCosts((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? { ...r, category: e.target.value }
                                  : r,
                              ),
                            )
                          }
                          className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1.5"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-0.5 block text-[11px] font-semibold text-slate-500">
                          SL (kg)
                        </label>
                        <CleanNumberInput
                          value={fc.quantityKg}
                          allowDecimal
                          onChange={(val) =>
                            setFactoryCosts((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, quantityKg: val } : r,
                              ),
                            )
                          }
                          className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1.5 text-right font-mono"
                        />
                      </div>
                      <div>
                        <label className="mb-0.5 block text-[11px] font-semibold text-slate-500">
                          Thuế (%)
                        </label>
                        <CleanNumberInput
                          value={fc.manualTax}
                          allowDecimal
                          max={100}
                          onChange={(val) =>
                            setFactoryCosts((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, manualTax: val } : r,
                              ),
                            )
                          }
                          className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1.5 text-right font-mono"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-0.5 block text-[11px] font-semibold text-slate-500">
                        Đơn giá
                      </label>
                      <div className="flex overflow-hidden rounded border border-[#d6cfc2] bg-white">
                        <CurrencyInput
                          value={fc.unitPrice}
                          currency={fc.currency}
                          onChange={(val) =>
                            setFactoryCosts((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, unitPrice: val } : r,
                              ),
                            )
                          }
                          className="min-w-0 flex-1 border-0 px-2 py-1.5 text-right font-mono focus:outline-none"
                        />
                        <select
                          value={fc.currency}
                          onChange={(e) =>
                            setFactoryCosts((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? {
                                      ...r,
                                      currency: e.target.value as CurrencyType,
                                    }
                                  : r,
                              ),
                            )
                          }
                          className="border-l border-[#d6cfc2] bg-stone-50 px-2 py-1.5 text-[11px] font-bold"
                        >
                          <option value="VND">VNĐ</option>
                          <option value="USD">USD</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-[#e9e2d5] pt-2">
                      <span className="text-[11px] font-semibold text-slate-500">
                        Thành tiền
                      </span>
                      <span className="font-mono text-sm font-extrabold text-[#0d1b2a]">
                        {fmtVnd(rowTotal)} VNĐ
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table: Giá xưởng (compact, zero-overflow) */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#e9e2d5] bg-[#fffbf6] font-semibold text-slate-600">
                    <th className="px-1.5 py-2">Nhà cung cấp</th>
                    <th className="px-1.5 py-2">Tên hàng / Biến thể</th>
                    <th className="px-1.5 py-2">Danh mục</th>
                    <th className="px-1.5 py-2 text-right">SL (kg)</th>
                    <th className="px-1.5 py-2 text-right">Đơn giá</th>
                    <th className="px-1.5 py-2 text-right">Thuế %</th>
                    <th className="px-1.5 py-2 text-right">Thành tiền (VNĐ)</th>
                    <th className="w-7 px-1 py-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {factoryCosts.map((fc, idx) => (
                    <tr key={idx}>
                      <td className="px-1.5 py-1.5">
                        <select
                          value={fc.supplierId || ""}
                          onChange={(e) =>
                            setFactoryCosts((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? { ...r, supplierId: e.target.value || null }
                                  : r,
                              ),
                            )
                          }
                          className="w-full min-w-[110px] max-w-[150px] rounded border border-[#d6cfc2] bg-white px-1.5 py-1"
                        >
                          <option value="">-- NCC --</option>
                          {catalog.suppliers.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-1.5 py-1.5">
                        <input
                          type="text"
                          value={fc.productName}
                          onChange={(e) =>
                            setFactoryCosts((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? { ...r, productName: e.target.value }
                                  : r,
                              ),
                            )
                          }
                          className="w-full min-w-[120px] rounded border border-[#d6cfc2] px-2 py-1"
                        />
                      </td>
                      <td className="px-1.5 py-1.5">
                        <input
                          type="text"
                          value={fc.category || ""}
                          onChange={(e) =>
                            setFactoryCosts((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? { ...r, category: e.target.value }
                                  : r,
                              ),
                            )
                          }
                          className="w-24 rounded border border-[#d6cfc2] px-2 py-1"
                        />
                      </td>
                      <td className="px-1.5 py-1.5 text-right">
                        <CleanNumberInput
                          value={fc.quantityKg}
                          allowDecimal
                          onChange={(val) =>
                            setFactoryCosts((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, quantityKg: val } : r,
                              ),
                            )
                          }
                          className="w-20 rounded border border-[#d6cfc2] px-1.5 py-1 text-right font-mono"
                        />
                      </td>
                      <td className="px-1.5 py-1.5 text-right">
                        <div className="inline-flex w-36 overflow-hidden rounded border border-[#d6cfc2] bg-white">
                          <CurrencyInput
                            value={fc.unitPrice}
                            currency={fc.currency}
                            onChange={(val) =>
                              setFactoryCosts((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, unitPrice: val } : r,
                                ),
                              )
                            }
                            className="min-w-0 flex-1 border-0 px-1.5 py-1 text-right font-mono focus:outline-none"
                          />
                          <select
                            value={fc.currency}
                            onChange={(e) =>
                              setFactoryCosts((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? {
                                        ...r,
                                        currency: e.target
                                          .value as CurrencyType,
                                      }
                                    : r,
                                ),
                              )
                            }
                            className="border-l border-[#d6cfc2] bg-stone-50 px-1 py-1 text-[11px] font-bold"
                          >
                            <option value="VND">VNĐ</option>
                            <option value="USD">USD</option>
                          </select>
                        </div>
                      </td>
                      <td className="px-1.5 py-1.5 text-right">
                        <div className="inline-flex items-center overflow-hidden rounded border border-[#d6cfc2] bg-white">
                          <CleanNumberInput
                            value={fc.manualTax}
                            allowDecimal
                            max={
                              fc.taxMode === "FIXED_AMOUNT" ? undefined : 100
                            }
                            onChange={(val) =>
                              setFactoryCosts((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, manualTax: val } : r,
                                ),
                              )
                            }
                            className="w-16 px-1.5 py-1 text-right font-mono focus:outline-none"
                          />
                          <select
                            value={fc.taxMode || "PERCENT"}
                            onChange={(e) =>
                              setFactoryCosts((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? {
                                        ...r,
                                        taxMode: e.target.value as
                                          | "PERCENT"
                                          | "FIXED_AMOUNT",
                                      }
                                    : r,
                                ),
                              )
                            }
                            className="border-l border-[#d6cfc2] bg-stone-50 px-1 py-1 text-[10px] font-bold"
                          >
                            <option value="PERCENT">%</option>
                            <option value="FIXED_AMOUNT">VNĐ</option>
                          </select>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-1.5 py-1.5 text-right font-mono font-bold tabular-nums text-[#0d1b2a]">
                        {fmtVnd(
                          (() => {
                            const base =
                              fc.currency === "USD"
                                ? fc.quantityKg *
                                  fc.unitPrice *
                                  costing.fxRateUsed
                                : fc.quantityKg * fc.unitPrice;
                            const tax =
                              fc.taxMode === "FIXED_AMOUNT"
                                ? fc.currency === "USD"
                                  ? (fc.manualTax || 0) * costing.fxRateUsed
                                  : fc.manualTax || 0
                                : base * ((fc.manualTax || 0) / 100);
                            return base + tax;
                          })(),
                        )}
                      </td>
                      <td className="px-1 py-1.5 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setFactoryCosts((prev) =>
                              prev.filter((_, i) => i !== idx),
                            )
                          }
                          className="text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="text-right text-sm font-bold text-[#0d1b2a]">
              Tổng Giá xưởng: {fmtVnd(costing.factoryTotalVnd)} VNĐ
            </div>
          </div>

          {/* Sub-tab 2: Giá bao bì (Optional — Default Free/Hidden) */}
          <div className="space-y-3 rounded-xl border border-[#e9e2d5] bg-white p-5">
            <label className="flex cursor-pointer items-center gap-2 text-sm font-bold text-[#0d1b2a]">
              <input
                type="checkbox"
                checked={hasPackagingCost}
                onChange={(e) => setHasPackagingCost(e.target.checked)}
                className="h-4 w-4 accent-[#217d3d]"
              />
              Giá bao bì
            </label>

            {hasPackagingCost && (
              <div className="space-y-3 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    setPackagingCosts((prev) => [
                      ...prev,
                      {
                        packagingType: "Thùng carton",
                        quantity: 1000,
                        unitPrice: 12000,
                        currency: "VND",
                        manualTax: 0,
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 rounded-full border border-[#0d1b2a] px-3 py-1 text-xs font-bold"
                >
                  <Plus className="h-3.5 w-3.5" /> Thêm dòng bao bì
                </button>

                {/* Mobile Cards: Giá bao bì */}
                <div className="space-y-2.5 md:hidden">
                  {packagingCosts.map((pk, idx) => (
                    <div
                      key={idx}
                      className="space-y-2 rounded-lg border border-[#e9e2d5] bg-[#fffbf6]/60 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <select
                          value={pk.packagingType}
                          onChange={(e) =>
                            setPackagingCosts((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? { ...r, packagingType: e.target.value }
                                  : r,
                              ),
                            )
                          }
                          className="flex-1 rounded border border-[#d6cfc2] bg-white px-2 py-1.5 font-bold"
                        >
                          <option value="Thùng carton">Thùng carton</option>
                          <option value="Bao PP">Bao PP</option>
                          <option value="Bao OPP">Bao OPP</option>
                          <option value="Bao giấy Kraft">Bao giấy Kraft</option>
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            setPackagingCosts((prev) =>
                              prev.filter((_, i) => i !== idx),
                            )
                          }
                          className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="mb-0.5 block text-[11px] text-slate-500">
                            SL
                          </label>
                          <CleanNumberInput
                            value={pk.quantity}
                            onChange={(val) =>
                              setPackagingCosts((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, quantity: val } : r,
                                ),
                              )
                            }
                            className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1.5 text-right font-mono"
                          />
                        </div>
                        <div>
                          <label className="mb-0.5 block text-[11px] text-slate-500">
                            Đơn giá
                          </label>
                          <CurrencyInput
                            value={pk.unitPrice}
                            currency="VND"
                            onChange={(val) =>
                              setPackagingCosts((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, unitPrice: val } : r,
                                ),
                              )
                            }
                            className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1.5 text-right font-mono"
                          />
                        </div>
                        <div>
                          <label className="mb-0.5 block text-[11px] text-slate-500">
                            Thuế %
                          </label>
                          <CleanNumberInput
                            value={pk.manualTax}
                            allowDecimal
                            max={100}
                            onChange={(val) =>
                              setPackagingCosts((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, manualTax: val } : r,
                                ),
                              )
                            }
                            className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1.5 text-right font-mono"
                          />
                        </div>
                      </div>
                      <div className="flex items-center justify-between border-t border-[#e9e2d5] pt-1.5">
                        <span className="text-[11px] text-slate-500">
                          Thành tiền
                        </span>
                        <span className="font-mono font-extrabold text-[#0d1b2a]">
                          {fmtVnd(
                            pk.quantity *
                              pk.unitPrice *
                              (1 + (pk.manualTax || 0) / 100),
                          )}{" "}
                          VNĐ
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table: Giá bao bì */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#e9e2d5] bg-[#fffbf6] font-semibold text-slate-600">
                        <th className="px-2 py-2">Loại bao bì</th>
                        <th className="px-2 py-2 text-right">Số lượng</th>
                        <th className="px-2 py-2 text-right">Đơn giá (VNĐ)</th>
                        <th className="px-2 py-2 text-right">Thuế (%)</th>
                        <th className="px-2 py-2 text-right">Thành tiền</th>
                        <th className="w-8 px-1 py-2"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {packagingCosts.map((pk, idx) => (
                        <tr key={idx}>
                          <td className="px-2 py-1.5">
                            <select
                              value={pk.packagingType}
                              onChange={(e) =>
                                setPackagingCosts((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? { ...r, packagingType: e.target.value }
                                      : r,
                                  ),
                                )
                              }
                              className="rounded border border-[#d6cfc2] bg-white px-2 py-1"
                            >
                              <option value="Thùng carton">Thùng carton</option>
                              <option value="Bao PP">Bao PP</option>
                              <option value="Bao OPP">Bao OPP</option>
                              <option value="Bao giấy Kraft">
                                Bao giấy Kraft
                              </option>
                            </select>
                            {packagingSkus.length > 0 && (
                              <select
                                value={pk.packagingSkuId || ""}
                                onChange={(e) => {
                                  const sku = packagingSkus.find(
                                    (s) => s.id === e.target.value,
                                  );
                                  setPackagingCosts((prev) =>
                                    prev.map((r, i) =>
                                      i === idx
                                        ? {
                                            ...r,
                                            packagingSkuId:
                                              e.target.value || null,
                                            ...(sku
                                              ? {
                                                  packagingType: sku.name,
                                                  unitPrice:
                                                    Number(
                                                      sku.defaultUnitPrice,
                                                    ) || r.unitPrice,
                                                }
                                              : {}),
                                          }
                                        : r,
                                    ),
                                  );
                                }}
                                className="mt-1 block w-full rounded border border-[#cbe3d4] bg-[#eef7f1] px-1.5 py-0.5 text-[10px] font-semibold text-[#1f5c3a]"
                              >
                                <option value="">
                                  -- Không trừ Kho Bao bì --
                                </option>
                                {packagingSkus.map((s) => (
                                  <option key={s.id} value={s.id}>
                                    Kho: {s.skuCode} (Tồn{" "}
                                    {s.balanceQty.toLocaleString("vi-VN")})
                                  </option>
                                ))}
                              </select>
                            )}
                          </td>
                          <td className="px-2 py-1.5 text-right">
                            <CleanNumberInput
                              value={pk.quantity}
                              onChange={(val) =>
                                setPackagingCosts((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, quantity: val } : r,
                                  ),
                                )
                              }
                              className="w-24 rounded border border-[#d6cfc2] px-2 py-1 text-right font-mono"
                            />
                          </td>
                          <td className="px-2 py-1.5 text-right">
                            <CurrencyInput
                              value={pk.unitPrice}
                              currency="VND"
                              onChange={(val) =>
                                setPackagingCosts((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, unitPrice: val } : r,
                                  ),
                                )
                              }
                              className="w-28 rounded border border-[#d6cfc2] px-2 py-1 text-right font-mono"
                            />
                          </td>
                          <td className="px-2 py-1.5 text-right">
                            <div className="inline-flex items-center overflow-hidden rounded border border-[#d6cfc2] bg-white">
                              <CleanNumberInput
                                value={pk.manualTax}
                                allowDecimal
                                max={
                                  pk.taxMode === "FIXED_AMOUNT"
                                    ? undefined
                                    : 100
                                }
                                onChange={(val) =>
                                  setPackagingCosts((prev) =>
                                    prev.map((r, i) =>
                                      i === idx ? { ...r, manualTax: val } : r,
                                    ),
                                  )
                                }
                                className="w-16 px-1.5 py-1 text-right font-mono focus:outline-none"
                              />
                              <select
                                value={pk.taxMode || "PERCENT"}
                                onChange={(e) =>
                                  setPackagingCosts((prev) =>
                                    prev.map((r, i) =>
                                      i === idx
                                        ? {
                                            ...r,
                                            taxMode: e.target.value as
                                              | "PERCENT"
                                              | "FIXED_AMOUNT",
                                          }
                                        : r,
                                    ),
                                  )
                                }
                                className="border-l border-[#d6cfc2] bg-stone-50 px-1 py-1 text-[10px] font-bold"
                              >
                                <option value="PERCENT">%</option>
                                <option value="FIXED_AMOUNT">VNĐ</option>
                              </select>
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-2 py-1.5 text-right font-mono font-bold tabular-nums">
                            {fmtVnd(
                              (() => {
                                const base = pk.quantity * pk.unitPrice;
                                const tax =
                                  pk.taxMode === "FIXED_AMOUNT"
                                    ? pk.manualTax || 0
                                    : base * ((pk.manualTax || 0) / 100);
                                return base + tax;
                              })(),
                            )}{" "}
                            VNĐ
                          </td>
                          <td className="px-1 py-1.5 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setPackagingCosts((prev) =>
                                  prev.filter((_, i) => i !== idx),
                                )
                              }
                              className="text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleSaveCosts}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#217d3d] px-5 py-2 text-xs font-bold text-white"
          >
            <Save className="h-4 w-4" />{" "}
            {saving ? "Đang lưu..." : "Lưu Giá vốn tiền hàng"}
          </button>
        </div>
      )}

      {/* TAB 3: LOCAL CHARGES EXCEL ENGINE & FOB / CFR / CIF */}
      {tab === "local" && canViewCosts && (
        <div className="space-y-5">
          {/* Dual FX Snapshot & Selling Price Bar */}
          <div className="grid gap-4 rounded-xl border border-[#e9e2d5] bg-white p-5 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="text-xs font-bold text-slate-500">
                Tỷ giá dự toán (GĐ 1 · Khóa)
              </div>
              <div className="mt-1 text-lg font-extrabold text-[#0d1b2a]">
                {fmtVnd(estimatedFxRate)} VNĐ
              </div>
            </div>
            <div>
              <label className="flex items-center justify-between text-xs font-bold text-slate-700">
                <span>Tỷ giá thực xuất (GĐ 2)</span>
                <button
                  type="button"
                  onClick={handleFetchLiveActualFx}
                  className="inline-flex items-center gap-1 text-[11px] text-[#217d3d] hover:underline"
                >
                  <RefreshCw className="h-3 w-3" /> Hôm nay
                </button>
              </label>
              <CurrencyInput
                value={actualFxRate ? Number(actualFxRate) : 0}
                currency="VND"
                placeholder="Nhập khi xuất hàng..."
                onChange={(val) => setActualFxRate(val > 0 ? String(val) : "")}
                className="mt-1 w-full rounded-lg border border-[#d6cfc2] px-2.5 py-1.5 text-sm font-bold font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Điều kiện bán / Giá bán (USD)
              </label>
              <div className="mt-1 flex gap-1.5">
                <select
                  value={sellingIncoterm}
                  onChange={(e) =>
                    setSellingIncoterm(e.target.value as "FOB" | "CFR" | "CIF")
                  }
                  className="rounded-lg border border-[#d6cfc2] bg-white px-2 py-1.5 text-xs font-bold"
                >
                  <option value="FOB">FOB</option>
                  <option value="CFR">CFR</option>
                  <option value="CIF">CIF</option>
                </select>
                <CurrencyInput
                  value={sellingPriceUsd ? Number(sellingPriceUsd) : 0}
                  currency="USD"
                  placeholder="Tổng USD bán"
                  onChange={(val) =>
                    setSellingPriceUsd(val > 0 ? String(val) : "")
                  }
                  className="w-full rounded-lg border border-[#d6cfc2] px-2.5 py-1.5 text-sm font-bold font-mono"
                />
              </div>
            </div>
            <div className="rounded-lg bg-[#eef7f1] p-2.5">
              <div className="text-[11px] font-semibold text-[#1f5c3a]">
                Tỷ giá đang tính ({containerCount} cont)
              </div>
              <div className="text-lg font-extrabold text-[#217d3d]">
                {fmtVnd(costing.fxRateUsed)} VNĐ/USD
              </div>
              {costing.fxVarianceVnd !== null && (
                <div className="text-[11px] font-semibold text-amber-800">
                  Lệch tỷ giá: {costing.fxVarianceVnd >= 0 ? "+" : ""}
                  {fmtVnd(costing.fxVarianceVnd)} VNĐ
                </div>
              )}
            </div>
          </div>

          {/* 17-Row Excel Table (Mobile Cards + Zero-Overflow Compact Desktop Table) */}
          <div className="rounded-xl border border-[#e9e2d5] bg-white p-3 sm:p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-[#0d1b2a]">
                Bảng Chi phí nội địa &amp; Cước biển ({costing.charges.length}{" "}
                dòng)
              </div>
              <button
                type="button"
                onClick={() =>
                  setLocalCharges((prev) => [
                    ...prev,
                    {
                      sortOrder: prev.length + 1,
                      chargeName: "Phí phát sinh",
                      costGroup: "LOCAL_FOB",
                      chargeBasis: "PER_CONTAINER",
                      unitLabel: "Cont",
                      quantity: containerCount,
                      rateAmount: 0,
                      currency: "VND",
                      vatPct: 8,
                    },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-full border border-[#0d1b2a] px-3 py-1 text-xs font-bold hover:bg-stone-50"
              >
                <Plus className="h-3.5 w-3.5" /> Thêm dòng phí
              </button>
            </div>

            {/* Mobile Cards (< md) */}
            <div className="space-y-2.5 md:hidden">
              {costing.charges.map((row, idx) => {
                const isOF = row.costGroup === "OCEAN_FREIGHT";
                return (
                  <div
                    key={idx}
                    className={`space-y-2 rounded-lg border p-3 text-xs ${
                      isOF
                        ? "border-sky-300 bg-sky-50/70"
                        : "border-[#e9e2d5] bg-[#fffbf6]/60"
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={row.chargeName}
                        onChange={(e) =>
                          setLocalCharges((prev) =>
                            prev.map((r, i) =>
                              i === idx
                                ? { ...r, chargeName: e.target.value }
                                : r,
                            ),
                          )
                        }
                        className="min-w-0 flex-1 rounded border border-[#d6cfc2] bg-white px-2 py-1.5 font-bold text-[#0d1b2a]"
                      />
                      <select
                        value={row.costGroup}
                        onChange={(e) =>
                          setLocalCharges((prev) =>
                            prev.map((r, i) =>
                              i === idx
                                ? {
                                    ...r,
                                    costGroup: e.target.value as CostGroupType,
                                  }
                                : r,
                            ),
                          )
                        }
                        className="rounded border border-[#d6cfc2] bg-white px-1.5 py-1.5 text-[11px] font-semibold"
                      >
                        <option value="LOCAL_FOB">FOB</option>
                        <option value="OCEAN_FREIGHT">O.F</option>
                        <option value="INSURANCE_CIF">CIF</option>
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          setLocalCharges((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        aria-label="Xóa dòng phí"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="mb-0.5 block text-[10px] font-semibold text-slate-500">
                          SL
                        </label>
                        {row.chargeBasis === "PER_SHIPMENT" ||
                        row.chargeBasis === "PER_CONTAINER" ? (
                          <div className="rounded border border-[#e9e2d5] bg-stone-50 px-2 py-1.5 text-center font-mono font-bold">
                            {row.effectiveQty}
                          </div>
                        ) : (
                          <CleanNumberInput
                            value={row.quantity}
                            onChange={(val) =>
                              setLocalCharges((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, quantity: val } : r,
                                ),
                              )
                            }
                            className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1.5 text-center font-mono"
                          />
                        )}
                      </div>
                      <div>
                        <label className="mb-0.5 block text-[10px] font-semibold text-slate-500">
                          Cơ chế
                        </label>
                        <select
                          value={row.chargeBasis}
                          onChange={(e) =>
                            setLocalCharges((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? {
                                      ...r,
                                      chargeBasis: e.target
                                        .value as ChargeBasisType,
                                    }
                                  : r,
                              ),
                            )
                          }
                          className="w-full rounded border border-[#d6cfc2] bg-white px-1.5 py-1.5 text-[11px]"
                        >
                          <option value="PER_SHIPMENT">Lô (Set)</option>
                          <option value="PER_CONTAINER">× Cont</option>
                          <option value="PER_DAY">Ngày</option>
                          <option value="MANUAL">Tay</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-0.5 block text-[10px] font-semibold text-slate-500">
                          VAT %
                        </label>
                        <CleanNumberInput
                          value={row.vatPct}
                          max={20}
                          onChange={(val) =>
                            setLocalCharges((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, vatPct: val } : r,
                              ),
                            )
                          }
                          className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1.5 text-right font-mono"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-0.5 block text-[10px] font-semibold text-slate-500">
                        Đơn giá (Rate / Amount)
                      </label>
                      <div className="flex overflow-hidden rounded border border-[#d6cfc2] bg-white">
                        <CurrencyInput
                          value={row.rateAmount}
                          currency={row.currency}
                          onChange={(val) =>
                            setLocalCharges((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, rateAmount: val } : r,
                              ),
                            )
                          }
                          className="min-w-0 flex-1 border-0 px-2 py-1.5 text-right font-mono focus:outline-none"
                        />
                        <select
                          value={row.currency}
                          onChange={(e) =>
                            setLocalCharges((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? {
                                      ...r,
                                      currency: e.target.value as CurrencyType,
                                    }
                                  : r,
                              ),
                            )
                          }
                          className="border-l border-[#d6cfc2] bg-stone-50 px-2 py-1.5 text-[11px] font-bold"
                        >
                          <option value="USD">USD</option>
                          <option value="VND">VNĐ</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-[#e9e2d5] pt-1.5 text-[11px]">
                      <span className="text-slate-500">
                        Net:{" "}
                        <strong className="font-mono text-slate-700">
                          {fmtVnd(row.netVnd)}
                        </strong>{" "}
                        · VAT:{" "}
                        <strong className="font-mono text-slate-600">
                          {fmtVnd(row.vatVnd)}
                        </strong>
                      </span>
                      <span className="font-mono text-xs font-extrabold text-[#0d1b2a]">
                        {fmtVnd(row.totalVnd)} ₫
                      </span>
                    </div>
                  </div>
                );
              })}

              {/* Mobile Total Card */}
              <div className="rounded-lg border-2 border-[#0d1b2a] bg-sky-50 p-3 text-xs">
                <div className="flex items-center justify-between font-extrabold text-[#0d1b2a]">
                  <span>TỔNG CHI PHÍ NỘI ĐỊA + O.F</span>
                  <span className="font-mono text-sm text-red-700">
                    {fmtVnd(costing.chargesGrandTotalVnd)} VNĐ
                  </span>
                </div>
                <div className="mt-1 flex justify-between text-[11px] text-slate-600">
                  <span>Net: {fmtVnd(costing.chargesNetVnd)} ₫</span>
                  <span>VAT: {fmtVnd(costing.chargesVatVnd)} ₫</span>
                </div>
              </div>
            </div>

            {/* Desktop Compact Table (md+ — fits 100% cleanly without clipping!) */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#e9e2d5] bg-[#fffbf6] text-[11px] font-bold text-slate-600">
                    <th className="px-1.5 py-2">Charge</th>
                    <th className="px-1 py-2">Nhóm</th>
                    <th className="px-1 py-2 text-center">SL</th>
                    <th className="px-1 py-2">Cơ chế</th>
                    <th className="px-1.5 py-2 text-right">Rate / Tiền tệ</th>
                    <th className="px-1 py-2 text-right">VAT%</th>
                    <th className="px-1.5 py-2 text-right">Net (VNĐ)</th>
                    <th className="px-1.5 py-2 text-right">VAT</th>
                    <th className="px-1.5 py-2 text-right">Total (VNĐ)</th>
                    <th className="w-6 px-0.5 py-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {costing.charges.map((row, idx) => {
                    const isOceanOrIns =
                      row.costGroup === "OCEAN_FREIGHT" ||
                      row.costGroup === "INSURANCE_CIF";
                    const isGreen = row.chargeBasis === "PER_SHIPMENT";
                    return (
                      <tr
                        key={idx}
                        className={
                          isOceanOrIns
                            ? "bg-sky-100/70 font-semibold"
                            : "bg-emerald-50/30"
                        }
                      >
                        <td className="px-1.5 py-1.5">
                          <input
                            type="text"
                            value={row.chargeName}
                            onChange={(e) =>
                              setLocalCharges((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? { ...r, chargeName: e.target.value }
                                    : r,
                                ),
                              )
                            }
                            className="w-full min-w-[115px] max-w-[165px] rounded border border-[#d6cfc2] bg-white px-1.5 py-1 font-semibold"
                          />
                        </td>
                        <td className="px-1 py-1.5">
                          <select
                            value={row.costGroup}
                            onChange={(e) =>
                              setLocalCharges((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? {
                                        ...r,
                                        costGroup: e.target
                                          .value as CostGroupType,
                                      }
                                    : r,
                                ),
                              )
                            }
                            className="rounded border border-[#d6cfc2] bg-white px-1 py-1 text-[11px]"
                          >
                            <option value="LOCAL_FOB">FOB</option>
                            <option value="OCEAN_FREIGHT">O.F</option>
                            <option value="INSURANCE_CIF">CIF</option>
                          </select>
                        </td>
                        <td
                          className={`px-1 py-1.5 text-center font-bold ${
                            isGreen ? "bg-[#82c91e]/35 text-[#1f5c3a]" : ""
                          }`}
                        >
                          {row.chargeBasis === "PER_SHIPMENT" ||
                          row.chargeBasis === "PER_CONTAINER" ? (
                            row.effectiveQty
                          ) : (
                            <CleanNumberInput
                              value={row.quantity}
                              onChange={(val) =>
                                setLocalCharges((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, quantity: val } : r,
                                  ),
                                )
                              }
                              className="w-10 rounded border border-[#d6cfc2] bg-white px-1 py-0.5 text-center font-mono"
                            />
                          )}
                        </td>
                        <td className="px-1 py-1.5">
                          <select
                            value={row.chargeBasis}
                            onChange={(e) =>
                              setLocalCharges((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? {
                                        ...r,
                                        chargeBasis: e.target
                                          .value as ChargeBasisType,
                                      }
                                    : r,
                                ),
                              )
                            }
                            className="rounded border border-[#d6cfc2] bg-white px-1 py-1 text-[11px]"
                          >
                            <option value="PER_SHIPMENT">Lô (Set)</option>
                            <option value="PER_CONTAINER">× Cont</option>
                            <option value="PER_DAY">Ngày</option>
                            <option value="MANUAL">Tay</option>
                          </select>
                        </td>
                        <td className="px-1.5 py-1.5 text-right">
                          <div className="inline-flex w-36 overflow-hidden rounded border border-[#d6cfc2] bg-white">
                            <CurrencyInput
                              value={row.rateAmount}
                              currency={row.currency}
                              onChange={(val) =>
                                setLocalCharges((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, rateAmount: val } : r,
                                  ),
                                )
                              }
                              className="min-w-0 flex-1 border-0 px-1.5 py-1 text-right font-mono focus:outline-none"
                            />
                            <select
                              value={row.currency}
                              onChange={(e) =>
                                setLocalCharges((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? {
                                          ...r,
                                          currency: e.target
                                            .value as CurrencyType,
                                        }
                                      : r,
                                  ),
                                )
                              }
                              className="border-l border-[#d6cfc2] bg-stone-50 px-1 py-1 text-[11px] font-bold"
                            >
                              <option value="USD">USD</option>
                              <option value="VND">VNĐ</option>
                            </select>
                          </div>
                        </td>
                        <td className="px-1 py-1.5 text-right">
                          <div className="inline-flex items-center overflow-hidden rounded border border-[#d6cfc2] bg-white">
                            <CleanNumberInput
                              value={
                                row.taxMode === "FIXED_AMOUNT"
                                  ? row.fixedVatAmount || 0
                                  : row.vatPct
                              }
                              max={
                                row.taxMode === "FIXED_AMOUNT" ? undefined : 20
                              }
                              onChange={(val) =>
                                setLocalCharges((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? row.taxMode === "FIXED_AMOUNT"
                                        ? { ...r, fixedVatAmount: val }
                                        : { ...r, vatPct: val }
                                      : r,
                                  ),
                                )
                              }
                              className="w-14 bg-white px-1 py-1 text-right font-mono focus:outline-none"
                            />
                            <select
                              value={row.taxMode || "PERCENT"}
                              onChange={(e) =>
                                setLocalCharges((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? {
                                          ...r,
                                          taxMode: e.target.value as
                                            | "PERCENT"
                                            | "FIXED_AMOUNT",
                                        }
                                      : r,
                                  ),
                                )
                              }
                              className="border-l border-[#d6cfc2] bg-stone-50 px-0.5 py-1 text-[10px] font-bold"
                            >
                              <option value="PERCENT">%</option>
                              <option value="FIXED_AMOUNT">₫</option>
                            </select>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-1.5 py-1.5 text-right font-mono tabular-nums">
                          {fmtVnd(row.netVnd)}
                        </td>
                        <td className="whitespace-nowrap px-1.5 py-1.5 text-right font-mono tabular-nums text-slate-500">
                          {fmtVnd(row.vatVnd)}
                        </td>
                        <td className="whitespace-nowrap px-1.5 py-1.5 text-right font-mono font-bold tabular-nums text-[#0d1b2a]">
                          {fmtVnd(row.totalVnd)}
                        </td>
                        <td className="px-0.5 py-1.5 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setLocalCharges((prev) =>
                                prev.filter((_, i) => i !== idx),
                              )
                            }
                            className="text-slate-400 hover:text-red-600"
                            aria-label="Xóa dòng phí"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-[#0d1b2a] bg-sky-50 font-extrabold text-[#0d1b2a]">
                    <td colSpan={6} className="px-1.5 py-2.5 text-right">
                      TỔNG CHI PHÍ NỘI ĐỊA + O.F
                    </td>
                    <td className="whitespace-nowrap px-1.5 py-2.5 text-right font-mono tabular-nums">
                      {fmtVnd(costing.chargesNetVnd)}
                    </td>
                    <td className="whitespace-nowrap px-1.5 py-2.5 text-right font-mono tabular-nums">
                      {fmtVnd(costing.chargesVatVnd)}
                    </td>
                    <td className="whitespace-nowrap px-1.5 py-2.5 text-right font-mono tabular-nums text-red-700">
                      {fmtVnd(costing.chargesGrandTotalVnd)}
                    </td>
                    <td></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Executive FOB / CFR / CIF & Margin Summary */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border-2 border-[#217d3d] bg-[#eef7f1] p-4">
              <div className="text-xs font-bold text-[#1f5c3a]">
                GIÁ FOB (Xưởng + Bao bì + Nội địa)
              </div>
              <div className="mt-1 text-lg font-extrabold text-[#0d1b2a]">
                {fmtVnd(costing.fobTotalVnd)} VNĐ
              </div>
              <div className="text-xs font-semibold text-[#217d3d]">
                ${fmtUsd(costing.fobTotalUsd)}
                {costing.fobUsdPerMt !== null &&
                  ` · $${fmtUsd(costing.fobUsdPerMt)}/MT`}
              </div>
            </div>

            <div className="rounded-xl border border-[#e9e2d5] bg-white p-4">
              <div className="text-xs font-bold text-slate-500">
                GIÁ CFR (FOB + Cước biển O.F)
              </div>
              <div className="mt-1 text-lg font-extrabold text-[#0d1b2a]">
                {fmtVnd(costing.cfrTotalVnd)} VNĐ
              </div>
              <div className="text-xs font-semibold text-slate-600">
                ${fmtUsd(costing.cfrTotalUsd)}
                {costing.cfrUsdPerMt !== null &&
                  ` · $${fmtUsd(costing.cfrUsdPerMt)}/MT`}
              </div>
            </div>

            <div className="rounded-xl border border-[#e9e2d5] bg-white p-4">
              <div className="text-xs font-bold text-slate-500">
                GIÁ CIF (CFR + Bảo hiểm)
              </div>
              <div className="mt-1 text-lg font-extrabold text-[#0d1b2a]">
                {fmtVnd(costing.cifTotalVnd)} VNĐ
              </div>
              <div className="text-xs font-semibold text-slate-600">
                ${fmtUsd(costing.cifTotalUsd)}
                {costing.cifUsdPerMt !== null &&
                  ` · $${fmtUsd(costing.cifUsdPerMt)}/MT`}
              </div>
            </div>

            <div className="rounded-xl border border-[#e9e2d5] bg-white p-4">
              <div className="text-xs font-bold text-slate-500">
                Lãi gộp ước tính ({sellingIncoterm})
              </div>
              {costing.estimatedProfitUsd !== null ? (
                <>
                  <div
                    className={`mt-1 text-lg font-extrabold ${
                      costing.estimatedProfitUsd >= 0
                        ? "text-[#217d3d]"
                        : "text-red-600"
                    }`}
                  >
                    ${fmtUsd(costing.estimatedProfitUsd)}
                  </div>
                  <div className="text-xs text-slate-600">
                    {fmtVnd(costing.estimatedProfitVnd || 0)} VNĐ
                  </div>
                </>
              ) : (
                <div className="mt-1 text-xs text-slate-400">
                  Nhập giá bán USD để tính lãi
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleSaveCosts}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#f26b1d] px-6 py-2.5 text-sm font-extrabold text-white hover:bg-[#d95b14]"
          >
            <Save className="h-4 w-4" />
            {saving ? "Đang lưu..." : "Lưu toàn bộ bảng Chi phí & FOB/CFR"}
          </button>
        </div>
      )}

      {/* TAB 4: STAGE 2 ACTUAL LOADING & 6 PHOTOS */}
      {tab === "actuals" && (
        <div className="space-y-5">
          {containers.map((c, contIdx) => (
            <div
              key={c.id}
              className="space-y-4 rounded-xl border border-[#e9e2d5] bg-white p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e9e2d5] pb-3">
                <h2 className="text-base font-extrabold text-[#0d1b2a]">
                  Container #{c.seqNo} ({containerType})
                </h2>
                <span className="text-xs font-semibold text-slate-500">
                  {c.photos.length}/6 ảnh đã tải lên
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Số Container thực tế
                  </label>
                  <input
                    type="text"
                    placeholder="VD: MSCU1234567"
                    value={c.containerNumber}
                    onChange={(e) =>
                      setContainers((prev) =>
                        prev.map((item, idx) =>
                          idx === contIdx
                            ? {
                                ...item,
                                containerNumber: e.target.value.toUpperCase(),
                              }
                            : item,
                        ),
                      )
                    }
                    className="w-full rounded-lg border border-[#d6cfc2] px-3 py-1.5 text-sm font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Số Seal niêm phong
                  </label>
                  <input
                    type="text"
                    placeholder="VD: VN987654"
                    value={c.sealNumber}
                    onChange={(e) =>
                      setContainers((prev) =>
                        prev.map((item, idx) =>
                          idx === contIdx
                            ? { ...item, sealNumber: e.target.value }
                            : item,
                        ),
                      )
                    }
                    className="w-full rounded-lg border border-[#d6cfc2] px-3 py-1.5 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Ngày đóng hàng
                  </label>
                  <DateInputVN
                    value={c.loadingDate}
                    onChange={(iso) =>
                      setContainers((prev) =>
                        prev.map((item, idx) =>
                          idx === contIdx
                            ? { ...item, loadingDate: iso }
                            : item,
                        ),
                      )
                    }
                  />
                </div>
              </div>

              {/* Actual Load Items (for Boss Report Loại 1..N | Net Weight 1..N) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">
                    Sản lượng thực đóng
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {canViewCosts && factoryCosts.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setContainers((prev) =>
                            prev.map((item, idx) => {
                              if (idx !== contIdx) return item;
                              const existingNames = new Set(
                                item.loadItems.map((li) =>
                                  li.skuLabel.toLowerCase(),
                                ),
                              );
                              const added = factoryCosts
                                .filter(
                                  (fc) =>
                                    fc.productName.trim().length > 0 &&
                                    !existingNames.has(
                                      fc.productName.trim().toLowerCase(),
                                    ),
                                )
                                .map((fc) => ({
                                  skuLabel: fc.productName.trim(),
                                  plannedQty: Math.round(fc.quantityKg / 10),
                                  actualQty: 0,
                                  unitNetWeightKg: 10,
                                }));
                              return added.length > 0
                                ? {
                                    ...item,
                                    loadItems: [...item.loadItems, ...added],
                                  }
                                : item;
                            }),
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-[#217d3d] bg-[#eef7f1] px-2.5 py-0.5 text-[11px] font-bold text-[#1f5c3a] hover:bg-[#217d3d] hover:text-white"
                      >
                        Lấy từ Giá xưởng
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setContainers((prev) =>
                          prev.map((item, idx) =>
                            idx === contIdx
                              ? {
                                  ...item,
                                  loadItems: [
                                    ...item.loadItems,
                                    {
                                      skuLabel: `Loại ${item.loadItems.length + 1}`,
                                      plannedQty: 0,
                                      actualQty: 0,
                                      unitNetWeightKg: 10,
                                    },
                                  ],
                                }
                              : item,
                          ),
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-full border border-[#0d1b2a] px-2.5 py-0.5 text-[11px] font-bold"
                    >
                      <Plus className="h-3 w-3" /> Thêm loại hàng
                    </button>
                  </div>
                </div>

                {c.loadItems.length > 0 && (
                  <>
                    {/* Mobile Card View (< md) for 1-thumb warehouse tallying + inline Camera */}
                    <div className="space-y-2.5 md:hidden">
                      {c.loadItems.map((li, liIdx) => {
                        const skuPhotos = c.photos.filter(
                          (p) =>
                            p.slotIndex >= 101 && p.caption === li.skuLabel,
                        );
                        return (
                          <div
                            key={liIdx}
                            className="space-y-2.5 rounded-xl border border-[#e9e2d5] bg-[#fffbf6] p-3"
                          >
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={li.skuLabel}
                                onChange={(e) =>
                                  setContainers((prev) =>
                                    prev.map((item, idx) =>
                                      idx === contIdx
                                        ? {
                                            ...item,
                                            loadItems: item.loadItems.map(
                                              (x, j) =>
                                                j === liIdx
                                                  ? {
                                                      ...x,
                                                      skuLabel: e.target.value,
                                                    }
                                                  : x,
                                            ),
                                          }
                                        : item,
                                    ),
                                  )
                                }
                                className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-[#d6cfc2] bg-white px-2.5 py-2 text-sm font-bold text-[#0d1b2a]"
                              />
                              <label
                                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#cbe3d4] bg-[#eef7f1] text-[#217d3d] active:bg-[#217d3d] active:text-white"
                                title="Chụp / thêm ảnh hàng hóa"
                              >
                                <Camera className="h-5 w-5" />
                                <input
                                  type="file"
                                  accept="image/*"
                                  capture="environment"
                                  multiple
                                  className="hidden"
                                  onChange={(e) => {
                                    if (
                                      e.target.files &&
                                      e.target.files.length > 0
                                    ) {
                                      handleRangePhotosUpload(
                                        contIdx,
                                        e.target.files,
                                        101,
                                        199,
                                        li.skuLabel,
                                      );
                                      e.target.value = "";
                                    }
                                  }}
                                />
                              </label>
                              <button
                                type="button"
                                onClick={() =>
                                  setContainers((prev) =>
                                    prev.map((item, idx) =>
                                      idx === contIdx
                                        ? {
                                            ...item,
                                            loadItems: item.loadItems.filter(
                                              (_, j) => j !== liIdx,
                                            ),
                                          }
                                        : item,
                                    ),
                                  )
                                }
                                aria-label="Xóa dòng hàng"
                                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border border-red-200 bg-white text-red-600 active:bg-red-50"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>

                            <div className="grid grid-cols-3 gap-2">
                              <div>
                                <div className="mb-0.5 text-[11px] font-semibold text-slate-500">
                                  Dự kiến (3D)
                                </div>
                                <CleanNumberInput
                                  value={li.plannedQty}
                                  onChange={(val) =>
                                    setContainers((prev) =>
                                      prev.map((item, idx) =>
                                        idx === contIdx
                                          ? {
                                              ...item,
                                              loadItems: item.loadItems.map(
                                                (x, j) =>
                                                  j === liIdx
                                                    ? { ...x, plannedQty: val }
                                                    : x,
                                              ),
                                            }
                                          : item,
                                      ),
                                    )
                                  }
                                  className="min-h-[42px] w-full rounded-lg border border-[#d6cfc2] bg-white px-2 py-1.5 text-right font-mono"
                                />
                              </div>
                              <div>
                                <div className="mb-0.5 text-[11px] font-bold text-[#217d3d]">
                                  Thực đóng
                                </div>
                                <CleanNumberInput
                                  value={li.actualQty}
                                  onChange={(val) =>
                                    setContainers((prev) =>
                                      prev.map((item, idx) =>
                                        idx === contIdx
                                          ? {
                                              ...item,
                                              loadItems: item.loadItems.map(
                                                (x, j) =>
                                                  j === liIdx
                                                    ? { ...x, actualQty: val }
                                                    : x,
                                              ),
                                            }
                                          : item,
                                      ),
                                    )
                                  }
                                  className="min-h-[42px] w-full rounded-lg border border-[#217d3d] bg-white px-2 py-1.5 text-right font-mono font-bold text-[#0d1b2a]"
                                />
                              </div>
                              <div>
                                <div className="mb-0.5 text-[11px] font-semibold text-slate-500">
                                  Net kg/kiện
                                </div>
                                <CleanNumberInput
                                  value={li.unitNetWeightKg}
                                  allowDecimal
                                  onChange={(val) =>
                                    setContainers((prev) =>
                                      prev.map((item, idx) =>
                                        idx === contIdx
                                          ? {
                                              ...item,
                                              loadItems: item.loadItems.map(
                                                (x, j) =>
                                                  j === liIdx
                                                    ? {
                                                        ...x,
                                                        unitNetWeightKg: val,
                                                      }
                                                    : x,
                                              ),
                                            }
                                          : item,
                                      ),
                                    )
                                  }
                                  className="min-h-[42px] w-full rounded-lg border border-[#d6cfc2] bg-white px-2 py-1.5 text-right font-mono"
                                />
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-2 border-t border-[#e9e2d5]/80 pt-2">
                              <span className="text-xs font-semibold text-slate-500">
                                Tổng Net Weight:
                              </span>
                              <span className="rounded-full bg-[#eef7f1] px-2.5 py-0.5 font-mono text-xs font-extrabold text-[#217d3d]">
                                {fmtVnd(li.actualQty * li.unitNetWeightKg)} kg
                              </span>
                            </div>

                            {skuPhotos.length > 0 && (
                              <div className="flex flex-wrap gap-2 pt-1">
                                {skuPhotos.map((ph) => (
                                  <div
                                    key={ph.slotIndex}
                                    className="relative h-12 w-12 shrink-0"
                                  >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={ph.url}
                                      alt={li.skuLabel}
                                      onClick={() =>
                                        setLightboxState({
                                          images: skuPhotos
                                            .filter((p) => Boolean(p.url))
                                            .map((p) => ({
                                              url: p.url!,
                                              caption: li.skuLabel,
                                            })),
                                          index: skuPhotos.findIndex(
                                            (p) => p.slotIndex === ph.slotIndex,
                                          ),
                                        })
                                      }
                                      className="h-12 w-12 cursor-zoom-in rounded-lg border border-slate-300 object-cover"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleDeletePhotoSlot(
                                          contIdx,
                                          ph.slotIndex,
                                        )
                                      }
                                      className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-[10px] font-bold text-white shadow-xs"
                                      aria-label="Xóa ảnh hàng hóa"
                                    >
                                      ×
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Desktop Table View (md+) */}
                    <div className="hidden overflow-x-auto md:block">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-[#e9e2d5] bg-[#fffbf6] font-semibold text-slate-600">
                            <th className="px-2 py-1.5">Tên loại hàng</th>
                            <th className="px-2 py-1.5 text-right">
                              Dự kiến (3D)
                            </th>
                            <th className="px-2 py-1.5 text-right">
                              Thực đóng
                            </th>
                            <th className="px-2 py-1.5 text-right">
                              Net kg/kiện
                            </th>
                            <th className="px-2 py-1.5 text-right">
                              Tổng Net (kg)
                            </th>
                            <th className="px-2 py-1.5"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100">
                          {c.loadItems.map((li, liIdx) => (
                            <tr key={liIdx}>
                              <td className="px-2 py-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <input
                                    type="text"
                                    value={li.skuLabel}
                                    onChange={(e) =>
                                      setContainers((prev) =>
                                        prev.map((item, idx) =>
                                          idx === contIdx
                                            ? {
                                                ...item,
                                                loadItems: item.loadItems.map(
                                                  (x, j) =>
                                                    j === liIdx
                                                      ? {
                                                          ...x,
                                                          skuLabel:
                                                            e.target.value,
                                                        }
                                                      : x,
                                                ),
                                              }
                                            : item,
                                        ),
                                      )
                                    }
                                    className="w-36 rounded border border-[#d6cfc2] px-2 py-1"
                                  />
                                  {/* Optional Inline Cargo Photo Thumbnails + Camera Icon */}
                                  {c.photos
                                    .filter(
                                      (p) =>
                                        p.slotIndex >= 101 &&
                                        p.caption === li.skuLabel,
                                    )
                                    .map((ph) => (
                                      <div
                                        key={ph.slotIndex}
                                        className="group relative h-8 w-8 shrink-0"
                                      >
                                        <img
                                          src={ph.url}
                                          alt={li.skuLabel}
                                          onClick={() =>
                                            setLightboxState({
                                              images: [
                                                {
                                                  url: ph.url!,
                                                  caption: li.skuLabel,
                                                },
                                              ],
                                              index: 0,
                                            })
                                          }
                                          className="h-8 w-8 cursor-zoom-in rounded border border-slate-300 object-cover"
                                        />
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleDeletePhotoSlot(
                                              contIdx,
                                              ph.slotIndex,
                                            )
                                          }
                                          className="absolute -right-1 -top-1 hidden rounded-full bg-red-600 px-1 text-[9px] font-bold text-white group-hover:block"
                                          title="Xóa ảnh hàng hóa"
                                        >
                                          ×
                                        </button>
                                      </div>
                                    ))}
                                  <label
                                    className="inline-flex cursor-pointer items-center justify-center rounded border border-[#cbe3d4] bg-[#eef7f1] p-1.5 text-[#217d3d] hover:bg-[#217d3d] hover:text-white"
                                    title="Chụp / thêm ảnh hàng hóa này (tùy chọn)"
                                  >
                                    <Camera className="h-3.5 w-3.5" />
                                    <input
                                      type="file"
                                      accept="image/*"
                                      multiple
                                      className="hidden"
                                      onChange={(e) => {
                                        if (
                                          e.target.files &&
                                          e.target.files.length > 0
                                        ) {
                                          handleRangePhotosUpload(
                                            contIdx,
                                            e.target.files,
                                            101,
                                            199,
                                            li.skuLabel,
                                          );
                                          e.target.value = "";
                                        }
                                      }}
                                    />
                                  </label>
                                </div>
                              </td>
                              <td className="px-2 py-1 text-right">
                                <CleanNumberInput
                                  value={li.plannedQty}
                                  onChange={(val) =>
                                    setContainers((prev) =>
                                      prev.map((item, idx) =>
                                        idx === contIdx
                                          ? {
                                              ...item,
                                              loadItems: item.loadItems.map(
                                                (x, j) =>
                                                  j === liIdx
                                                    ? { ...x, plannedQty: val }
                                                    : x,
                                              ),
                                            }
                                          : item,
                                      ),
                                    )
                                  }
                                  className="w-20 rounded border border-[#d6cfc2] px-2 py-1 text-right font-mono"
                                />
                              </td>
                              <td className="px-2 py-1 text-right">
                                <CleanNumberInput
                                  value={li.actualQty}
                                  onChange={(val) =>
                                    setContainers((prev) =>
                                      prev.map((item, idx) =>
                                        idx === contIdx
                                          ? {
                                              ...item,
                                              loadItems: item.loadItems.map(
                                                (x, j) =>
                                                  j === liIdx
                                                    ? { ...x, actualQty: val }
                                                    : x,
                                              ),
                                            }
                                          : item,
                                      ),
                                    )
                                  }
                                  className="w-20 rounded border border-[#d6cfc2] px-2 py-1 text-right font-mono font-bold"
                                />
                              </td>
                              <td className="px-2 py-1 text-right">
                                <CleanNumberInput
                                  value={li.unitNetWeightKg}
                                  allowDecimal
                                  onChange={(val) =>
                                    setContainers((prev) =>
                                      prev.map((item, idx) =>
                                        idx === contIdx
                                          ? {
                                              ...item,
                                              loadItems: item.loadItems.map(
                                                (x, j) =>
                                                  j === liIdx
                                                    ? {
                                                        ...x,
                                                        unitNetWeightKg: val,
                                                      }
                                                    : x,
                                              ),
                                            }
                                          : item,
                                      ),
                                    )
                                  }
                                  className="w-20 rounded border border-[#d6cfc2] px-2 py-1 text-right font-mono"
                                />
                              </td>
                              <td className="px-2 py-1 text-right font-bold text-[#217d3d]">
                                {fmtVnd(li.actualQty * li.unitNetWeightKg)} kg
                              </td>
                              <td className="px-2 py-1 text-right">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setContainers((prev) =>
                                      prev.map((item, idx) =>
                                        idx === contIdx
                                          ? {
                                              ...item,
                                              loadItems: item.loadItems.filter(
                                                (_, j) => j !== liIdx,
                                              ),
                                            }
                                          : item,
                                      ),
                                    )
                                  }
                                  className="text-slate-400 hover:text-red-600"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>

              {/* Phase 11: Row-by-Row Electronic Loading Log + Live 3D Container Visualizer */}
              <Tab4LoadingLog
                shipmentId={shipmentId}
                containerId={c.id}
                containerSeqNo={c.seqNo}
                containerType={containerType}
                charcoalNylonWrap={true}
                initialContainerNumber={c.containerNumber}
                initialSealNumber={c.sealNumber}
                initialLoadingDate={c.loadingDate}
                initialTruckPlate={c.truckPlate}
                initialDriverName={c.driverName}
                initialDriverPhone={c.driverPhone}
                initialSupervisorName={c.supervisorName}
                skuOptions={c.loadItems.map((li) => ({
                  skuLabel: li.skuLabel,
                  unitNetWeightKg: li.unitNetWeightKg,
                }))}
                catalogVariants={(catalog.categories || []).flatMap((cat) =>
                  cat.products.flatMap((prod) =>
                    prod.variants.map((v) => ({
                      skuLabel: v.name,
                      unitNetWeightKg: Number(v.netWeightKg) || 10,
                    })),
                  ),
                )}
                initialRows={c.loadingRows}
                canDeleteSavedRow={canViewCosts}
                onSaved={() => loadShipment(false)}
              />

              {/* Phase 11.1: Mobile-First Flexible Photo Galleries (0..10 Before & 0..10 After) */}
              {(() => {
                const beforePhotos = c.photos.filter(
                  (p) => p.slotIndex >= 11 && p.slotIndex <= 20,
                );
                const afterPhotos = c.photos.filter(
                  (p) => p.slotIndex >= 1 && p.slotIndex <= 10,
                );
                return (
                  <div className="space-y-4">
                    <MobilePhotoGallery
                      title="Giai đoạn 1 · Ảnh Trước khi đóng CONT"
                      subtitle="Upload tự do (tối đa 10 ảnh), hỗ trợ chụp trực tiếp bằng điện thoại, kéo thả hoặc bấm ← / → để đổi vị trí."
                      photos={beforePhotos}
                      maxPhotos={10}
                      onAddFiles={(files) =>
                        handleRangePhotosUpload(contIdx, files, 11, 20)
                      }
                      onReorder={(next) =>
                        handleReorderRangePhotos(contIdx, next, 11, 20)
                      }
                      onDelete={(slot) => handleDeletePhotoSlot(contIdx, slot)}
                      onPreview={(idx) =>
                        setLightboxState({
                          images: beforePhotos
                            .filter((p) => Boolean(p.url))
                            .map((p, i) => ({
                              url: p.url!,
                              caption: p.caption || `Trước đóng #${i + 1}`,
                            })),
                          index: idx,
                        })
                      }
                    />

                    <MobilePhotoGallery
                      title="Giai đoạn 2 · Ảnh Sau khi đóng CONT & Niêm phong"
                      subtitle="Upload tự do (tối đa 10 ảnh), hỗ trợ chụp trực tiếp bằng điện thoại, kéo thả hoặc bấm ← / → để đổi vị trí."
                      photos={afterPhotos}
                      maxPhotos={10}
                      onAddFiles={(files) =>
                        handleRangePhotosUpload(contIdx, files, 1, 10)
                      }
                      onReorder={(next) =>
                        handleReorderRangePhotos(contIdx, next, 1, 10)
                      }
                      onDelete={(slot) => handleDeletePhotoSlot(contIdx, slot)}
                      onPreview={(idx) =>
                        setLightboxState({
                          images: afterPhotos
                            .filter((p) => Boolean(p.url))
                            .map((p, i) => ({
                              url: p.url!,
                              caption: p.caption || `Sau đóng #${i + 1}`,
                            })),
                          index: idx,
                        })
                      }
                    />
                  </div>
                );
              })()}
            </div>
          ))}

          <button
            type="button"
            onClick={handleSaveActuals}
            disabled={saving}
            className="hidden items-center gap-1.5 rounded-full bg-[#217d3d] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#1a6531] lg:inline-flex"
          >
            <Save className="h-4 w-4" />
            {saving ? "Đang lưu..." : "Lưu đóng hàng thực tế & Ảnh"}
          </button>

          {/* Mobile Sticky Save Bar above MobileBottomNav */}
          <div className="h-16 lg:hidden" aria-hidden="true" />
          <StickyActionBar aboveBottomNav>
            <div className="min-w-0">
              <div className="text-[10px] font-semibold uppercase text-slate-500">
                Tổng thực đóng ({containers.length} CONT)
              </div>
              <div className="truncate font-mono text-sm font-extrabold text-[#217d3d]">
                {fmtVnd(
                  containers.reduce(
                    (sum, cont) =>
                      sum +
                      cont.loadItems.reduce(
                        (s, li) => s + li.actualQty * li.unitNetWeightKg,
                        0,
                      ),
                    0,
                  ),
                )}{" "}
                kg
              </div>
            </div>
            <button
              type="button"
              onClick={handleSaveActuals}
              disabled={saving}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-[#217d3d] px-4 py-2 text-xs font-bold text-white shadow-xs active:bg-[#1a6531] disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? "Đang lưu..." : "Lưu đóng hàng"}
            </button>
          </StickyActionBar>
        </div>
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
