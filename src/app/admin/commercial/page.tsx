import React from "react";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { CommercialWorkspace } from "@/components/admin/CommercialWorkspace";

export const dynamic = "force-dynamic";

export default async function AdminCommercialPage() {
  const session = await getServerSession();
  if (!session) redirect("/login?next=/admin/commercial");
  if (!hasPermission(session.role, "costing:read")) {
    redirect("/admin");
  }

  return <CommercialWorkspace />;
}
