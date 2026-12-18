// Radar (örümcek ağı) grafiğinin saf geometrisi: eksen açısı ve noktalar.

export type Point = { x: number; y: number };

/** i. eksenin açısı (radyan); ilk eksen tepede, saat yönünde. */
export function radarAngle(index: number, count: number): number {
  return -Math.PI / 2 + (2 * Math.PI * index) / Math.max(count, 1);
}

/** Merkezden `fraction` (0–1) uzaklıktaki nokta. */
export function radarPoint(index: number, count: number, fraction: number, cx: number, cy: number, r: number): Point {
  const angle = radarAngle(index, count);
  const f = Math.min(1, Math.max(0, fraction));
  return { x: cx + Math.cos(angle) * r * f, y: cy + Math.sin(angle) * r * f };
}

/**
 * Bir serinin çokgen noktaları. Değeri olmayan (null) eksen merkeze düşer;
 * değer `min`–`max` aralığına göre ölçeklenir.
 */
export function radarPolygon(
  values: readonly (number | null)[],
  min: number,
  max: number,
  cx: number,
  cy: number,
  r: number,
): Point[] {
  const span = max - min || 1;
  return values.map((value, index) =>
    radarPoint(index, values.length, value === null ? 0 : (value - min) / span, cx, cy, r),
  );
}

export function pointsAttr(points: readonly Point[]): string {
  return points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
}
