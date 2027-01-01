"use client";

import React from "react";
import dynamic from "next/dynamic";
import { Camera, Plus, Save, Trash2 } from "lucide-react";
import { formatVnd as fmtVnd } from "@/lib/format";
import { DateInputVN } from "@/components/ui/DateInputVN";
import type { LightboxImageItem } from "@/components/ui/ImageLightbox";
import { CleanNumberInput } from "@/components/ui/NumericInputs";
import { StickyActionBar } from "@/components/ui/StickyActionBar";
import {
  MobilePhotoGallery,
  type GalleryPhotoItem,
} from "../MobilePhotoGallery";
import type { FactoryCostInputRow } from "@/lib/costing";
import type { CatalogLists, ContainerRow } from "./types";

const Tab4LoadingLog = dynamic(
  () => import("../Tab4LoadingLog").then((m) => m.Tab4LoadingLog),
  {
    ssr: false,
    loading: () => (
      <div className="rounded-xl border border-[#e9e2d5] bg-slate-50 p-6 text-center text-xs text-slate-500">
        Đang tải Nhật ký đóng hàng &amp; mô hình 3D...
      </div>
    ),
  },
);

export interface ShipmentTab4ActualsProps {
  shipmentId: string;
  containerType: string;
  canViewCosts: boolean;
  factoryCosts: FactoryCostInputRow[];
  catalog: CatalogLists;
  containers: ContainerRow[];
  setContainers: React.Dispatch<React.SetStateAction<ContainerRow[]>>;
  saving: boolean;
  handleRangePhotosUpload: (
    contIdx: number,
    files: FileList,
    minSlot: number,
    maxSlot: number,
    captionLabel?: string,
  ) => Promise<void>;
  handleReorderRangePhotos: (
    contIdx: number,
    nextOrdered: GalleryPhotoItem[],
    minSlot: number,
    maxSlot: number,
  ) => void;
  handleDeletePhotoSlot: (contIdx: number, slotIndex: number) => void;
  handleSaveActuals: () => Promise<void>;
  setLightboxState: React.Dispatch<
    React.SetStateAction<{ images: LightboxImageItem[]; index: number } | null>
  >;
  loadShipment: (withSpinner?: boolean) => Promise<void>;
}

