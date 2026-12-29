import React from "react";
import { Database } from "lucide-react";

export default function AdminCatalogPage() {
  return (
    <div className="rounded-xl border border-[#e9e2d5] bg-white p-6">
      <div className="flex items-center gap-2.5">
        <Database className="h-5 w-5 text-[#217d3d]" />
        <h1 className="text-xl font-extrabold text-[#0d1b2a]">
          Danh mục Sản phẩm, Biến thể, Nhà cung cấp &amp; Hãng tàu
        </h1>
      </div>
      <p className="mt-2 text-sm text-slate-600">
        Trang quản trị Master Data (Than đòn/sì ke, Than cục/pha trộn, Nhà cung cấp, Hãng tàu, Kho đóng hàng) sẽ được hoàn thiện ở Phase 3.
      </p>
    </div>
  );
}
