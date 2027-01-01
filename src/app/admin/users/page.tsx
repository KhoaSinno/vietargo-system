import React from "react";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth";
import { loadAdminUsers } from "@/lib/admin-loaders";
import { hasPermission } from "@/lib/rbac";
import { UsersManager } from "@/components/admin/UsersManager";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const session = await getServerSession();
  if (!session) redirect("/login?next=/admin/users");
  if (!hasPermission(session.role, "users:manage")) {
    redirect("/admin");
  }
  const initialUsers = await loadAdminUsers();
  return <UsersManager initialUsers={initialUsers} />;
}
