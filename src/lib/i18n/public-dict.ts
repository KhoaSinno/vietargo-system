export type PublicLang = "vi" | "en";

export const PUBLIC_DICT = {
  vi: {
    navContainer: "Xếp Container",
    navPallet: "Xếp Pallet",
    navTracking: "Tracking",
    navAdmin: "Quản trị",
    containerTitle: "Tính xếp hàng vào container",
    palletTitle: "Xếp hàng lên pallet",
    trackingTitle: "Tra cứu Vận đơn & Lịch tàu",
    upsellHeading: "Gợi ý chốt chẵn Pallet (Mảng trái cây / hàng lẻ)",
    upsellMissing: (missing: number, targetPallets: number) =>
      `Còn thiếu ${missing} thùng để đủ ${targetPallets} pallet chẵn`,
    upsellAction: (targetQty: number) => `Chốt tròn ${targetQty} thùng`,
    upsellExact: (pallets: number) => `Đã chẵn đẹp ${pallets} pallet (100% đầy)`,
    phaataTitle: "Tra cứu Lịch tàu (Phaata)",
    phaataDesc:
      "Mở cổng lịch tàu trực tuyến Phaata để đối chiếu lịch tàu đi từ Cát Lái / Hải Phòng / Cái Mép.",
    phaataBtn: "Mở lịch tàu Phaata.com",
  },
  en: {
    navContainer: "Container 3D",
    navPallet: "Pallet 3D",
    navTracking: "Tracking",
    navAdmin: "Admin",
    containerTitle: "3D Container Load Calculator",
    palletTitle: "3D Pallet Load Optimizer",
    trackingTitle: "Shipment Tracking & Vessel Schedules",
    upsellHeading: "Full-Pallet Order Advisor (Dried Fruit / LCL)",
    upsellMissing: (missing: number, targetPallets: number) =>
      `Add ${missing} more units to complete ${targetPallets} full pallet${targetPallets > 1 ? "s" : ""}`,
    upsellAction: (targetQty: number) => `Round up to ${targetQty} units`,
    upsellExact: (pallets: number) =>
      `Exact fit: ${pallets} full pallet${pallets > 1 ? "s" : ""} (100% full)`,
    phaataTitle: "Vessel Schedule Lookup (Phaata)",
    phaataDesc:
      "Check live ocean schedules from Cat Lai / Hai Phong / Cai Mep on Phaata.",
    phaataBtn: "Open Phaata.com Schedules",
  },
} as const;
