// Mentor ekranlarının ortak görsel parçaları (UI uyarlaması): puan halkası, puan çubuğu, KPI kartı.
// Yalnızca globals.css token'larını kullanır; veri hesaplamaz, verilen puanı gösterir.
import type { ReactNode } from "react";

import { Card } from "@/components/ui/card";
import { formatScore } from "@/features/results/calculate-results";
import { cn } from "@/lib/utils";

export const MAX_SCORE = 5;

/** Puanı 0–5 aralığında yüzdeye çevirir; aralık dışı değerler kırpılır. */
export function scorePercent(score: number): number {
  return Math.min(Math.max(score / MAX_SCORE, 0), 1) * 100;
}

/** Genel puan halkası (1–5). Puan yoksa çizilmez; çağıran "—" gösterir. */
export function ScoreRing({ score, label }: { score: number; label: string }) {
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const filled = (scorePercent(score) / 100) * circumference;
  return (
    <svg viewBox="0 0 100 100" className="size-24 shrink-0 -rotate-90" role="img" aria-label={label}>
      <circle cx="50" cy="50" r={radius} fill="none" strokeWidth="10" stroke="var(--bg-muted)" />
      <circle
        cx="50"
        cy="50"
        r={radius}
        fill="none"
        strokeWidth="10"
        strokeLinecap="round"
        stroke="var(--accent-default)"
        strokeDasharray={`${filled} ${circumference}`}
      />
    </svg>
  );
}

/** Tek puan çubuğu: etiket, dolu çubuk ve değer. Puan yoksa çubuk çizilmez, değer yerine "—" yazılır. */
export function ScoreBar({ label, score, color }: { label: ReactNode; score: number | null; color?: string }) {
  return (
    <div className="flex items-center gap-3">
      <div className="w-36 shrink-0 text-sm font-semibold sm:w-44">{label}</div>
      <div className="h-3 min-w-0 flex-1 overflow-hidden rounded-[var(--radius-field)] bg-[var(--bg-muted)]" aria-hidden="true">
        {score === null ? null : (
          <div
            className="h-full rounded-[var(--radius-field)]"
            style={{ width: `${scorePercent(score)}%`, background: color ?? "var(--accent-default)" }}
          />
        )}
      </div>
      <div className="w-9 shrink-0 text-right text-sm font-semibold tabular-nums">
        {score === null ? <span className="text-[var(--text-secondary)]">—</span> : formatScore(score)}
      </div>
    </div>
  );
}

/** KPI kartı: simge kutusu, etiket, büyük değer ve alt not. */
export function KpiCard({
  icon,
  label,
  children,
  note,
  className,
}: {
  icon: ReactNode;
  label: string;
  children: ReactNode;
  note?: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("flex-row items-center gap-4 px-5", className)}>
      <span
        aria-hidden="true"
        className="grid size-11 shrink-0 place-items-center rounded-[var(--radius-card)] bg-[var(--accent-subtle)] text-[var(--accent-text)] [&_svg]:size-5"
      >
        {icon}
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="text-sm text-[var(--text-secondary)]">{label}</p>
        <div className="font-heading text-display leading-none font-semibold tabular-nums">{children}</div>
        {note ? <p className="text-sm text-[var(--text-secondary)]">{note}</p> : null}
      </div>
    </Card>
  );
}
