import type { calculateShipmentCosting } from "@/lib/costing";
import type { ContainerLoadingRowDto } from "../Tab4LoadingLog";

export interface ContainerPhotoRow {
  slotIndex: number;
  caption: string | null;
  storageKey: string;
  url?: string;
}

export interface ContainerLoadItemRow {
  skuLabel: string;
  plannedQty: number;
  actualQty: number;
  unitNetWeightKg: number;
}

export interface ContainerRow {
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

export interface CatalogLists {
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

export interface PackagingSkuOption {
  id: string;
  skuCode: string;
  name: string;
  balanceQty: number;
  defaultUnitPrice: string | number;
}

export type WorkspaceTab = "overview" | "factory" | "local" | "actuals";

export type ShipmentCostingResult = ReturnType<typeof calculateShipmentCosting>;

export const SHIPMENT_STAGE_STYLES: Record<
  string,
  { label: string; badgeCls: string; selectCls: string }
> = {
  PLANNING: {
    label: "GĐ 1 · Dự toán",
    badgeCls: "bg-sky-100 text-sky-900",
    selectCls: "border-sky-300 bg-sky-100 text-sky-900",
  },
  LOADING: {
    label: "Đang đóng hàng",
    badgeCls: "bg-amber-100 text-amber-900",
    selectCls: "border-amber-300 bg-amber-100 text-amber-900",
  },
  EXPORTED: {
    label: "GĐ 2 · Đã xuất",
    badgeCls: "bg-[#eef7f1] text-[#217d3d]",
    selectCls: "border-[#217d3d]/40 bg-[#eef7f1] text-[#217d3d]",
  },
  IN_TRANSIT: {
    label: "Đang vận chuyển",
    badgeCls: "bg-indigo-100 text-indigo-900",
    selectCls: "border-indigo-300 bg-indigo-100 text-indigo-900",
  },
  DELIVERED: {
    label: "Đã giao hàng",
    badgeCls: "bg-emerald-200 text-emerald-950",
    selectCls: "border-emerald-400 bg-emerald-200 text-emerald-950",
  },
};
