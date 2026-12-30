/**
 * Generates the next sequential shipment code for a given year (e.g. VA-2026-001)
 * by scanning existing codes for the highest numeric suffix, so deleting earlier
 * shipments never causes unique-constraint collisions.
 */
export function generateNextShipmentCode(
  existingCodes: string[],
  year = new Date().getFullYear(),
): string {
  const prefix = `VA-${year}-`;
  let maxSeq = 0;

  for (const raw of existingCodes) {
    const code = raw.trim().toUpperCase();
    if (!code.startsWith(prefix)) continue;
    const suffix = code.slice(prefix.length);
    if (/^\d+$/.test(suffix)) {
      const n = parseInt(suffix, 10);
      if (n > maxSeq) maxSeq = n;
    }
  }

  return `${prefix}${String(maxSeq + 1).padStart(3, "0")}`;
}
