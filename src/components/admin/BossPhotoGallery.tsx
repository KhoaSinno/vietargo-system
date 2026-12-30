"use client";

import React, { useState } from "react";
import { ZoomIn } from "lucide-react";
import { ImageLightbox } from "@/components/ui/ImageLightbox";

interface BossPhotoItem {
  slotIndex: number;
  caption: string;
  url: string;
}

export function BossPhotoGallery({ photos }: { photos: BossPhotoItem[] }) {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  return (
    <>
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 print:grid-cols-2 print:gap-4">
        {photos.map((ph, idx) => (
          <figure
            key={ph.slotIndex}
            className="print-avoid-break group relative overflow-hidden rounded-lg border border-slate-200 bg-white"
          >
            <button
              type="button"
              onClick={() => setLightboxIndex(idx)}
              className="relative block w-full cursor-zoom-in text-left print:cursor-default"
              title="Bấm để xem phóng to"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={ph.url}
                alt={ph.caption}
                className="h-48 w-full object-cover transition group-hover:brightness-95 print:h-56"
              />
              <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white opacity-0 transition group-hover:opacity-100 print:hidden">
                <ZoomIn className="h-3 w-3" /> Xem
              </span>
            </button>
            <figcaption className="border-t border-slate-100 bg-stone-50 px-2.5 py-1.5 text-center text-xs font-bold text-[#0d1b2a]">
              {ph.caption}
            </figcaption>
          </figure>
        ))}
      </div>

      <ImageLightbox
        images={photos.map((p) => ({ url: p.url, caption: p.caption }))}
        index={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onChangeIndex={setLightboxIndex}
      />
    </>
  );
}
