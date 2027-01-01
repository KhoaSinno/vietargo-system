import React from "react";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth";
import { loadAdminCatalog, loadAdminShipmentDetail } from "@/lib/admin-loaders";
import { ShipmentWorkspace } from "@/components/admin/ShipmentWorkspace";

export const dynamic = "force-dynamic";

export default async function ShipmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getServerSession();
  if (!session) redirect("/login?next=/admin/shipments");
  const { id } = await params;

  const [detail, catalog] = await Promise.all([
    loadAdminShipmentDetail(id, session.role),
    loadAdminCatalog(),
  ]);

  return (
    <ShipmentWorkspace
      shipmentId={id}
      initialShipment={detail?.shipment ?? null}
      initialCanViewCosts={detail?.canViewCosts ?? false}
      initialCatalog={{
        suppliers: catalog.suppliers || [],
        shippingLines: catalog.shippingLines || [],
        locations: catalog.locations || [],
        categories: catalog.categories || [],
      }}
    />
  );
}
