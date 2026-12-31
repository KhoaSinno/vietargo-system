export type AppRole = "SUPER_ADMIN" | "ADMIN" | "ACCOUNTANT" | "STAFF";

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
  | "packaging:manage"
  | "vault:read"
  | "vault:write"
  | "approval:review"
  | "record:delete_direct"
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
    "packaging:manage",
    "vault:read",
    "vault:write",
    "approval:review",
    "record:delete_direct",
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
    "packaging:manage",
    "vault:read",
    "vault:write",
    "approval:review",
    "record:delete_direct",
  ]),
  ACCOUNTANT: new Set<Permission>([
    "packing:use",
    "shipment:read",
    "shipment:write_actuals",
    "shipment:upload_photos",
    "costing:read",
    "costing:write",
    "report:buyer",
    "report:boss",
    "catalog:manage",
    "packaging:manage",
    "vault:read",
    "vault:write",
    // NOTE: NO "record:delete_direct" and NO "approval:review" — deletions submit a DeletionRequest
  ]),
  STAFF: new Set<Permission>([
    "packing:use",
    "shipment:read",
    "shipment:write_actuals",
    "shipment:upload_photos",
    "report:buyer",
    "vault:read",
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
  ACCOUNTANT: "Kế toán",
  STAFF: "Nhân viên",
};
