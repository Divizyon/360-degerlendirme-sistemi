// Sprint detayı sayfası (088): sonuçlar ekranındaki "Sprint detayı →" bağlantılarının açtığı sayfa. Yukarıdan aşağıya:
// geri bağlantısı; başlık satırı (sprint adı, örnekse "Örnek veri" rozeti ve görünür not, gri bilgi satırı, ince
// ayırıcı); büyük iki sütunlu kart (solda büyük puan, değişim ve üç içgörü; sağda turuncu puan seyri grafiği);
// istatistik kartları; yetkinlik değişim kartı; "Yetkinlik puanları" tablosu; "Direktör için öneriler".
// Modelde boş (null ya da boş liste) gelen bölümün kartı çizilmez. Server Component; hesap yok, her şey
// SprintDetailModel'den (sample.ts / data.ts) hazır gelir.
import Link from "next/link";

import { cn } from "@/lib/utils";
import { formatScore } from "@/features/team-results/results-overview";

import { CompetencyChangeBars } from "./competency-change-bars";
import { CompetencyScoresTable } from "./competency-scores-table";
import type { SprintDetailInsight, SprintDetailModel } from "./model";
import { Recommendations } from "./recommendations";
import { StatCards } from "./stat-cards";
import { TrendChart } from "./trend-chart";

export const BACK_LINK_LABEL = "Tüm sprintlere dön";
/** Örnek veri modunda başlığın altındaki görünür açıklama (role="status"); rozetin title'ı da aynı metin. */
export const SPRINT_DETAIL_SAMPLE_NOTE = "Bu sayfa örnek veriyle gösteriliyor; puanlar ve kişiler gerçek değildir.";

/** Başlığın altındaki gri satır: "Sprint detayı · Aralık 2026 dönemi · 6 kişi". */
export function sprintDetailMeta(model: Pick<SprintDetailModel, "iterationName" | "peopleCount">): string {
  const parts = [
    "Sprint detayı",
    model.iterationName.trim() === "" ? null : `${model.iterationName.trim()} dönemi`,
    model.peopleCount === null ? null : `${model.peopleCount} kişi`,
  ];
  return parts.filter((part): part is string => part !== null).join(" · ");
}

function SampleDataBadge() {
  return (
    <span
      data-slot="sample-data-badge"
      title={SPRINT_DETAIL_SAMPLE_NOTE}
      className="ml-3 inline-flex items-center rounded-full bg-[var(--accent-subtle)] px-2.5 py-0.5 align-middle font-sans text-xs font-semibold tracking-normal text-[var(--status-warning-fg)]"
    >
      Örnek veri
    </span>
  );
}

function BackLink({ href }: { href: string }) {
  return (
    <Link
      href={href}
      data-slot="back-link"
      className={cn(
        "inline-flex w-fit items-center gap-1 text-sm font-semibold text-[var(--accent-text)] hover:underline",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]",
      )}
    >
      <span aria-hidden="true">‹</span>
      {BACK_LINK_LABEL}
    </Link>
  );
}

function ScoreDeltaLine({ delta, previousCaption }: { delta: number | null; previousCaption: string | null }) {
  if (delta === null && previousCaption === null) return null;
  const rounded = delta === null ? null : Math.round(delta * 100) / 100;
  return (
    <p className="text-sm tabular-nums" data-slot="score-delta">
      {rounded !== null && rounded > 0 && (
        <span data-trend="up" className="font-semibold text-[var(--status-success-fg)]">
          <span aria-hidden="true">▲ </span>
          {formatScore(rounded)}
          <span className="sr-only"> arttı</span>
        </span>
      )}
      {rounded !== null && rounded < 0 && (
        <span data-trend="down" className="font-semibold text-[var(--status-error-fg)]">
          <span aria-hidden="true">▼ </span>
          {formatScore(-rounded)}
          <span className="sr-only"> azaldı</span>
        </span>
      )}
      {rounded === 0 && (
        <span data-trend="flat" className="font-semibold text-[var(--text-secondary)]">
          {formatScore(0)}
          <span className="sr-only"> değişmedi</span>
        </span>
      )}
      {previousCaption !== null && (
        <span className="text-[var(--text-secondary)]">
          {rounded !== null ? " · " : ""}
          {previousCaption}
        </span>
      )}
    </p>
  );
}

