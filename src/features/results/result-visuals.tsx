// Sonuç ekranlarının ortak görsel parçaları (CU-z8r3fedk9n, prototip uyarlaması). Server Component uyumlu,
// JavaScript gerektirmez; renkler globals.css token'larından gelir. Puanlar burada hesaplanmaz, yalnız çizilir.
import type { ReactNode } from "react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatScore } from "@/features/results/calculate-results";

import {
  gapHalfWidthPercent,
  heatMixPercent,
  scorePercent,
  SCORE_MAX,
} from "./result-visuals-math";

/** Yarım daire gösterge (program geneli). Puan yoksa yalnız boş iz çizilir. */
export function ScoreGauge({
  score,
  label,
}: {
  score: number | null;
  label: string;
}) {
  const radius = 80;
  const length = Math.PI * radius;
  const filled = (scorePercent(score) / 100) * length;
  return (
    <svg
      viewBox="0 0 200 110"
      className="mx-auto w-full max-w-[220px]"
      role="img"
      aria-label={label}
    >
      <path
        d="M20 100 A80 80 0 0 1 180 100"
        fill="none"
        stroke="var(--bg-muted)"
        strokeWidth="16"
        strokeLinecap="round"
      />
      {score !== null && (
        <path
          d="M20 100 A80 80 0 0 1 180 100"
          fill="none"
          stroke="var(--accent-default)"
          strokeWidth="16"
          strokeLinecap="round"
          strokeDasharray={`${filled} ${length}`}
        />
      )}
    </svg>
  );
}

/** Büyük puan: "3,8 / 5". Puan yoksa `empty` yazılır (sıfır gösterilmez). */
export function BigScore({
  score,
  empty = "—",
}: {
  score: number | null;
  empty?: string;
}) {
  if (score === null)
    return <p className="text-[var(--text-secondary)]">{empty}</p>;
  return (
    <p className="font-heading text-[2.4em] leading-none font-semibold tabular-nums">
      {formatScore(score)}
      <span className="text-base font-semibold text-[var(--text-secondary)]">
        {" "}
        / {SCORE_MAX}
      </span>
    </p>
  );
}

/** Kalın yatay puan çubuğu. `tone` vurgu (varsayılan) ya da ısı rengi. */
export function ScoreBar({
  score,
  tone = "accent",
}: {
  score: number | null;
  tone?: "accent" | "heat";
}) {
  const color =
    tone === "heat"
      ? `color-mix(in oklab, var(--accent-default) ${heatMixPercent(score)}%, var(--chart-self))`
      : "var(--accent-default)";
  return (
    <div
      className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]"
      aria-hidden="true"
    >
      {score !== null && (
        <div
          className="h-full rounded-full"
          style={{ width: `${scorePercent(score)}%`, background: color }}
        />
      )}
    </div>
  );
}

/** Isı hücresi sınıfı ve rengi: başka ekranlardaki mevcut puan metnine aynı görünümü vermek için. */
export const HEAT_CHIP_CLASS = "inline-block rounded-md px-2 py-0.5 font-semibold tabular-nums text-[var(--text-primary)]";

export function heatStyle(score: number): { background: string } {
  return {
    background: `color-mix(in oklab, var(--accent-default) ${heatMixPercent(score)}%, var(--bg-surface))`,
  };
}

/** Isı rengiyle boyanmış puan hücresi. Puan yoksa `empty` metni (ör. "Hesaplanamadı"). */
export function HeatScore({
  score,
  empty,
}: {
  score: number | null;
  empty: ReactNode;
}) {
  if (score === null)
    return <span className="text-[var(--text-secondary)]">{empty}</span>;
  return (
    <span
      className="inline-block rounded-md px-2 py-0.5 font-semibold tabular-nums text-[var(--text-primary)]"
      style={{
        background: `color-mix(in oklab, var(--accent-default) ${heatMixPercent(score)}%, var(--bg-surface))`,
      }}
    >
      {formatScore(score)}
    </span>
  );
}

/** Ortadan iki yana açılan fark çubuğu: pozitif (kendini yüksek görüyor) vurgu, negatif bilgi rengi. */
export function GapBar({ gap }: { gap: number | null }) {
  if (gap === null)
    return <span className="text-sm text-[var(--text-secondary)]">—</span>;
  const half = gapHalfWidthPercent(gap);
  const positive = gap >= 0;
  return (
    <div className="flex items-center gap-2">
      <div
        className="relative h-2 flex-1 rounded-full bg-[var(--bg-muted)]"
        aria-hidden="true"
      >
        <div className="absolute inset-y-[-3px] left-1/2 w-px bg-[var(--border-strong)]" />
        <div
          className="absolute inset-y-0 rounded-full"
          style={
            positive
              ? {
                  left: "50%",
                  width: `${half}%`,
                  background: "var(--accent-default)",
                }
              : {
                  right: "50%",
                  width: `${half}%`,
                  background: "var(--status-info-fg)",
                }
          }
        />
      </div>
      <b
        className="w-10 text-right text-sm tabular-nums"
        style={{
          color: positive
            ? "var(--status-warning-fg)"
            : "var(--status-info-fg)",
        }}
      >
        {positive ? "+" : "−"}
        {formatScore(Math.abs(gap))}
      </b>
    </div>
  );
}

/** Başlıklı kart kabuğu: prototipteki "ch" (başlık + alt yazı) düzeni. */
export function VisualCard({
  title,
  description,
  action,
  children,
  className,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex flex-col gap-1">
            <CardTitle>{title}</CardTitle>
            {description && <CardDescription>{description}</CardDescription>}
          </div>
          {action}
        </div>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

/** Güçlü yönler / gelişim alanları listesi. Liste boşsa kart çizilmez. */
export function RankedListCard({
  title,
  items,
  tone,
}: {
  title: string;
  items: readonly { id: string; name: string; score: number | null }[];
  tone: "strength" | "growth";
}) {
  if (items.length === 0) return null;
  return (
    <Card
      className={
        tone === "strength"
          ? "bg-[var(--accent-subtle)]"
          : "bg-[var(--bg-muted)]"
      }
      aria-label={title}
    >
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col gap-2">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-3"
            >
              <span>{item.name}</span>
              <b className="tabular-nums">
                {item.score === null ? "—" : formatScore(item.score)}
              </b>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

/** KPI kartı: küçük etiket, büyük değer, isteğe bağlı alt satır. */
export function KpiCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-1">
        <p className="text-sm text-[var(--text-secondary)]">{label}</p>
        <p className="font-heading text-xl font-semibold">{value}</p>
        {hint && (
          <div className="text-sm text-[var(--text-secondary)]">{hint}</div>
        )}
      </CardContent>
    </Card>
  );
}
