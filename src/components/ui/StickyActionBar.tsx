"use client";

import React from "react";

interface StickyActionBarProps {
  children: React.ReactNode;
  /** Set true inside /admin/* so bar floats cleanly above MobileBottomNav (64px) */
  aboveBottomNav?: boolean;
}

export function StickyActionBar({
  children,
  aboveBottomNav = true,
}: StickyActionBarProps) {
  return (
    <div
      className={`mobile-keyboard-hide fixed inset-x-0 z-30 border-t border-[#e9e2d5] bg-white/95 px-3 py-2 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] backdrop-blur-md lg:hidden print:hidden ${
        aboveBottomNav
          ? "bottom-[calc(4rem+env(safe-area-inset-bottom))]"
          : "bottom-0 pb-[calc(0.5rem+env(safe-area-inset-bottom))]"
      }`}
    >
      <div className="mx-auto flex max-w-lg items-center justify-between gap-2">
        {children}
      </div>
    </div>
  );
}
