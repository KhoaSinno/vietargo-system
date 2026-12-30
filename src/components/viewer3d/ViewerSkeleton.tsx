import React from "react";

export function ViewerSkeleton({ heightClass = "h-[270px] sm:h-[380px] md:h-[420px]" }: { heightClass?: string }) {
  return (
    <div
      className={`flex w-full animate-pulse items-center justify-center rounded-lg border border-[#d6dde6] bg-[#dde4ec] ${heightClass}`}
    >
      <div className="rounded-full bg-white/80 px-4 py-1.5 text-xs font-semibold text-slate-600 shadow-2xs">
        Đang tải mô phỏng 3D...
      </div>
    </div>
  );
}