const INSIGHT_ICON: Record<SprintDetailInsight["kind"], { glyph: string; tone: "success" | "error" }> = {
  "trend-up": { glyph: "▲", tone: "success" },
  "trend-down": { glyph: "▼", tone: "error" },
  strength: { glyph: "★", tone: "success" },
  attention: { glyph: "!", tone: "error" },
};

function InsightRow({ insight }: { insight: SprintDetailInsight }) {
  const icon = INSIGHT_ICON[insight.kind];
  return (
    <li className="flex items-start gap-3" data-insight={insight.kind}>
      <span
        aria-hidden="true"
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-[4px] text-sm font-bold",
          icon.tone === "success"
            ? "bg-[color-mix(in_srgb,var(--status-success-fg)_14%,transparent)] text-[var(--status-success-fg)]"
            : "bg-[color-mix(in_srgb,var(--status-error-fg)_14%,transparent)] text-[var(--status-error-fg)]",
        )}
      >
        {icon.glyph}
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="font-semibold text-[var(--text-primary)]">{insight.title}</p>
        <p className="text-sm text-[var(--text-secondary)]">{insight.body}</p>
      </div>
    </li>
  );
}

function hasTrend(model: SprintDetailModel): boolean {
  return model.trend.points.some((point) => point.value !== null);
}

/** Büyük iki sütunlu kart; puan, içgörü ve seyrin hiçbiri yoksa çizilmez. */
export function SprintHeroCard({ model }: { model: SprintDetailModel }) {
  const showTrend = hasTrend(model);
  if (model.score === null && model.insights.length === 0 && !showTrend) return null;
  return (
    <section
      aria-label="Genel puan ve seyir"
      data-slot="card"
      className={cn(
        "grid overflow-clip rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]",
        showTrend && "lg:grid-cols-2",
      )}
    >
      <div className="flex flex-col gap-6 p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <p className="font-heading text-[4.5rem] leading-none font-semibold tracking-tight text-[var(--text-primary)] tabular-nums">
            {model.score === null ? "—" : formatScore(model.score)}
          </p>
          <div className="flex flex-col gap-1">
            <p className="font-semibold text-[var(--text-primary)]">Genel puan, 5 üzerinden</p>
            <ScoreDeltaLine delta={model.delta} previousCaption={model.previousCaption} />
          </div>
        </div>
        {model.insights.length > 0 && (
          <ul aria-label="Öne çıkanlar" className="flex flex-col gap-4">
            {model.insights.map((insight, index) => (
              <InsightRow key={`${insight.kind}-${index}`} insight={insight} />
            ))}
          </ul>
        )}
      </div>
      {showTrend && (
        <div
          data-slot="trend"
          className="flex min-w-0 flex-col gap-3 border-t border-[var(--border-default)] p-5 sm:p-6 lg:border-t-0 lg:border-l"
        >
          <div className="flex flex-col gap-1">
            <h2 className="text-h3">{model.trend.title}</h2>
            <p className="text-sm text-[var(--text-secondary)]">{model.trend.subtitle}</p>
          </div>
          <TrendChart points={model.trend.points} />
        </div>
      )}
    </section>
  );
}

export function SprintDetailView({ model }: { model: SprintDetailModel }) {
  return (
    <div className="flex flex-col gap-6">
      <BackLink href={model.backHref} />
      <header className="flex flex-col gap-2 border-b border-[var(--border-default)] pb-5">
        <h1>
          {model.sprintName}
          {model.sample && <SampleDataBadge />}
        </h1>
        {model.sample && (
          <p role="status" data-slot="sample-data-note" className="text-sm text-[var(--text-secondary)]">
            {SPRINT_DETAIL_SAMPLE_NOTE}
          </p>
        )}
        <p className="text-[var(--text-secondary)]">{sprintDetailMeta(model)}</p>
      </header>
      <SprintHeroCard model={model} />
      <StatCards stats={model.stats} />
      <CompetencyChangeBars change={model.competencyChange} />
      <CompetencyScoresTable scores={model.competencyScores} />
      <Recommendations items={model.recommendations} />
    </div>
  );
}
