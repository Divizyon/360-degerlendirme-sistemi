// The one-sentence reading of a comparison, and the texts for a missing value. Pure.
import { formatSignedDelta } from "@/features/results/comparison-shared";

import type { GrowthComparison, MissingReason } from "./comparison";

export const MISSING_LABELS: Record<MissingReason, string> = {
  missing: "Sonuç yok",
  hidden: "Yeterli yanıt yok",
};

export function describeComparison({ competencies, sameSubject, identical }: GrowthComparison): string {
  if (identical) return "İki tarafta da aynı seçim var. Farkı görmek için birini değiştir.";
  const rows = competencies.flatMap((row) => (row.delta === null ? [] : [{ name: row.name, delta: row.delta }]));
  if (rows.length === 0) return "İki tarafta ortak puanı olan yetkinlik yok.";
  // Rows are sorted by change, biggest increase first.
  const [top, bottom] = [rows[0], rows[rows.length - 1]];

  if (!sameSubject) {
    const widest = Math.abs(top.delta) >= Math.abs(bottom.delta) ? top : bottom;
    return widest.delta === 0
      ? "Yetkinlik puanları aynı."
      : `En büyük fark ${widest.name} yetkinliğinde: ${formatSignedDelta(widest.delta)}.`;
  }
  if (top.delta === 0 && bottom.delta === 0) return "Yetkinlik puanları değişmedi.";
  if (top.delta <= 0) return `Hiçbir yetkinlik artmadı. En çok düşen: ${bottom.name} (${formatSignedDelta(bottom.delta)}).`;
  const first = `En çok artan: ${top.name} (${formatSignedDelta(top.delta)}).`;
  if (rows.length === 1) return first;
  return bottom.delta < 0
    ? `${first} En çok düşen: ${bottom.name} (${formatSignedDelta(bottom.delta)}).`
    : `${first} En az artan: ${bottom.name} (${formatSignedDelta(bottom.delta)}).`;
}
