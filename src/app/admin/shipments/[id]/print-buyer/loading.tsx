import React from "react";

export default function PrintBuyerLoading() {
  return (
    <div className="mx-auto max-w-4xl animate-pulse space-y-5">
      <div className="flex items-center justify-between rounded-xl border border-[#e9e2d5] bg-white p-3.5">
        <div className="h-7 w-48 rounded-lg bg-stone-200" />
        <div className="flex gap-2">
          <div className="h-8 w-28 rounded-full bg-stone-200" />
          <div className="h-8 w-28 rounded-full bg-[#217d3d]/25" />
        </div>
      </div>

      <div className="space-y-4 rounded-xl border border-[#e9e2d5] bg-white p-6">
        <div className="h-6 w-64 rounded bg-stone-200" />
        <div className="h-40 rounded-lg bg-stone-100" />
      </div>
    </div>
  );
}
