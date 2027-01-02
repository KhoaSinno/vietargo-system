"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { apiFetch } from "@/lib/api-client";

export function SeedDemoShipmentsButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleSeed = async () => {
    setLoading(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{
        created: number;
        skipped: number;
      }>("/api/admin/shipments/seed-demo", { method: "POST" });
      if (!res.ok || !res.data) {
        setFeedback(res.error || "Không thể tạo dữ liệu mẫu");
        return;
      }
      if (res.data.created > 0) {
        setFeedback(`Đã thêm ${res.data.created} hồ sơ CONT mẫu.`);
        router.refresh();
      } else {
        setFeedback("Cả 3 hồ sơ CONT mẫu đã tồn tại.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {feedback && (
        <span className="rounded-full bg-[#eef7f1] px-3 py-1 text-xs font-semibold text-[#1f5c3a]">
          {feedback}
        </span>
      )}
      <button
        type="button"
        onClick={handleSeed}
        disabled={loading}
        className="inline-flex items-center gap-1.5 rounded-full border border-[#d5cfc4] bg-white px-3.5 py-2 text-xs font-bold text-[#0d1b2a] shadow-2xs transition hover:border-[#217d3d] hover:text-[#217d3d] disabled:opacity-60"
      >
        <Sparkles className="h-3.5 w-3.5 text-[#f26b1d]" />
        {loading ? "Đang tạo..." : "Dữ liệu mẫu"}
      </button>
    </div>
  );
}
