import React from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { getServerSession } from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/rbac";
import { SeedDemoShipmentsButton } from "@/components/admin/SeedDemoShipmentsButton";
import {
  ShipmentsTableClient,
  type ShipmentListItem,
} from "@/components/admin/ShipmentsTableClient";

export const dynamic = "force-dynamic";

export default async function AdminShipmentsPage() {
  const session = await getServerSession();
  const canDelete = Boolean(session && hasPermission(session.role, "costing:write"));
  const dbReady = isDatabaseConfigured();

  const rawShipments = dbReady
    ? await prisma.shipment.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          shippingLine: { select: { name: true } },
          containers: {
            select: {
              _count: { select: { photos: true } },
            },
          },
        },
      })
    : [];

  const shipments: ShipmentListItem[] = rawShipments.map((s) => ({
    id: s.id,
    code: s.code,
    buyerName: s.buyerName,
    stage: s.stage,
    containerCount: s.containerCount,
    containerType: s.containerType,
    bookingNumber: s.bookingNumber,
    billOfLading: s.billOfLading,
    polPort: s.polPort,
    podPort: s.podPort,
    shippingLineName: s.shippingLine?.name || null,
    totalPhotos: s.containers.reduce((acc, c) => acc + c._count.photos, 0),
  }));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0d1b2a]">
            Hồ sơ Container
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canDelete && <SeedDemoShipmentsButton />}
          <Link
            href="/admin/shipments/new"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#217d3d] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#1a6531]"
          >
            <Plus className="h-4 w-4" />
            Khởi tạo CONT mới (GĐ 1)
          </Link>
        </div>
      </div>

      <ShipmentsTableClient initialShipments={shipments} canDelete={canDelete} />
    </div>
  );
}
