import React from "react";
import { ShipmentWorkspace } from "@/components/admin/ShipmentWorkspace";

export const dynamic = "force-dynamic";

export default async function ShipmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ShipmentWorkspace shipmentId={id} />;
}
