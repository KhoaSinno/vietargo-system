import React from "react";
import { Ship } from "lucide-react";

export default function TrackingPage() {
  return (
    <div className="mx-auto max-w-2xl rounded-xl border border-[#e9e2d5] bg-white p-8 text-center">
      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-[#eef7f1] text-[#217d3d]">
        <Ship className="h-6 w-6" />
      </div>
      <h1 className="text-2xl font-extrabold text-[#0d1b2a]">
        Tra cứu hành trình đơn hàng VietArgo
      </h1>
      <p className="mt-2 text-sm text-slate-600">
        Nhập số Bill of Lading (B/L) hoặc số Container để theo dõi lộ trình tàu (sẽ kích hoạt đầy đủ ở Phase 4).
      </p>
    </div>
  );
}
