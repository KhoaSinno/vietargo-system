import React from "react";

export default function AdminLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="space-y-2">
        <div className="h-7 w-64 rounded-lg bg-stone-200" />
        <div className="h-4 w-96 max-w-full rounded bg-stone-100" />
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-24 rounded-xl border border-[#e9e2d5] bg-white p-4">
            <div className="h-3 w-20 rounded bg-stone-200" />
            <div className="mt-3 h-7 w-12 rounded bg-stone-200" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-24 rounded-xl border border-[#e9e2d5] bg-white p-4" />
        ))}
      </div>
    </div>
  );
}
