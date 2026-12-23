// Pure geometry of the filled pie whose slices also grow outwards with their value (ui-kit/pie.tsx).
// No React here, so the math is unit tested on its own.

export type PieSlice = {
  /** Share of the total, 0–1. */
  share: number;
  /** SVG path of the slice, centred on 0,0. */
  path: string;
  /** Label point: inside the slice, or outside it at the end of the short line. */
  label: { x: number; y: number; inside: boolean };
  /** Where the outside label's line starts, on the slice's edge; null when the label is inside. */
  lineFrom: { x: number; y: number } | null;
  /** Middle of the slice, for the tooltip. */
  middle: { x: number; y: number };
};

/** The smallest slice keeps this part of the full radius, so it stays readable. */
const MIN_RADIUS_SHARE = 0.7;
/** Slices below this share are too narrow for a label inside. */
export const INSIDE_LABEL_SHARE = 0.12;
/** Least vertical distance between two outside labels on the same side. */
const LABEL_GAP = 14;
const LINE_LENGTH = 14;

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * Slices clockwise from the top, in the given order. The angle is the value's share; the radius goes
 * from 70% to 100% of `radius` with the value, so the largest slice stands out. Values of 0 get no slice (null).
 */
export function pieSlices(values: readonly number[], radius: number): (PieSlice | null)[] {
  const clean = values.map((value) => (Number.isFinite(value) && value > 0 ? value : 0));
  const total = clean.reduce((sum, value) => sum + value, 0);
  const max = Math.max(0, ...clean);
  let turn = 0;
  const slices = clean.map((value): PieSlice | null => {
    if (value === 0) return null;
    const share = value / total;
    const r = radius * (MIN_RADIUS_SHARE + (1 - MIN_RADIUS_SHARE) * (value / max));
    const at = (position: number, distance: number) => {
      const angle = position * 2 * Math.PI - Math.PI / 2;
      return { x: round(Math.cos(angle) * distance), y: round(Math.sin(angle) * distance) };
    };
    const [from, to, mid] = [turn, turn + share, turn + share / 2];
    turn = to;
    const [start, end] = [at(from, r), at(to, r)];
    const arc = `A${round(r)} ${round(r)} 0`;
    const path =
      share === 1
        ? // A full circle needs two arcs: one arc cannot end where it starts.
          `M0 ${-round(r)}${arc} 0 1 0 ${round(r)}${arc} 0 1 0 ${-round(r)}Z`
        : `M0 0L${start.x} ${start.y}${arc} ${share > 0.5 ? 1 : 0} 1 ${end.x} ${end.y}Z`;
    const inside = share >= INSIDE_LABEL_SHARE;
    return {
      share,
      path,
      label: { ...(share === 1 ? { x: 0, y: 0 } : at(mid, inside ? r * 0.66 : radius + LINE_LENGTH)), inside },
      lineFrom: inside ? null : at(mid, r),
      middle: share === 1 ? { x: 0, y: 0 } : at(mid, r * 0.6),
    };
  });
  spreadLabels(slices.filter((slice) => slice !== null && !slice.label.inside && slice.label.x >= 0) as PieSlice[], radius);
  spreadLabels(slices.filter((slice) => slice !== null && !slice.label.inside && slice.label.x < 0) as PieSlice[], radius);
  return slices;
}

/** Moves the outside labels of one side apart so that they do not overlap. */
function spreadLabels(slices: PieSlice[], radius: number) {
  const sorted = slices.sort((a, b) => a.label.y - b.label.y);
  for (let i = 1; i < sorted.length; i++) {
    sorted[i].label.y = Math.max(sorted[i].label.y, sorted[i - 1].label.y + LABEL_GAP);
  }
  const over = (sorted.at(-1)?.label.y ?? 0) - (radius + LINE_LENGTH);
  if (over > 0) for (const slice of sorted) slice.label.y -= over;
}
