import React from "react";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { PackagingInventoryManager } from "@/components/admin/PackagingInventoryManager";

export const dynamic = "force-dynamic";

export default async function AdminPackagingPage() {
  const session = await getServerSession();
  if (!session) redirect("/login?next=/admin/packaging");
  if (!hasPermission(session.role, "packaging:manage")) {
    redirect("/admin");
  }

  return <PackagingInventoryManager />;
}
