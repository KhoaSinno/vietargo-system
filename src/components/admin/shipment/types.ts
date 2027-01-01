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
