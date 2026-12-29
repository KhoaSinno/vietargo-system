export type AppRole = "SUPER_ADMIN" | "ADMIN" | "STAFF";

export type Permission =
  | "packing:use"
  | "shipment:read"
  | "shipment:write_actuals"
  | "shipment:upload_photos"
  | "costing:read"
  | "costing:write"
  | "report:buyer"
  | "report:boss"
  | "catalog:manage"
  | "users:manage";

const ROLE_PERMISSIONS: Record<AppRole, ReadonlySet<Permission>> = {
  SUPER_ADMIN: new Set<Permission>([
    "packing:use",
    "shipment:read",
    "shipment:write_actuals",
    "shipment:upload_photos",
    "costing:read",
    "costing:write",
    "report:buyer",
    "report:boss",
    "catalog:manage",
    "users:manage",
  ]),
  ADMIN: new Set<Permission>([
    "packing:use",
    "shipment:read",
    "shipment:write_actuals",
    "shipment:upload_photos",
    "costing:read",
    "costing:write",
    "report:buyer",
    "report:boss",
    "catalog:manage",
  ]),
  STAFF: new Set<Permission>([
    "packing:use",
    "shipment:read",
    "shipment:write_actuals",
    "shipment:upload_photos",
    "report:buyer",
  ]),
};

export function hasPermission(role: AppRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.has(permission) ?? false;
}

export function isRoleAllowed(role: AppRole, allowed: readonly AppRole[]): boolean {
  return allowed.includes(role);
}

export const ROLE_LABELS_VI: Record<AppRole, string> = {
  SUPER_ADMIN: "Super Admin",
  ADMIN: "Admin",
  STAFF: "Nhân viên",
};
