import React from "react";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth";
import { DocumentsVaultClient } from "@/components/admin/DocumentsVaultClient";

export const dynamic = "force-dynamic";

export default async function AdminDocumentsPage() {
  const session = await getServerSession();
  if (!session) redirect("/login?next=/admin/documents");

  return <DocumentsVaultClient />;
}
