import React from "react";

export default function PrintBossLoading() {
  return (
    <div className="mx-auto max-w-5xl animate-pulse space-y-5">
      <div className="flex items-center justify-between rounded-xl border border-[#e9e2d5] bg-white p-3.5">
        <div className="h-7 w-48 rounded-lg bg-stone-200" />
        <div className="flex gap-2">
          <div className="h-8 w-28 rounded-full bg-stone-200" />
          <div className="h-8 w-28 rounded-full bg-[#217d3d]/25" />
        </div>
      </div>

      <div className="space-y-4 rounded-xl border border-[#e9e2d5] bg-white p-6">
        <div className="h-6 w-72 rounded bg-stone-200" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-16 rounded-lg bg-stone-100" />
          ))}
        </div>
        <div className="h-32 rounded-lg bg-stone-100" />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-44 rounded-lg bg-stone-100" />
          ))}
        </div>
      </div>
    </div>
  );
}
