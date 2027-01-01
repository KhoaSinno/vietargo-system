"use client";

import React, { useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight, ExternalLink, X } from "lucide-react";

export interface LightboxImageItem {
  url: string;
  caption: string;
}

interface ImageLightboxProps {
  images: LightboxImageItem[];
  index: number | null;
  onClose: () => void;
  onChangeIndex: (nextIndex: number) => void;
}

export function ImageLightbox({
  images,
  index,
  onClose,
  onChangeIndex,
}: ImageLightboxProps) {
  const isOpen = index !== null && images.length > 0 && index >= 0 && index < images.length;
  const touchStartXRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen || index === null) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft" && images.length > 1) {
        onChangeIndex((index - 1 + images.length) % images.length);
      } else if (e.key === "ArrowRight" && images.length > 1) {
        onChangeIndex((index + 1) % images.length);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, index, images.length, onClose, onChangeIndex]);

  if (!isOpen || index === null) return null;
  const current = images[index];

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null || images.length <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const delta = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(delta) < 45) return;
    if (delta > 0) {
      onChangeIndex((index - 1 + images.length) % images.length);
    } else {
      onChangeIndex((index + 1) % images.length);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={current.caption}
      onClick={onClose}
      className="fixed inset-0 z-50 flex h-[100dvh] flex-col items-center justify-center bg-black/90 p-3 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur-xs sm:p-4 print:hidden"
    >
      {/* Top Bar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="mb-3 flex w-full max-w-5xl items-center justify-between gap-3 text-white"
      >
        <div className="min-w-0">
          <div className="truncate text-sm font-bold">{current.caption}</div>
          <div className="text-xs text-white/65">
            Ảnh {index + 1} / {images.length}
            {images.length > 1 ? " · Vuốt trái/phải để chuyển" : ""}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <a
            href={current.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/25 sm:min-h-0"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Mở ảnh gốc</span>
            <span className="sm:hidden">Gốc</span>
          </a>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng xem ảnh"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25 sm:min-h-0 sm:min-w-0 sm:p-2"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Main Image + Prev/Next + Touch Swipe */}
      <div
        onClick={(e) => e.stopPropagation()}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="relative flex max-h-[82dvh] w-full max-w-5xl flex-1 items-center justify-center"
      >
        {images.length > 1 && (
          <button
            type="button"
            onClick={() => onChangeIndex((index - 1 + images.length) % images.length)}
            aria-label="Ảnh trước"
            className="absolute left-1.5 z-10 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-black/80 sm:left-2"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
        )}

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={current.url}
          alt={current.caption}
          className="max-h-[78dvh] max-w-full select-none rounded-lg object-contain shadow-2xl"
        />

        {images.length > 1 && (
          <button
            type="button"
            onClick={() => onChangeIndex((index + 1) % images.length)}
            aria-label="Ảnh tiếp theo"
            className="absolute right-1.5 z-10 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-black/80 sm:right-2"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        )}
      </div>
    </div>
  );
}
