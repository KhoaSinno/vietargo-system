import type { Prisma } from "@prisma/client";
import { isDatabaseConfigured, prisma } from "./prisma";
import { getClientIp } from "./rate-limit";

export type SecurityAuditAction =
  | "LOGIN_SUCCESS"
  | "LOGIN_FAILED"
  | "LOGIN_RATE_LIMITED"
  | "LOGOUT"
  | "USER_CREATED"
  | "USER_UPDATED"
  | "USER_REVOKED"
  | "SHIPMENT_HEADER_UPDATED"
  | "SHIPMENT_DELETED"
  | "COST_UPDATED"
  | "REPORT_BOSS_EXPORTED"
  | "REPORT_BUYER_EXPORTED"
  | "MEDIA_UPLOADED"
  | "MEDIA_UPLOAD_REJECTED"
  | "CUSTOMER_CREATED"
  | "CUSTOMER_DELETED"
  | "CUSTOMER_EXPORT"
  | "COMMERCIAL_DOC_CREATED"
  | "COMMERCIAL_DOC_UPDATED"
  | "COMMERCIAL_DOC_DELETED"
  | "DELETION_REQUESTED"
  | "DELETION_APPROVED"
  | "DELETION_REJECTED"
  | "VAULT_UPLOADED"
  | "VAULT_DOWNLOADED"
  | "VAULT_DELETED"
  | "PACKAGING_LEDGER_UPDATED"
  | "LOADING_LOG_SAVED"
  | "ACTUALS_UPDATED"
  | "PHOTO_DELETED"
  | "PHOTO_REORDERED";

const SENSITIVE_KEY_PATTERN = /(password|secret|token|cookie|authorization|key)/i;

function redactMetadata(
  raw?: Record<string, unknown>
): Prisma.InputJsonValue | undefined {
  if (!raw) return undefined;
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (SENSITIVE_KEY_PATTERN.test(k)) {
      clean[k] = "[REDACTED]";
    } else if (v !== undefined) {
      clean[k] = v;
    }
  }
  return clean as Prisma.InputJsonValue;
}

export async function logSecurityEvent(params: {
  action: SecurityAuditAction;
  actorId?: string | null;
  actorEmail?: string | null;
  actorRole?: string | null;
  targetType?: string | null;
  targetId?: string | null;
  request?: Request;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  if (!isDatabaseConfigured()) return;

  try {
    const ipAddress = params.request ? getClientIp(params.request) : null;
    const userAgent = params.request
      ? (params.request.headers.get("user-agent") || "").slice(0, 300) || null
      : null;

    await prisma.securityAuditLog.create({
      data: {
        action: params.action,
        actorId: params.actorId ?? null,
        actorEmail: params.actorEmail ?? null,
        actorRole: params.actorRole ?? null,
        targetType: params.targetType ?? null,
        targetId: params.targetId ?? null,
        ipAddress,
        userAgent,
        metadata: redactMetadata(params.metadata),
      },
    });
  } catch (err) {
    // Audit logging must never crash the primary business request
    console.error("[SecurityAuditLog]", params.action, err instanceof Error ? err.message : "error");
  }
}
