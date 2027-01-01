import { hasPermission, type AppRole } from "@/lib/rbac";

export type AdminNavIconKey =
  | "dashboard"
  | "shipments"
  | "documents"
  | "commercial"
  | "packaging"
  | "approvals"
  | "catalog"
  | "users";

export interface AdminNavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: AdminNavIconKey;
  primaryMobile?: boolean;
}

/**
 * Single source of truth for RBAC-filtered admin navigation links.
 * Shared by desktop AdminSidebar and mobile MobileBottomNav / More Drawer
 * so permissions can never drift between viewports.
 */
export function getAdminNavItems(role: AppRole): AdminNavItem[] {
  const canCost = hasPermission(role, "costing:read");
  const all: (AdminNavItem & { show: boolean })[] = [
    {
      href: "/admin",
      label: "Tổng quan",
      shortLabel: "Tổng quan",
      icon: "dashboard",
      show: true,
      primaryMobile: true,
    },
    {
      href: "/admin/shipments",
      label: "Hồ sơ CONT",
      shortLabel: "CONT",
      icon: "shipments",
      show: true,
      primaryMobile: true,
    },
    {
      href: "/admin/commercial",
      label: "Hợp đồng & Hóa đơn",
      shortLabel: "Chứng từ",
      icon: "commercial",
      show: canCost,
      primaryMobile: canCost,
    },
    {
      href: "/admin/documents",
      label: "Kho chứng từ",
      shortLabel: "Kho file",
      icon: "documents",
      show: true,
      primaryMobile: true,
    },
    {
      href: "/admin/packaging",
      label: "Kho Bao bì",
      shortLabel: "Bao bì",
      icon: "packaging",
      show: hasPermission(role, "packaging:manage"),
    },
    {
      href: "/admin/approvals",
      label: "Duyệt yêu cầu xóa",
      shortLabel: "Duyệt xóa",
      icon: "approvals",
      show:
        hasPermission(role, "approval:review") || role === "ACCOUNTANT",
    },
    {
      href: "/admin/catalog",
      label: "Danh mục",
      shortLabel: "Danh mục",
      icon: "catalog",
      show: hasPermission(role, "catalog:manage"),
    },
    {
      href: "/admin/users",
      label: "Tài khoản",
      shortLabel: "Tài khoản",
      icon: "users",
      show: hasPermission(role, "users:manage"),
    },
  ];

  return all.filter((item) => item.show);
}
