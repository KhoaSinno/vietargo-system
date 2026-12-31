import React from "react";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth";
import { DeletionApprovalsClient } from "@/components/admin/DeletionApprovalsClient";

export const dynamic = "force-dynamic";

export default async function AdminApprovalsPage() {
  const session = await getServerSession();
  if (!session) redirect("/login?next=/admin/approvals");
  if (session.role === "STAFF") redirect("/admin");

  return <DeletionApprovalsClient />;
}
