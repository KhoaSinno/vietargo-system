import React from "react";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { UsersManager } from "@/components/admin/UsersManager";

export default async function AdminUsersPage() {
  const session = await getServerSession();
  if (!session) redirect("/login?next=/admin/users");
  if (!hasPermission(session.role, "users:manage")) {
    redirect("/admin");
  }
  return <UsersManager />;
}
