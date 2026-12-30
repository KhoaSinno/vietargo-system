import React from "react";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { CatalogManager } from "@/components/admin/CatalogManager";

export default async function AdminCatalogPage() {
  const session = await getServerSession();
  if (!session) redirect("/login?next=/admin/catalog");
  if (!hasPermission(session.role, "catalog:manage")) {
    redirect("/admin");
  }
  return <CatalogManager />;
}
