import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ensureVietArgoCompanyDefaults } from "@/lib/commercial/bootstrap";
import { generateExportDocxBuffer } from "@/lib/commercial/docx-export";
import { generateDomesticBundleDocxBuffer } from "@/lib/commercial/docx-domestic";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT"]);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const stampParam = searchParams.get("stamp");
  const [doc, company] = await Promise.all([
    prisma.commercialDocument.findUnique({
      where: { id },
      include: {
        bankAccount: true,
        lines: { orderBy: { sortOrder: "asc" } },
      },
    }),
    ensureVietArgoCompanyDefaults(),
  ]);

  if (!doc) {
    return NextResponse.json({ error: "Không tìm thấy chứng từ." }, { status: 404 });
  }

  // Default to showing official VietArgo stamp & signature on export .docx unless ?stamp=0
  const effectiveDoc = {
    ...doc,
    showSampleStamp: stampParam === "0" ? false : true,
  };

  const buffer =
    doc.scope === "DOMESTIC"
      ? await generateDomesticBundleDocxBuffer({ doc: effectiveDoc, company })
      : await generateExportDocxBuffer({ doc: effectiveDoc, company });

  const safeFile = `${doc.docNumber.replace(/[^a-zA-Z0-9_-]/g, "-")}_${doc.docType}.docx`;

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${safeFile}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
