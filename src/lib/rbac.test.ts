import { describe, expect, it } from "vitest";
import { hasPermission } from "./rbac";

describe("3-Tier RBAC Permission Matrix", () => {
  it("grants SUPER_ADMIN all operational, financial, and user management permissions", () => {
    expect(hasPermission("SUPER_ADMIN", "users:manage")).toBe(true);
    expect(hasPermission("SUPER_ADMIN", "costing:write")).toBe(true);
    expect(hasPermission("SUPER_ADMIN", "report:boss")).toBe(true);
    expect(hasPermission("SUPER_ADMIN", "catalog:manage")).toBe(true);
  });

  it("allows ADMIN financial costing and boss reports but denies user management", () => {
    expect(hasPermission("ADMIN", "costing:read")).toBe(true);
    expect(hasPermission("ADMIN", "costing:write")).toBe(true);
    expect(hasPermission("ADMIN", "report:boss")).toBe(true);
    expect(hasPermission("ADMIN", "users:manage")).toBe(false);
  });

  it("restricts STAFF to loading operations & buyer reports, blocking financial costs & boss reports", () => {
    expect(hasPermission("STAFF", "packing:use")).toBe(true);
    expect(hasPermission("STAFF", "shipment:write_actuals")).toBe(true);
    expect(hasPermission("STAFF", "shipment:upload_photos")).toBe(true);
    expect(hasPermission("STAFF", "report:buyer")).toBe(true);
    expect(hasPermission("STAFF", "costing:read")).toBe(false);
    expect(hasPermission("STAFF", "costing:write")).toBe(false);
    expect(hasPermission("STAFF", "report:boss")).toBe(false);
    expect(hasPermission("STAFF", "users:manage")).toBe(false);
  });
});
