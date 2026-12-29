import type {
  ContainerPlanInput,
  CtuWarning,
  PackedContainer,
  SingleTypeComparison,
} from "./types";

function fmtNum(n: number, digits = 1): string {
  return n.toLocaleString("vi-VN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function fmtMmOrM(mm: number): string {
  if (mm >= 1000) {
    return `${fmtNum(mm / 1000, 2)} m`;
  }
  return `${Math.round(mm)} mm`;
}

export function validateCtuPlan(
  input: ContainerPlanInput,
  containers: PackedContainer[],
  unplaced: { skuId: string; skuName: string; remaining: number; reason?: string }[],
  singleTypeComparisons: SingleTypeComparison[]
): { warnings: CtuWarning[]; safeChecks: string[] } {
  const warnings: CtuWarning[] = [];
  const safeChecks: string[] = [];

  // 1. Unplaced boxes
  if (unplaced.length > 0) {
    const totalLeft = unplaced.reduce((s, u) => s + u.remaining, 0);
    const listStr = unplaced
      .map((u) => `${u.skuName}: còn dư ${u.remaining} thùng${u.reason ? ` (${u.reason})` : ""}`)
      .join("; ");
    warnings.push({
      severity: "error",
      code: "UNPLACED",
      title: `Còn ${totalLeft} thùng chưa xếp được vào container`,
      detail: `${listStr}. Kiểm tra lại số lượng container, kích thước khung cửa hoặc giới hạn tải trọng.`,
    });
  }

  // 2. Per-container CTU Code checks
  let anyPayloadOver = false;
  let anyHighFill = false;
  let anyHighCog = false;

  for (const c of containers) {
    if (c.totalBoxes === 0) continue;

    // Payload check
    if (c.totalWeightKg > c.spec.maxPayloadKg) {
      anyPayloadOver = true;
      warnings.push({
        severity: "error",
        code: "PAYLOAD_EXCEEDED",
        containerIndex: c.index,
        title: `Cont ${c.index} (${c.spec.shortName}) vượt tải trọng cho phép`,
        detail: `Tổng nặng ${fmtNum(c.totalWeightKg / 1000, 2)} tấn > giới hạn ${fmtNum(c.spec.maxPayloadKg / 1000, 2)} tấn của vỏ cont. Cần giảm hàng hoặc tách sang thêm container.`,
      });
    }

    // Center of Gravity (Longitudinal & Transverse) — CTU Code 3.1.4 (±5% from 50%)
    const dxCenter = Math.abs(c.cogPct.x - 50);
    const dzCenter = Math.abs(c.cogPct.z - 50);
    if (dxCenter > 5 || dzCenter > 5) {
      warnings.push({
        severity: "warning",
        code: "COG_OFFSET",
        containerIndex: c.index,
        title: `Khối hàng chưa nằm giữa cont: cont ${c.index} (${fmtNum(c.cogPct.x)}% / ${fmtNum(c.cogPct.z)}%)`,
        detail:
          `Giữa cont là 50%. CTU Code điều 3.1.4 khuyến cáo trọng tâm không lệch quá ±5% so với giữa cont. ` +
          `Nếu cont còn vơi, đừng rải hàng ra hai đầu: dồn sát vách trong rồi chằng chặn chắc chắn phía sau.`,
      });
    }

    // High Center of Gravity — CTU Code Annex 7, 1.11 (> 50% inner height)
    if (c.cogPct.y > 50) {
      anyHighCog = true;
      warnings.push({
        severity: "warning",
        code: "COG_HIGH",
        containerIndex: c.index,
        title: `Trọng tâm cao ở cont ${c.index} (${fmtNum(c.cogPct.y)}% chiều cao lòng)`,
        detail:
          "CTU Code (phụ lục 7, điều 1.11) khuyến cáo trọng tâm không cao quá 50% chiều cao lòng cont để tránh lật khi vận chuyển đường bộ/biển. Nên đặt hàng nặng ở tầng đáy.",
      });
    }

    // Safe fill threshold (default 85%)
    if (c.fillPct > input.safeFillPct) {
      anyHighFill = true;
      warnings.push({
        severity: "warning",
        code: "FILL_TIGHT",
        containerIndex: c.index,
        title: `Cont ${c.index} lấp đầy ${fmtNum(c.fillPct)}% — vượt ngưỡng tin cậy ${input.safeFillPct}%`,
        detail:
          "Phương án tính toán khá sát nút. Công nhân xếp thực tế ngoài kho khó khít 100% như máy do phồng thùng và khe hở tích lũy. Nên giữ biên độ an toàn trước khi chốt sản lượng với khách.",
      });
    }

    // Voids > 150 mm — CTU Code Annex 7, 2.3.6
    const majorVoids = c.voids.filter((v) => v.gapMm > 150);
    if (majorVoids.length > 0) {
      const desc = majorVoids
        .slice(0, 4)
        .map(
          (v) =>
            `${v.axis}:${fmtMmOrM(v.gapMm)} @${fmtNum(v.atHeightMm / 1000, 2)}m (${fmtMmOrM(v.occupiedMm)})`
        )
        .join("; ");
      warnings.push({
        severity: "warning",
        code: "VOIDS_BRACE",
        containerIndex: c.index,
        title: `Chỗ phải chèn lót: cont ${c.index}`,
        detail:
          `${desc} (w = bề ngang, l = chiều dài; @ = cao độ; trong ngoặc là phần hàng chiếm). ` +
          `CTU Code (phụ lục 7, điều 2.3.6) khuyến cáo tổng chỗ trống theo một phương ngang không quá 15 cm: khe vừa thì chèn túi khí/lót gỗ, hàng lẻ trên cao thì hạ cho bằng mặt hoặc chằng giữ lại.`,
      });
    }

    // Door gap warning
    if (c.doorGapMm < 50) {
      warnings.push({
        severity: "warning",
        code: "DOOR_TIGHT",
        containerIndex: c.index,
        title: `Cont ${c.index} sát cửa (chỉ còn hở ${Math.round(c.doorGapMm)} mm)`,
        detail:
          "Khoảng hở sát cửa quá nhỏ, không đủ chỗ chèn thanh chắn hoặc dây đai. Khi mở cửa container hàng dễ xô đổ ra ngoài.",
      });
    } else if (c.doorGapMm > 150 && c.fillPct > 30) {
      warnings.push({
        severity: "info",
        code: "DOOR_BRACE",
        containerIndex: c.index,
        title: `Cont ${c.index}: mặt hàng ngoài cùng cách cửa ${Math.round(c.doorGapMm)} mm`,
        detail:
          "Phải chặn hàng lại sau mặt hàng ngoài cùng (túi khí cho khe vừa hoặc thanh gỗ nẹp/dây chằng cho khe rộng) để tránh hàng xô khi xe phanh và đổ ra khi mở cửa.",
      });
    }
  }

  // 3. Empty volume optimization on last container
  if (containers.length > 0 && unplaced.length === 0) {
    const last = containers[containers.length - 1];
    const emptyPct = 100 - last.fillPct;
    if (emptyPct >= 20 && last.emptyVolumeM3 >= 5) {
      const alt = singleTypeComparisons.find(
        (comp) =>
          comp.fitsAll &&
          comp.typeId !== last.spec.id &&
          comp.fillPct > last.fillPct + 5
      );
      const altHint = alt
        ? ` hoặc đổi sang ${alt.label} (${alt.count} cont · lấp ${fmtNum(alt.fillPct)}%)`
        : "";
      warnings.push({
        severity: "info",
        code: "EMPTY_SPACE",
        containerIndex: last.index,
        title: `Cont cuối còn rỗng nhiều — ${fmtNum(last.emptyVolumeM3, 2)} m³ (${fmtNum(emptyPct)}% bỏ không)`,
        detail: `Cước biển tính nguyên cont nên khoảng trống này là chi phí bỏ đi. Cân nhắc chào khách lấy thêm hàng cho đầy cont, ghép đơn khác${altHint}. Xem bảng gợi ý nhét thêm bên dưới.`,
      });
    }
  }

  // Safe checks summary
  if (!anyPayloadOver && input.checkPayload) {
    safeChecks.push("Tải trọng: tất cả container đều nằm trong giới hạn payload cho phép.");
  }
  if (!anyHighFill && containers.length > 0) {
    safeChecks.push(`Mức lấp đầy: tất cả container đều dưới ngưỡng tin cậy ${input.safeFillPct}%, khả thi ngoài kho.`);
  }
  if (!anyHighCog && containers.length > 0) {
    safeChecks.push("Trọng tâm đứng: thấp hơn 50% chiều cao lòng container (đạt khuyến cáo CTU Code).");
  }
  if (input.respectDoorFrame) {
    safeChecks.push("Khung cửa: đã kiểm tra mọi kiện đều lọt kích thước cửa container.");
  }
  if (input.avoidCornerCastings) {
    safeChecks.push("Cục gù góc trên: đã chừa 2 góc trên phía cửa và vách trong không xếp hàng đụng cục gù.");
  }

  return { warnings, safeChecks };
}
