import React from "react";
import { notFound, redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { resolveMediaUrl } from "@/lib/storage";
import type { ActualRowSkuEntry } from "@/engine/actual-row-builder";
import { LoadingReportView } from "@/components/admin/LoadingReportView";

export const dynamic = "force-dynamic";

/**
 * Separate 2-Page A4 Container Loading Report (Vietnamese — Boss/Internal)
 * - Includes auto-rendered Row-by-Row 3D Container diagram at the top of Page 1
 * - Strictly ZERO costing / pricing / FX fields fetched from Prisma
 */
export default async function PrintLoadingReportViPage(props: {
  params: Promise<{ id: string }>;
}) {
  const session = await getServerSession();
  if (!session) redirect("/login");

  const { id } = await props.params;
  const shipment = await prisma.shipment.findUnique({
    where: { id },
    select: {
      id: true,
      code: true,
      buyerName: true,
      containerCount: true,
      containerType: true,
      charcoalNylonWrap: true,
      polPort: true,
      podPort: true,
      shippingLine: { select: { name: true } },
      loadingLocation: { select: { name: true } },
      containers: {
        orderBy: { seqNo: "asc" },
        select: {
          id: true,
          seqNo: true,
          containerNumber: true,
          sealNumber: true,
          loadingDate: true,
          truckPlate: true,
          driverName: true,
          driverPhone: true,
          supervisorName: true,
          loadItems: {
            select: {
              skuLabel: true,
              actualQty: true,
              unitNetWeightKg: true,
              totalNetWeightKg: true,
            },
          },
          loadingRows: {
            orderBy: { rowIndex: "asc" },
            select: {
              rowIndex: true,
              positionNote: true,
              skuBreakdownJson: true,
            },
          },
          photos: {
            orderBy: { slotIndex: "asc" },
            select: {
              slotIndex: true,
              caption: true,
              storageKey: true,
            },
          },
        },
      },
    },
  });

  if (!shipment) notFound();

  return (
    <LoadingReportView
      lang="vi"
      include3D={true}
      shipment={{
        id: shipment.id,
        code: shipment.code,
        buyerName: shipment.buyerName,
        containerCount: shipment.containerCount,
        containerType: shipment.containerType,
        charcoalNylonWrap: shipment.charcoalNylonWrap,
        polPort: shipment.polPort,
        podPort: shipment.podPort,
        shippingLineName: shipment.shippingLine?.name || null,
        loadingLocationName: shipment.loadingLocation?.name || null,
        containers: shipment.containers.map((c) => ({
          id: c.id,
          seqNo: c.seqNo,
          containerNumber: c.containerNumber,
          sealNumber: c.sealNumber,
          loadingDate: c.loadingDate ? c.loadingDate.toISOString() : null,
          truckPlate: c.truckPlate,
          driverName: c.driverName,
          driverPhone: c.driverPhone,
          supervisorName: c.supervisorName,
          loadItems: c.loadItems.map((li) => ({
            skuLabel: li.skuLabel,
            actualQty: li.actualQty,
            unitNetWeightKg: Number(li.unitNetWeightKg),
            totalNetWeightKg: Number(li.totalNetWeightKg),
          })),
          loadingRows: c.loadingRows.map((r) => ({
            rowIndex: r.rowIndex,
            positionNote: r.positionNote,
            entries: Array.isArray(r.skuBreakdownJson)
              ? (r.skuBreakdownJson as unknown as ActualRowSkuEntry[])
              : [],
          })),
          photos: c.photos.map((p) => ({
            slotIndex: p.slotIndex,
            caption: p.caption,
            url: resolveMediaUrl(p.storageKey),
          })),
        })),
      }}
    />
  );
}
