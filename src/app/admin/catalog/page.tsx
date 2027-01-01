import React from "react";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth";
import { loadAdminCatalog } from "@/lib/admin-loaders";
import { hasPermission } from "@/lib/rbac";
import { CatalogManager } from "@/components/admin/CatalogManager";

export const dynamic = "force-dynamic";

export default async function AdminCatalogPage() {
  const session = await getServerSession();
  if (!session) redirect("/login?next=/admin/catalog");
  if (!hasPermission(session.role, "catalog:manage")) {
    redirect("/admin");
  }
  const initialData = await loadAdminCatalog();
  return <CatalogManager initialData={initialData} />;
}
