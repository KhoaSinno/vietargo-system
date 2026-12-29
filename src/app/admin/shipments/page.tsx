import React from "react";
import { Package } from "lucide-react";

export default function AdminShipmentsPage() {
  return (
    <div className="rounded-xl border border-[#e9e2d5] bg-white p-6">
      <div className="flex items-center gap-2.5">
        <Package className="h-5 w-5 text-[#217d3d]" />
        <h1 className="text-xl font-extrabold text-[#0d1b2a]">
          Quản lý Hồ sơ CONT (Giai đoạn 1 → Giai đoạn 2)
        </h1>
      </div>
      <p className="mt-2 text-sm text-slate-600">
        Module khởi tạo CONT, tính giá vốn FOB/CFR/CIF, tỷ giá 2 mốc và upload 6 ảnh đóng CONT sẽ được triển khai ở Phase 3.
      </p>
    </div>
  );
}
