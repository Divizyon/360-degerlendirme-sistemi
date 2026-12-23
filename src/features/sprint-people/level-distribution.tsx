// "Program geneli" kartındaki kişi dağılımı (Efe, 23 Aralık 2026): sprintin kişileri kişi seviyesi listesinin
// (iteration_levels, scope = person) hangi seviyesinde. Kişiler sekmesiyle aynı seviye (SprintPerson.levelRank); ad ve
// kişi puanı yok, yalnız sayılar. Renk, seviyenin aralığının ortasındaki puanın ısı rengi (heatStyle).
import { heatStyle } from "@/components/ui-kit/heat-cell";
import type { IterationLevel } from "@/features/program-levels/iteration-levels-rules";

import type { SprintPerson } from "./build-sprint-people";

/** Seviye başına kişi sayısı (liste sırasıyla); `unplaced`: puanı ya da uygun aralığı olmayan kişiler. */
export function countLevels(
  people: readonly Pick<SprintPerson, "levelRank">[],
  levelCount: number,
): { counts: number[]; unplaced: number } {
  const counts = Array.from({ length: levelCount }, () => 0);
  let unplaced = 0;
  for (const { levelRank } of people) {
    if (levelRank && levelRank.rank <= levelCount) counts[levelRank.rank - 1] += 1;
    else unplaced += 1;
  }
  return { counts, unplaced };
}

export function LevelDistribution({
  people,
  levels,
}: {
  people: readonly Pick<SprintPerson, "levelRank">[];
  levels: readonly IterationLevel[];
}) {
  const { counts, unplaced } = countLevels(people, levels.length);
  const placed = people.length - unplaced;
  if (placed === 0) return null;
  const color = (level: IterationLevel) => heatStyle((level.minScore + level.maxScore) / 2).background;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-semibold">Kişilerin seviye dağılımı</p>
      <div aria-hidden="true" className="overview-day-rise flex h-3 gap-0.5 overflow-hidden rounded-[var(--radius-button)]">
        {levels.map((level, index) =>
          counts[index] === 0 ? null : (
            <span key={level.label} style={{ flexGrow: counts[index], flexBasis: 0, background: color(level) }} />
          ),
        )}
      </div>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
        {levels.map((level, index) => (
          <li key={level.label} className="flex items-center gap-2">
            <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full border border-[var(--border-strong)]" style={{ background: color(level) }} />
            <span className="min-w-0 truncate text-[var(--text-secondary)]" title={level.label}>
              {level.label}
            </span>
            <b className="ml-auto tabular-nums">
              {counts[index]}
              <span className="sr-only"> kişi</span>
            </b>
          </li>
        ))}
      </ul>
      {unplaced > 0 && <p className="text-xs text-[var(--text-secondary)]">{unplaced} kişinin seviyesi yok.</p>}
    </div>
  );
}
