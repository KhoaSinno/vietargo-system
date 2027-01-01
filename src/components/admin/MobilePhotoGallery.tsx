"use client";

import React, { useRef, useState } from "react";
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  ImagePlus,
  Trash2,
} from "lucide-react";

export interface GalleryPhotoItem {
  slotIndex: number;
  caption: string | null;
  storageKey: string;
  url?: string;
}

interface MobilePhotoGalleryProps {
  title: string;
  subtitle?: string;
  photos: GalleryPhotoItem[];
  maxPhotos?: number;
  uploading?: boolean;
  onAddFiles: (files: FileList) => Promise<void> | void;
  onReorder: (nextOrdered: GalleryPhotoItem[]) => void;
  onDelete: (slotIndex: number) => void;
  onPreview: (index: number) => void;
}

/**
 * Mobile-first flexible photo gallery (0..10 photos):
 * - Separate "Chụp trực tiếp" (rear camera capture="environment") & "Chọn từ thư viện" (multi-select)
 * - Desktop HTML5 Drag-and-Drop reorder + Mobile 1-tap ← / → reorder buttons
 * - Add / Delete freely, Lightbox zoom on tap
 */
export function MobilePhotoGallery({
  title,
  subtitle,
  photos,
  maxPhotos = 10,
  uploading = false,
  onAddFiles,
  onReorder,
  onDelete,
  onPreview,
}: MobilePhotoGalleryProps) {
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  const remaining = Math.max(0, maxPhotos - photos.length);

  const moveItem = (from: number, to: number) => {
    if (to < 0 || to >= photos.length || from === to) return;
    const next = [...photos];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    onReorder(next);
  };

  return (
    <div className="space-y-2.5 rounded-xl border border-[#e9e2d5] bg-[#fffbf6]/70 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-[#0d1b2a]">
            <span>{title}</span>
            <span className="rounded-full bg-[#eef7f1] px-2 py-0.5 font-mono text-[11px] font-bold text-[#217d3d]">
              {photos.length}/{maxPhotos} ảnh
            </span>
          </div>
          {subtitle && <p className="mt-0.5 text-[11px] text-slate-500">{subtitle}</p>}
        </div>

        {/* 2 Dedicated Mobile-Friendly Triggers: Direct Camera + Multi-Select Gallery */}
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onAddFiles(e.target.files);
              }
              e.target.value = "";
            }}
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onAddFiles(e.target.files);
              }
              e.target.value = "";
            }}
          />

          <button
            type="button"
            disabled={uploading || remaining === 0}
            onClick={() => cameraInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#217d3d] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#196330] disabled:opacity-40"
          >
            <Camera className="h-3.5 w-3.5" />
            Chụp trực tiếp
          </button>
          <button
            type="button"
            disabled={uploading || remaining === 0}
            onClick={() => galleryInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#217d3d] bg-white px-3 py-1.5 text-xs font-bold text-[#217d3d] hover:bg-[#eef7f1] disabled:opacity-40"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            Chọn từ thư viện
          </button>
        </div>
      </div>

      {photos.length === 0 ? (
        <div className="rounded-lg border-2 border-dashed border-[#d6cfc2] bg-white py-5 text-center text-xs text-slate-500">
          Chưa có ảnh nào. Dùng nút <strong>Chụp trực tiếp</strong> hoặc{" "}
          <strong>Chọn từ thư viện</strong> (tối đa {maxPhotos} ảnh, tự tối ưu WebP).
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5">
          {photos.map((ph, idx) => (
            <div
              key={`${ph.slotIndex}-${ph.storageKey}`}
              draggable
              onDragStart={() => setDragIdx(idx)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragIdx !== null && dragIdx !== idx) {
                  moveItem(dragIdx, idx);
                }
                setDragIdx(null);
              }}
              onDragEnd={() => setDragIdx(null)}
              className={`group relative flex flex-col overflow-hidden rounded-lg border bg-white shadow-2xs transition ${
                dragIdx === idx
                  ? "border-[#217d3d] opacity-60 ring-2 ring-[#217d3d]/40"
                  : "border-[#e9e2d5] hover:border-[#217d3d]"
              }`}
            >
              {/* Top position badge + drag handle + delete */}
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-1.5 py-1 text-[10px]">
                <span className="inline-flex cursor-grab items-center gap-0.5 font-bold text-slate-700">
                  <GripVertical className="h-3 w-3 text-slate-400" />#{idx + 1}
                </span>
                <button
                  type="button"
                  onClick={() => onDelete(ph.slotIndex)}
                  className="rounded p-0.5 text-red-500 hover:bg-red-50 hover:text-red-700"
                  title="Xóa ảnh"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>

              {/* 9:16 Vertical Photo Preview */}
              {ph.url ? (
                <img
                  src={ph.url}
                  alt={ph.caption || `Ảnh ${idx + 1}`}
                  onClick={() => onPreview(idx)}
                  className="aspect-[9/16] w-full cursor-zoom-in object-cover"
                />
              ) : (
                <div className="flex aspect-[9/16] w-full items-center justify-center bg-slate-100 text-[10px] text-slate-400">
                  Đang tải...
                </div>
              )}

              {/* Touch-friendly Mobile Reorder Bar (← / →) */}
              <div className="flex items-center justify-between border-t border-slate-100 bg-white px-1 py-1">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveItem(idx, idx - 1)}
                  className="rounded p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-25"
                  title="Chuyển sang trái"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="truncate px-1 text-[10px] text-slate-500">
                  Vị trí {idx + 1}
                </span>
                <button
                  type="button"
                  disabled={idx === photos.length - 1}
                  onClick={() => moveItem(idx, idx + 1)}
                  className="rounded p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-25"
                  title="Chuyển sang phải"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