export function ShipmentTab4Actuals({
  shipmentId,
  containerType,
  canViewCosts,
  factoryCosts,
  catalog,
  containers,
  setContainers,
  saving,
  handleRangePhotosUpload,
  handleReorderRangePhotos,
  handleDeletePhotoSlot,
  handleSaveActuals,
  setLightboxState,
  loadShipment,
}: ShipmentTab4ActualsProps) {
  return (
        <div className="space-y-5">
          {containers.map((c, contIdx) => (
            <div
              key={c.id}
              className="space-y-4 rounded-xl border border-[#e9e2d5] bg-white p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e9e2d5] pb-3">
                <h2 className="text-base font-extrabold text-[#0d1b2a]">
                  Container #{c.seqNo} ({containerType})
                </h2>
                <span className="text-xs font-semibold text-slate-500">
                  {c.photos.length}/6 ảnh đã tải lên
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Số Container thực tế
                  </label>
                  <input
                    type="text"
                    placeholder="VD: MSCU1234567"
                    value={c.containerNumber}
                    onChange={(e) =>
                      setContainers((prev) =>
                        prev.map((item, idx) =>
                          idx === contIdx
                            ? {
                                ...item,
                                containerNumber: e.target.value.toUpperCase(),
                              }
                            : item,
                        ),
                      )
                    }
                    className="w-full rounded-lg border border-[#d6cfc2] px-3 py-1.5 text-sm font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Số Seal niêm phong
                  </label>
                  <input
                    type="text"
                    placeholder="VD: VN987654"
                    value={c.sealNumber}
                    onChange={(e) =>
                      setContainers((prev) =>
                        prev.map((item, idx) =>
                          idx === contIdx
                            ? { ...item, sealNumber: e.target.value }
                            : item,
                        ),
                      )
                    }
                    className="w-full rounded-lg border border-[#d6cfc2] px-3 py-1.5 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Ngày đóng hàng
                  </label>
                  <DateInputVN
                    value={c.loadingDate}
                    onChange={(iso) =>
                      setContainers((prev) =>
                        prev.map((item, idx) =>
                          idx === contIdx
                            ? { ...item, loadingDate: iso }
                            : item,
                        ),
                      )
                    }
                  />
                </div>
              </div>

              {/* Actual Load Items (for Boss Report Loại 1..N | Net Weight 1..N) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">
                    Sản lượng thực đóng
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {canViewCosts && factoryCosts.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setContainers((prev) =>
                            prev.map((item, idx) => {
                              if (idx !== contIdx) return item;
                              const existingNames = new Set(
                                item.loadItems.map((li) =>
                                  li.skuLabel.toLowerCase(),
                                ),
                              );
                              const added = factoryCosts
                                .filter(
                                  (fc) =>
                                    fc.productName.trim().length > 0 &&
                                    !existingNames.has(
                                      fc.productName.trim().toLowerCase(),
                                    ),
                                )
                                .map((fc) => ({
                                  skuLabel: fc.productName.trim(),
                                  plannedQty: Math.round(fc.quantityKg / 10),
                                  actualQty: 0,
                                  unitNetWeightKg: 10,
                                }));
                              return added.length > 0
                                ? {
                                    ...item,
                                    loadItems: [...item.loadItems, ...added],
                                  }
                                : item;
                            }),
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-[#217d3d] bg-[#eef7f1] px-2.5 py-0.5 text-[11px] font-bold text-[#1f5c3a] hover:bg-[#217d3d] hover:text-white"
                      >
                        Lấy từ Giá xưởng
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setContainers((prev) =>
                          prev.map((item, idx) =>
                            idx === contIdx
                              ? {
                                  ...item,
                                  loadItems: [
                                    ...item.loadItems,
                                    {
                                      skuLabel: `Loại ${item.loadItems.length + 1}`,
                                      plannedQty: 0,
                                      actualQty: 0,
                                      unitNetWeightKg: 10,
                                    },
                                  ],
                                }
                              : item,
                          ),
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-full border border-[#0d1b2a] px-2.5 py-0.5 text-[11px] font-bold"
                    >
                      <Plus className="h-3 w-3" /> Thêm loại hàng
                    </button>
                  </div>
                </div>

                {c.loadItems.length > 0 && (
                  <>
                    {/* Mobile Card View (< md) for 1-thumb warehouse tallying + inline Camera */}
                    <div className="space-y-2.5 md:hidden">
                      {c.loadItems.map((li, liIdx) => {
                        const skuPhotos = c.photos.filter(
                          (p) =>
                            p.slotIndex >= 101 && p.caption === li.skuLabel,
                        );
                        return (
                          <div
                            key={liIdx}
                            className="space-y-2.5 rounded-xl border border-[#e9e2d5] bg-[#fffbf6] p-3"
                          >
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={li.skuLabel}
                                onChange={(e) =>
                                  setContainers((prev) =>
                                    prev.map((item, idx) =>
                                      idx === contIdx
                                        ? {
                                            ...item,
                                            loadItems: item.loadItems.map(
                                              (x, j) =>
                                                j === liIdx
                                                  ? {
                                                      ...x,
                                                      skuLabel: e.target.value,
                                                    }
                                                  : x,
                                            ),
                                          }
                                        : item,
                                    ),
                                  )
                                }
                                className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-[#d6cfc2] bg-white px-2.5 py-2 text-sm font-bold text-[#0d1b2a]"
                              />
                              <label
                                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#cbe3d4] bg-[#eef7f1] text-[#217d3d] active:bg-[#217d3d] active:text-white"
                                title="Chụp / thêm ảnh hàng hóa"
                              >
                                <Camera className="h-5 w-5" />
                                <input
                                  type="file"
                                  accept="image/*"
                                  capture="environment"
                                  multiple
                                  className="hidden"
                                  onChange={(e) => {
                                    if (
                                      e.target.files &&
                                      e.target.files.length > 0
                                    ) {
                                      handleRangePhotosUpload(
                                        contIdx,
                                        e.target.files,
                                        101,
                                        199,
                                        li.skuLabel,
                                      );
                                      e.target.value = "";
                                    }
                                  }}
                                />
                              </label>
                              <button
                                type="button"
                                onClick={() =>
                                  setContainers((prev) =>
                                    prev.map((item, idx) =>
                                      idx === contIdx
                                        ? {
                                            ...item,
                                            loadItems: item.loadItems.filter(
                                              (_, j) => j !== liIdx,
                                            ),
                                          }
                                        : item,
                                    ),
                                  )
                                }
                                aria-label="Xóa dòng hàng"
                                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border border-red-200 bg-white text-red-600 active:bg-red-50"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>

                            <div className="grid grid-cols-3 gap-2">
                              <div>
                                <div className="mb-0.5 text-[11px] font-semibold text-slate-500">
                                  Dự kiến (3D)
                                </div>
                                <CleanNumberInput
                                  value={li.plannedQty}
                                  onChange={(val) =>
                                    setContainers((prev) =>
                                      prev.map((item, idx) =>
                                        idx === contIdx
                                          ? {
                                              ...item,
                                              loadItems: item.loadItems.map(
                                                (x, j) =>
                                                  j === liIdx
                                                    ? { ...x, plannedQty: val }
                                                    : x,
                                              ),
                                            }
                                          : item,
                                      ),
                                    )
                                  }
                                  className="min-h-[42px] w-full rounded-lg border border-[#d6cfc2] bg-white px-2 py-1.5 text-right font-mono"
                                />
                              </div>
                              <div>
                                <div className="mb-0.5 text-[11px] font-bold text-[#217d3d]">
                                  Thực đóng
                                </div>
                                <CleanNumberInput
                                  value={li.actualQty}
                                  onChange={(val) =>
                                    setContainers((prev) =>
                                      prev.map((item, idx) =>
                                        idx === contIdx
                                          ? {
                                              ...item,
                                              loadItems: item.loadItems.map(
                                                (x, j) =>
                                                  j === liIdx
                                                    ? { ...x, actualQty: val }
                                                    : x,
                                              ),
                                            }
                                          : item,
                                      ),
                                    )
                                  }
                                  className="min-h-[42px] w-full rounded-lg border border-[#217d3d] bg-white px-2 py-1.5 text-right font-mono font-bold text-[#0d1b2a]"
                                />
                              </div>
                              <div>
                                <div className="mb-0.5 text-[11px] font-semibold text-slate-500">
                                  Net kg/kiện
                                </div>
                                <CleanNumberInput
                                  value={li.unitNetWeightKg}
                                  allowDecimal
                                  onChange={(val) =>
                                    setContainers((prev) =>
                                      prev.map((item, idx) =>
                                        idx === contIdx
                                          ? {
                                              ...item,
                                              loadItems: item.loadItems.map(
                                                (x, j) =>
                                                  j === liIdx
                                                    ? {
                                                        ...x,
                                                        unitNetWeightKg: val,
                                                      }
                                                    : x,
                                              ),
                                            }
                                          : item,
                                      ),
                                    )
                                  }
                                  className="min-h-[42px] w-full rounded-lg border border-[#d6cfc2] bg-white px-2 py-1.5 text-right font-mono"
                                />
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-2 border-t border-[#e9e2d5]/80 pt-2">
                              <span className="text-xs font-semibold text-slate-500">
                                Tổng Net Weight:
                              </span>
                              <span className="rounded-full bg-[#eef7f1] px-2.5 py-0.5 font-mono text-xs font-extrabold text-[#217d3d]">
                                {fmtVnd(li.actualQty * li.unitNetWeightKg)} kg
                              </span>
                            </div>

                            {skuPhotos.length > 0 && (
                              <div className="flex flex-wrap gap-2 pt-1">
                                {skuPhotos.map((ph) => (
                                  <div
                                    key={ph.slotIndex}
                                    className="relative h-12 w-12 shrink-0"
                                  >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={ph.url}
                                      alt={li.skuLabel}
                                      onClick={() =>
                                        setLightboxState({
                                          images: skuPhotos
                                            .filter((p) => Boolean(p.url))
                                            .map((p) => ({
                                              url: p.url!,
                                              caption: li.skuLabel,
                                            })),
                                          index: skuPhotos.findIndex(
                                            (p) => p.slotIndex === ph.slotIndex,
                                          ),
                                        })
                                      }
                                      className="h-12 w-12 cursor-zoom-in rounded-lg border border-slate-300 object-cover"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleDeletePhotoSlot(
                                          contIdx,
                                          ph.slotIndex,
                                        )
                                      }
                                      className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-[10px] font-bold text-white shadow-xs"
                                      aria-label="Xóa ảnh hàng hóa"
                                    >
                                      ×
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Desktop Table View (md+) */}
                    <div className="hidden overflow-x-auto md:block">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-[#e9e2d5] bg-[#fffbf6] font-semibold text-slate-600">
                            <th className="px-2 py-1.5">Tên loại hàng</th>
                            <th className="px-2 py-1.5 text-right">
                              Dự kiến (3D)
                            </th>
                            <th className="px-2 py-1.5 text-right">
                              Thực đóng
                            </th>
                            <th className="px-2 py-1.5 text-right">
                              Net kg/kiện
                            </th>
                            <th className="px-2 py-1.5 text-right">
                              Tổng Net (kg)
                            </th>
                            <th className="px-2 py-1.5"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100">
                          {c.loadItems.map((li, liIdx) => (
                            <tr key={liIdx}>
                              <td className="px-2 py-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <input
                                    type="text"
                                    value={li.skuLabel}
                                    onChange={(e) =>
                                      setContainers((prev) =>
                                        prev.map((item, idx) =>
                                          idx === contIdx
                                            ? {
                                                ...item,
                                                loadItems: item.loadItems.map(
                                                  (x, j) =>
                                                    j === liIdx
                                                      ? {
                                                          ...x,
                                                          skuLabel:
                                                            e.target.value,
                                                        }
                                                      : x,
                                                ),
                                              }
                                            : item,
                                        ),
                                      )
                                    }
                                    className="w-36 rounded border border-[#d6cfc2] px-2 py-1"
                                  />
                                  {/* Optional Inline Cargo Photo Thumbnails + Camera Icon */}
                                  {c.photos
                                    .filter(
                                      (p) =>
                                        p.slotIndex >= 101 &&
                                        p.caption === li.skuLabel,
                                    )
                                    .map((ph) => (
                                      <div
                                        key={ph.slotIndex}
                                        className="group relative h-8 w-8 shrink-0"
                                      >
                                        <img
                                          src={ph.url}
                                          alt={li.skuLabel}
                                          onClick={() =>
                                            setLightboxState({
                                              images: [
                                                {
                                                  url: ph.url!,
                                                  caption: li.skuLabel,
                                                },
                                              ],
                                              index: 0,
                                            })
                                          }
                                          className="h-8 w-8 cursor-zoom-in rounded border border-slate-300 object-cover"
                                        />
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleDeletePhotoSlot(
                                              contIdx,
                                              ph.slotIndex,
                                            )
                                          }
                                          className="absolute -right-1 -top-1 hidden rounded-full bg-red-600 px-1 text-[9px] font-bold text-white group-hover:block"
                                          title="Xóa ảnh hàng hóa"
                                        >
                                          ×
                                        </button>
                                      </div>
                                    ))}
                                  <label
                                    className="inline-flex cursor-pointer items-center justify-center rounded border border-[#cbe3d4] bg-[#eef7f1] p-1.5 text-[#217d3d] hover:bg-[#217d3d] hover:text-white"
                                    title="Chụp / thêm ảnh hàng hóa này (tùy chọn)"
                                  >
                                    <Camera className="h-3.5 w-3.5" />
                                    <input
                                      type="file"
                                      accept="image/*"
                                      multiple
                                      className="hidden"
                                      onChange={(e) => {
                                        if (
                                          e.target.files &&
                                          e.target.files.length > 0
                                        ) {
                                          handleRangePhotosUpload(
                                            contIdx,
                                            e.target.files,
                                            101,
                                            199,
                                            li.skuLabel,
                                          );
                                          e.target.value = "";
                                        }
                                      }}
                                    />
                                  </label>
                                </div>
                              </td>
                              <td className="px-2 py-1 text-right">
                                <CleanNumberInput
                                  value={li.plannedQty}
                                  onChange={(val) =>
                                    setContainers((prev) =>
                                      prev.map((item, idx) =>
                                        idx === contIdx
                                          ? {
                                              ...item,
                                              loadItems: item.loadItems.map(
                                                (x, j) =>
                                                  j === liIdx
                                                    ? { ...x, plannedQty: val }
                                                    : x,
                                              ),
                                            }
                                          : item,
                                      ),
                                    )
                                  }
                                  className="w-20 rounded border border-[#d6cfc2] px-2 py-1 text-right font-mono"
                                />
                              </td>
                              <td className="px-2 py-1 text-right">
                                <CleanNumberInput
                                  value={li.actualQty}
                                  onChange={(val) =>
                                    setContainers((prev) =>
                                      prev.map((item, idx) =>
                                        idx === contIdx
                                          ? {
                                              ...item,
                                              loadItems: item.loadItems.map(
                                                (x, j) =>
                                                  j === liIdx
                                                    ? { ...x, actualQty: val }
                                                    : x,
                                              ),
                                            }
                                          : item,
                                      ),
                                    )
                                  }
                                  className="w-20 rounded border border-[#d6cfc2] px-2 py-1 text-right font-mono font-bold"
                                />
                              </td>
                              <td className="px-2 py-1 text-right">
                                <CleanNumberInput
                                  value={li.unitNetWeightKg}
                                  allowDecimal
                                  onChange={(val) =>
                                    setContainers((prev) =>
                                      prev.map((item, idx) =>
                                        idx === contIdx
                                          ? {
                                              ...item,
                                              loadItems: item.loadItems.map(
                                                (x, j) =>
                                                  j === liIdx
                                                    ? {
                                                        ...x,
                                                        unitNetWeightKg: val,
                                                      }
                                                    : x,
                                              ),
                                            }
                                          : item,
                                      ),
                                    )
                                  }
                                  className="w-20 rounded border border-[#d6cfc2] px-2 py-1 text-right font-mono"
                                />
                              </td>
                              <td className="px-2 py-1 text-right font-bold text-[#217d3d]">
                                {fmtVnd(li.actualQty * li.unitNetWeightKg)} kg
                              </td>
                              <td className="px-2 py-1 text-right">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setContainers((prev) =>
                                      prev.map((item, idx) =>
                                        idx === contIdx
                                          ? {
                                              ...item,
                                              loadItems: item.loadItems.filter(
                                                (_, j) => j !== liIdx,
                                              ),
                                            }
                                          : item,
                                      ),
                                    )
                                  }
                                  className="text-slate-400 hover:text-red-600"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>

              {/* Phase 11: Row-by-Row Electronic Loading Log + Live 3D Container Visualizer */}
              <Tab4LoadingLog
                shipmentId={shipmentId}
                containerId={c.id}
                containerSeqNo={c.seqNo}
                containerType={containerType}
                charcoalNylonWrap={true}
                initialContainerNumber={c.containerNumber}
                initialSealNumber={c.sealNumber}
                initialLoadingDate={c.loadingDate}
                initialTruckPlate={c.truckPlate}
                initialDriverName={c.driverName}
                initialDriverPhone={c.driverPhone}
                initialSupervisorName={c.supervisorName}
                skuOptions={c.loadItems.map((li) => ({
                  skuLabel: li.skuLabel,
                  unitNetWeightKg: li.unitNetWeightKg,
                }))}
                catalogVariants={(catalog.categories || []).flatMap((cat) =>
                  cat.products.flatMap((prod) =>
                    prod.variants.map((v) => ({
                      skuLabel: v.name,
                      unitNetWeightKg: Number(v.netWeightKg) || 10,
                    })),
                  ),
                )}
                initialRows={c.loadingRows}
                canDeleteSavedRow={canViewCosts}
                onSaved={() => loadShipment(false)}
              />

              {/* Phase 11.1: Mobile-First Flexible Photo Galleries (0..10 Before & 0..10 After) */}
              {(() => {
                const beforePhotos = c.photos.filter(
                  (p) => p.slotIndex >= 11 && p.slotIndex <= 20,
                );
                const afterPhotos = c.photos.filter(
                  (p) => p.slotIndex >= 1 && p.slotIndex <= 10,
                );
                return (
                  <div className="space-y-4">
                    <MobilePhotoGallery
                      title="Giai đoạn 1 · Ảnh Trước khi đóng CONT"
                      subtitle="Upload tự do (tối đa 10 ảnh), hỗ trợ chụp trực tiếp bằng điện thoại, kéo thả hoặc bấm ← / → để đổi vị trí."
                      photos={beforePhotos}
                      maxPhotos={10}
                      onAddFiles={(files) =>
                        handleRangePhotosUpload(contIdx, files, 11, 20)
                      }
                      onReorder={(next) =>
                        handleReorderRangePhotos(contIdx, next, 11, 20)
                      }
                      onDelete={(slot) => handleDeletePhotoSlot(contIdx, slot)}
                      onPreview={(idx) =>
                        setLightboxState({
                          images: beforePhotos
                            .filter((p) => Boolean(p.url))
                            .map((p, i) => ({
                              url: p.url!,
                              caption: p.caption || `Trước đóng #${i + 1}`,
                            })),
                          index: idx,
                        })
                      }
                    />

                    <MobilePhotoGallery
                      title="Giai đoạn 2 · Ảnh Sau khi đóng CONT & Niêm phong"
                      subtitle="Upload tự do (tối đa 10 ảnh), hỗ trợ chụp trực tiếp bằng điện thoại, kéo thả hoặc bấm ← / → để đổi vị trí."
                      photos={afterPhotos}
                      maxPhotos={10}
                      onAddFiles={(files) =>
                        handleRangePhotosUpload(contIdx, files, 1, 10)
                      }
                      onReorder={(next) =>
                        handleReorderRangePhotos(contIdx, next, 1, 10)
                      }
                      onDelete={(slot) => handleDeletePhotoSlot(contIdx, slot)}
                      onPreview={(idx) =>
                        setLightboxState({
                          images: afterPhotos
                            .filter((p) => Boolean(p.url))
                            .map((p, i) => ({
                              url: p.url!,
                              caption: p.caption || `Sau đóng #${i + 1}`,
                            })),
                          index: idx,
                        })
                      }
                    />
                  </div>
                );
              })()}
            </div>
          ))}

          <button
            type="button"
            onClick={handleSaveActuals}
            disabled={saving}
            className="hidden items-center gap-1.5 rounded-full bg-[#217d3d] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#1a6531] lg:inline-flex"
          >
            <Save className="h-4 w-4" />
            {saving ? "Đang lưu..." : "Lưu đóng hàng thực tế & Ảnh"}
          </button>

          {/* Mobile Sticky Save Bar above MobileBottomNav */}
          <div className="h-16 lg:hidden" aria-hidden="true" />
          <StickyActionBar aboveBottomNav>
            <div className="min-w-0">
              <div className="text-[10px] font-semibold uppercase text-slate-500">
                Tổng thực đóng ({containers.length} CONT)
              </div>
              <div className="truncate font-mono text-sm font-extrabold text-[#217d3d]">
                {fmtVnd(
                  containers.reduce(
                    (sum, cont) =>
                      sum +
                      cont.loadItems.reduce(
                        (s, li) => s + li.actualQty * li.unitNetWeightKg,
                        0,
                      ),
                    0,
                  ),
                )}{" "}
                kg
              </div>
            </div>
            <button
              type="button"
              onClick={handleSaveActuals}
              disabled={saving}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-[#217d3d] px-4 py-2 text-xs font-bold text-white shadow-xs active:bg-[#1a6531] disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? "Đang lưu..." : "Lưu đóng hàng"}
            </button>
          </StickyActionBar>
        </div>
  );
}
