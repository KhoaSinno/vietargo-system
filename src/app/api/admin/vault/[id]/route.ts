import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { logSecurityEvent } from "@/lib/audit";
import { executeOrRequestDeletion } from "@/lib/deletion-guard";
import { prisma } from "@/lib/prisma";
import { deleteVaultObject } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT"]);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const existing = await prisma.vaultDocument.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Không tìm thấy chứng từ." }, { status: 404 });
  }

  return executeOrRequestDeletion({
    session: auth.session,
    request,
    targetType: "VAULT_DOCUMENT",
    targetId: id,
    targetLabel: `Kho chứng từ: ${existing.title} (${existing.counterpartyName})`,
    onDirectDelete: async () => {
      await prisma.vaultDocument.delete({ where: { id } });
      await deleteVaultObject(existing.storageKey);

      await logSecurityEvent({
        action: "VAULT_DELETED",
        actorId: auth.session.userId,
        actorEmail: auth.session.email,
        actorRole: auth.session.role,
        targetType: "VaultDocument",
        targetId: id,
        request,
        metadata: { title: existing.title, counterpartyName: existing.counterpartyName },
      });

      revalidatePath("/admin/documents");
      return NextResponse.json({ deleted: true });
    },
  });
}
