"use client";

import React, { useEffect } from "react";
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={current.caption}
      onClick={onClose}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/85 p-4 backdrop-blur-xs print:hidden"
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
          </div>
        </div>
        <div className="flex items-center gap-2">
          <a
            href={current.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/25"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Mở ảnh gốc
          </a>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng xem ảnh"
            className="rounded-full bg-white/15 p-2 text-white transition hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Main Image + Prev/Next */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[82vh] w-full max-w-5xl items-center justify-center"
      >
        {images.length > 1 && (
          <button
            type="button"
            onClick={() => onChangeIndex((index - 1 + images.length) % images.length)}
            aria-label="Ảnh trước"
            className="absolute left-2 z-10 rounded-full bg-black/60 p-2.5 text-white transition hover:bg-black/80"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
        )}

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={current.url}
          alt={current.caption}
          className="max-h-[80vh] max-w-full rounded-lg object-contain shadow-2xl"
        />

        {images.length > 1 && (
          <button
            type="button"
            onClick={() => onChangeIndex((index + 1) % images.length)}
            aria-label="Ảnh tiếp theo"
            className="absolute right-2 z-10 rounded-full bg-black/60 p-2.5 text-white transition hover:bg-black/80"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        )}
      </div>
    </div>
  );
}
