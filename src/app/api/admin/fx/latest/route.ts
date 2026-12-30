import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { getLatestUsdVndRate } from "@/lib/fx-service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "STAFF"]);
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(request.url);
  const refresh = searchParams.get("refresh") === "1";
  const fx = await getLatestUsdVndRate(refresh);
  return NextResponse.json(fx);
}
