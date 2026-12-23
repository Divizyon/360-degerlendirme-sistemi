// The one sentence under each chart of "Sonuçlarım" and "Karşılaştırma". Pure and rule based: it only
// says what the shown one decimal scores say. Null when there is nothing to say.
import { formatScore, type Relation } from "./calculate-results";
import { formatDifference } from "./compare-my-periods";
import { type CompetencyChange, scoreChange } from "./my-journey";

type Named = { name: string; difference: number | null };
type Changed = { name: string; difference: number };

const changed = (items: readonly Named[]): Changed[] =>
  items.flatMap(({ name, difference }) => (difference === null ? [] : [{ name, difference }]));

/** The items sharing the largest value, by `size`. */
function largest(items: readonly Changed[], size: (item: Changed) => number): Changed[] {
  const max = Math.max(...items.map(size));
  return items.filter((item) => size(item) === max);
}

/** At most three names; more would be a list, not a sentence. */
const MAX_NAMES = 3;

const names = (items: readonly { name: string }[]) => {
  const list = items.map((item) => item.name);
  if (list.length > MAX_NAMES) list.splice(MAX_NAMES - 1, list.length, `${list.length - MAX_NAMES + 1} yetkinlik daha`);
  return list.length < 2 ? (list[0] ?? "") : `${list.slice(0, -1).join(", ")} ve ${list.at(-1)}`;
};

/** "İlk puanından beri 1,0 puan ilerledin. En büyük artış: Sprint 3, +0,4." */
export function journeySentence(labels: readonly string[], values: readonly (number | null)[]): string | null {
  const points = values.flatMap((value, index) => (value === null ? [] : [{ value, label: labels[index] ?? "" }]));
  if (points.length < 2) return null;
  const total = scoreChange(points[0].value, points.at(-1)?.value) ?? 0;
  const start =
    total > 0
      ? `İlk puanından beri ${formatScore(total)} puan ilerledin.`
      : total < 0
        ? `İlk puanından beri ${formatScore(-total)} puan geriledin.`
        : "Son puanın ilk puanınla aynı.";
  // With two points the only step is the total itself.
  if (points.length === 2) return start;
  const steps = points
    .slice(1)
    .map((point, index) => ({ name: point.label, difference: scoreChange(points[index].value, point.value) ?? 0 }));
  const [best] = largest(steps, (step) => step.difference);
  return best.difference > 0 ? `${start} En büyük artış: ${best.name}, ${formatDifference(best.difference)}.` : start;
}

/** Below this the distance between the two lines counts as unchanged. */
const GAP_TOLERANCE = 0.2;

export function selfOthersSentence(
  points: readonly { self: number | null; others: number | null }[],
): string | null {
  const gaps = points.flatMap(({ self, others }) => {
    const gap = scoreChange(others, self);
    return gap === null ? [] : [gap];
  });
  if (gaps.length === 0) return null;
  const every = gaps.length > 1 ? "Her sprintte" : "Bu sprintte";
  const position = gaps.every((gap) => gap > 0)
    ? `${every} kendine çevrenden yüksek puan verdin.`
    : gaps.every((gap) => gap < 0)
      ? `${every} çevren sana senden yüksek puan verdi.`
      : gaps.every((gap) => gap === 0)
        ? `${every} kendine çevrenle aynı puanı verdin.`
        : "Kendine verdiğin puan bazı sprintlerde çevreninkinden yüksek, bazılarında değil.";
  if (gaps.length < 2) return position;
  const distance = scoreChange(Math.abs(gaps[0]), Math.abs(gaps.at(-1) ?? 0)) ?? 0;
  const trend =
    distance <= -GAP_TOLERANCE ? "birbirine yaklaştı" : distance >= GAP_TOLERANCE ? "birbirinden uzaklaştı" : "benzer aralıkta kaldı";
  return `${position} İki çizgi ilk sprinte göre ${trend}.`;
}

/** "En çok Teknik kararlar yetkinliğinde ilerledin, +1,1." */
export function mostImprovedSentence(items: readonly Named[], unit: "yetkinliğinde" | "bölümünde"): string | null {
  const list = changed(items);
  if (list.length === 0) return null;
  const best = largest(list, (item) => item.difference);
  if (best[0].difference <= 0) return `Puanı yükselen ${unit === "bölümünde" ? "bölüm" : "yetkinlik"} yok.`;
  return `En çok ${best.length > MAX_NAMES ? `${best.length} ${unit === "bölümünde" ? "bölümde" : "yetkinlikte"}` : `${names(best)} ${unit}`} ilerledin, ${formatDifference(best[0].difference)}.`;
}

const RELATION_NAMES: Record<Relation, string> = {
  self: "öz değerlendirme",
  teammate: "akran",
  mentor: "mentor",
  program_team: "program ekibi",
};

const RELATION_COUNT = Object.keys(RELATION_NAMES).length;

export function relationChangeSentence(items: readonly { relation: Relation; difference: number | null }[]): string | null {
  const list = changed(items.map(({ relation, difference }) => ({ name: RELATION_NAMES[relation], difference })));
  if (list.length === 0) return null;
  const best = largest(list, (item) => Math.abs(item.difference));
  if (best[0].difference === 0) return "Puanların iki dönemde aynı.";
  // Same size but opposite signs cannot share one number.
  const same = best.filter((item) => item.difference === best[0].difference);
  if (same.length === RELATION_COUNT) return `Herkesin puanı aynı kadar değişti, ${formatDifference(same[0].difference)}.`;
  return `En çok ${names(same)} puanın değişti, ${formatDifference(same[0].difference)}.`;
}

/** `forward`: the second period is the newer one; otherwise "ilerledin" would be wrong. */
export function profileSentence(changes: readonly CompetencyChange[], forward: boolean): string | null {
  const list = changed(changes);
  if (list.length === 0) return null;
  const up = list.filter((item) => item.difference > 0);
  if (up.length === 0) return forward ? "Bu seçimde ilerleyen yetkinlik yok." : "İkinci seçimde puanı daha yüksek yetkinlik yok.";
  const best = largest(up, (item) => item.difference);
  const start = forward ? `${up.length} yetkinlikte ilerledin.` : `İkinci seçimde ${up.length} yetkinliğin puanı daha yüksek.`;
  return `${start} En çok ${names(best)}, ${formatDifference(best[0].difference)}.`;
}

/** "En çok değişen İş ve ekip, en az değişen Kendi işin"; null when they all changed the same. */
export function changeExtremesSentence(changes: readonly CompetencyChange[]): string | null {
  const list = changed(changes);
  if (list.length < 2) return null;
  const most = largest(list, (item) => Math.abs(item.difference));
  const least = largest(list, (item) => -Math.abs(item.difference));
  if (Math.abs(most[0].difference) === Math.abs(least[0].difference)) return null;
  return `En çok değişen ${names(most)}, en az değişen ${names(least)}`;
}
