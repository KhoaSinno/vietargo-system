"use client";

import React, { useState } from "react";
import { Lock, Move3d } from "lucide-react";

interface TouchSafe3DWrapperProps {
  children: React.ReactNode;
  className?: string;
  unlockLabel?: string;
  lockLabel?: string;
}

/**
 * Wraps Three.js OrbitControls canvases so vertical finger scrolling on mobile/tablet
 * is never hijacked by the 3D viewport. Desktop (`lg:`) stays directly interactive.
 */
export function TouchSafe3DWrapper({
  children,
  className = "",
  unlockLabel = "Chạm để xoay 3D",
  lockLabel = "Khóa xoay",
}: TouchSafe3DWrapperProps) {
  const [unlocked, setUnlocked] = useState(false);

  return (
    <div className={`relative w-full ${className}`}>
      {children}

      {/* Mobile/tablet touch guard: locked by default so vertical scroll works smoothly */}
      {!unlocked && (
        <div
          className="absolute inset-0 z-10 flex items-end justify-center rounded-xl bg-gradient-to-t from-black/20 via-transparent to-transparent pb-3 lg:hidden print:hidden"
          style={{ touchAction: "pan-y" }}
        >
          <button
            type="button"
            onClick={() => setUnlocked(true)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0d1b2a]/85 px-4 py-2 text-xs font-bold text-white shadow-lg backdrop-blur-xs transition active:scale-95"
          >
            <Move3d className="h-4 w-4 text-emerald-300" />
            {unlockLabel}
          </button>
        </div>
      )}

      {unlocked && (
        <button
          type="button"
          onClick={() => setUnlocked(false)}
          className="absolute right-2.5 top-2.5 z-20 inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#0d1b2a]/85 px-3 py-1.5 text-xs font-bold text-white shadow-lg backdrop-blur-xs transition active:scale-95 lg:hidden print:hidden"
        >
          <Lock className="h-3.5 w-3.5 text-amber-300" />
          {lockLabel}
        </button>
      )}
    </div>
  );
}
