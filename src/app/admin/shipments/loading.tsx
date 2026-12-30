import React from "react";

export default function AdminShipmentsLoading() {
  return (
    <div className="space-y-5 animate-pulse">
      <div className="flex items-center justify-between gap-3">
        <div className="space-y-2">
          <div className="h-7 w-56 rounded-lg bg-stone-200" />
          <div className="h-4 w-80 max-w-full rounded bg-stone-100" />
        </div>
        <div className="h-9 w-40 rounded-full bg-stone-200" />
      </div>
      <div className="rounded-xl border border-[#e9e2d5] bg-white p-4 space-y-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-12 rounded-lg bg-stone-100" />
        ))}
      </div>
    </div>
  );
}
