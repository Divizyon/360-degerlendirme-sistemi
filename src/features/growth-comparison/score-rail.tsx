// The two-dot score line of a comparison (Efe, 23 Ara): the axis zooms in to the scores (scoreScale, with a
// "Ölçek: x–y" note), close dots stay at least 24px apart (pairLefts) and the line between them is thick and,
// for the same subject, coloured by the change's direction. Shared by Gelişim karşılaştırması and the
// participant's Karşılaştırma.
import { BOTH_SIDES, changeLineColor, formatScaleTick, pairLefts, scoreScale, SIDE_COLORS } from "./side-style";

export function ScoreRail({ first, second, judged }: { first: number | null; second: number | null; judged: boolean }) {
  const scores = [first, second].filter((score) => score !== null);
  const [low, high] = [Math.min(...scores), Math.max(...scores)];
  // Efe (23 Ara): the axis zooms in to the two scores (scoreScale); close dots stay >= 24px apart.
  const scale = scoreScale(scores);
  const lefts = pairLefts(scale, low, high);
  const sameScore = scores.length === 2 && low === high;
  const leftOf = (score: number) =>
    scores.length < 2 || sameScore ? `${scale.percent(score)}%` : score === low ? lefts.low : lefts.high;
  return (
    <div aria-hidden="true" className="mx-2.5">
      <div className="relative h-2 rounded-[var(--radius-card)] bg-[var(--bg-muted)]">
        {scores.length === 2 && !sameScore ? (
          <span
            data-slot="change-line"
            className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full"
            style={{ left: lefts.low, right: `calc(100% - ${lefts.high})`, background: changeLineColor(first, second, judged) }}
          />
        ) : null}
        {(["first", "second"] as const).map((side) => {
          const score = side === "first" ? first : second;
          return score === null ? null : (
            <span
              key={side}
              className="absolute top-1/2 size-5 -translate-1/2 rounded-full border-2 border-[var(--bg-surface)]"
              style={{ left: leftOf(score), background: sameScore ? BOTH_SIDES : SIDE_COLORS[side] }}
            />
          );
        })}
      </div>
      <div className="relative mt-3 h-5 text-[13px] text-[var(--text-secondary)] tabular-nums">
        {scale.ticks.map((tick) => (
          <span key={tick} className="absolute -translate-x-1/2" style={{ left: `${scale.percent(tick)}%` }}>
            {formatScaleTick(tick)}
          </span>
        ))}
      </div>
      {scale.zoomed ? <p className="mt-1 text-center text-xs text-[var(--text-secondary)]">Ölçek: {scale.label}</p> : null}
    </div>
  );
}
