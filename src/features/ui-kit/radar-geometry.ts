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

/**
 * Eksen etiketini en çok iki satıra böler (REV6: uzun yetkinlik adı kesilmesin).
 * Kelime bölünmez; iki satıra sığmayan metin ikinci satırda kalır, hiçbir kelime atılmaz.
 */
export function wrapAxisLabel(text: string, maxChars = 14): string[] {
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (words.length === 0) return [""];
  if (words.join(" ").length <= maxChars || words.length === 1) return [words.join(" ")];
  let first = words[0];
  let index = 1;
  while (index < words.length - 1 && `${first} ${words[index]}`.length <= maxChars) {
    first = `${first} ${words[index]}`;
    index += 1;
  }
  return [first, words.slice(index).join(" ")];
}

export function pointsAttr(points: readonly Point[]): string {
  return points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
}
