import React from "react";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { DocumentsVaultDemo } from "@/components/admin/DocumentsVaultDemo";

export const dynamic = "force-dynamic";

export default async function AdminDocumentsPage() {
  const session = await getServerSession();
  if (!session) redirect("/login?next=/admin/documents");

  const canManageSensitive = hasPermission(session.role, "costing:read");

  return (
    <DocumentsVaultDemo
      canManageSensitive={canManageSensitive}
      uploaderName={session.fullName}
    />
  );
}
