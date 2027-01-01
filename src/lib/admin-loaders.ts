import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { hasPermission, type AppRole } from "@/lib/rbac";
import { resolveMediaUrl } from "@/lib/storage";

export async function loadAdminUsers() {
  if (!isDatabaseConfigured()) return [];
  const rows = await prisma.user.findMany({
    where: { role: { not: "SUPER_ADMIN" } },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
  });
  return rows.map((u) => ({
    ...u,
    role: u.role as AppRole,
    createdAt: u.createdAt.toISOString(),
  }));
}

export async function loadAdminCatalog() {
  if (!isDatabaseConfigured()) {
    return { categories: [], suppliers: [], shippingLines: [], locations: [] };
  }
  const [categories, suppliers, shippingLines, locations] = await Promise.all([
    prisma.productCategory.findMany({
      include: {
        products: {
          include: { variants: { orderBy: { createdAt: "asc" } } },
        },
      },
      orderBy: { name: "asc" },
    }),
    prisma.supplier.findMany({ orderBy: { name: "asc" } }),
    prisma.shippingLine.findMany({ orderBy: { name: "asc" } }),
    prisma.loadingLocation.findMany({ orderBy: { name: "asc" } }),
  ]);

  // Serialize Decimal/Date fields safely for Server -> Client props
  return JSON.parse(
    JSON.stringify({ categories, suppliers, shippingLines, locations })
  );
}

export async function loadAdminShipmentDetail(id: string, role: AppRole) {
  if (!isDatabaseConfigured()) {
    return null;
  }
  const canViewCosts = hasPermission(role, "costing:read");
  const shipment = await prisma.shipment.findUnique({
    where: { id },
    include: {
      shippingLine: true,
      loadingLocation: true,
      assignedStaff: { select: { id: true, fullName: true, email: true } },
      containers: {
        orderBy: { seqNo: "asc" },
        include: {
          loadItems: true,
          loadingRows: { orderBy: { rowIndex: "asc" } },
          photos: { orderBy: { slotIndex: "asc" } },
        },
      },
      factoryCosts: canViewCosts ? { include: { supplier: true } } : false,
      packagingCosts: canViewCosts,
      localCharges: canViewCosts ? { orderBy: { sortOrder: "asc" } } : false,
      trackingEvents: { orderBy: { eventTime: "desc" } },
    },
  });

  if (!shipment) return null;

  const containers = shipment.containers.map((c) => ({
    ...c,
    photos: c.photos.map((p) => ({
      ...p,
      url: resolveMediaUrl(p.storageKey),
    })),
  }));

  const safeShipment = canViewCosts
    ? { ...shipment, containers }
    : {
        ...shipment,
        containers,
        sellingPriceUsd: null,
        factoryCosts: [],
        packagingCosts: [],
        localCharges: [],
      };

  return {
    canViewCosts,
    shipment: JSON.parse(JSON.stringify(safeShipment)) as Record<string, unknown>,
  };
}
