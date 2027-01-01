import React from "react";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { MobileBottomNav } from "@/components/admin/MobileBottomNav";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getServerSession();
  if (!session) {
    redirect("/login?next=/admin");
  }

  return (
    <>
      <div className="grid items-start gap-4 pb-24 lg:grid-cols-[216px_minmax(0,1fr)] lg:gap-5 lg:pb-0 print:block print:pb-0">
        <AdminSidebar session={session} />
        <div className="min-w-0">{children}</div>
      </div>
      <MobileBottomNav session={session} />
    </>
  );
}
