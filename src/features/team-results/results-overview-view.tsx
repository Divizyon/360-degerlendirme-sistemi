// Sonuçlar sayfasının "Sprint sonuçları" özeti (086, CU-z8r3febjb0; kart birimi sprint + ekip, 23 Aralık). Yukarıdan
// aşağıya: özet satırı (çok büyük genel puan ortalaması, önceki döneme göre fark; sağda katılım ve ilerleme çubuğu),
// büyük kart (veriden üretilen başlık, alt yazı; gösterilen dönemin her sprinti için ince dikey çizgilerle ayrılmış ekip
// sütunları), altında ekip puan kartları ve yetkinlik değişimi tablosu. Server Component; hesaplar team-summary.ts'deki
// buildTeamSummaryModel'de, burada yalnız gösterim.
import { MeterBar } from "@/components/ui-kit/meter-bar";
import { cn } from "@/lib/utils";

import { CompetencyChangeTableCard } from "./competency-change-table";
import { formatScore, formatSignedDelta } from "./results-overview";
import { TeamScoreCard } from "./sprint-score-card";
import { TeamSparkColumn } from "./sprint-spark-column";
import type { TeamSummaryGroup, TeamSummaryModel } from "./team-summary";

/** Başlığın altındaki gri satır: "360° Değerlendirme · 1 sprint, 4 ekip, 23 kişi". */
export function resultsSubtitle(
  model: (Pick<TeamSummaryModel, "sprintCount" | "peopleCount"> & { teamCount?: number }) | null,
): string {
  if (model === null) return "360° Değerlendirme";
  const counts = [
    `${model.sprintCount} sprint`,
    model.teamCount === undefined ? null : `${model.teamCount} ekip`,
    model.peopleCount === null ? null : `${model.peopleCount} kişi`,
  ]
    .filter((part): part is string => part !== null)
    .join(", ");
  return `360° Değerlendirme · ${counts}`;
}

function deltaClass(value: number): string {
  if (value > 0) return "text-[var(--status-success-fg)]";
  if (value < 0) return "text-[var(--status-error-fg)]";
  return "text-[var(--text-secondary)]";
}

/** Özet satırı (kart değil): solda çok büyük ortalama ve fark, sağda katılım. */
function ResultsSummaryRow({ model }: { model: TeamSummaryModel }) {
  const { average, averageDelta, previousCaption, participation } = model;
  return (
    <section aria-label="Genel puan ortalaması ve katılım" className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <p className="font-heading text-[4.5rem] leading-none font-semibold tracking-tight tabular-nums">
          {average === null ? "—" : formatScore(average)}
        </p>
        <div className="flex flex-col gap-1">
          <p className="font-semibold text-[var(--text-primary)]">Genel puan ortalaması, 5 üzerinden</p>
          {averageDelta !== null && previousCaption !== null && (
            <p className="text-sm tabular-nums">
              <span className={cn("font-semibold", deltaClass(averageDelta))}>{formatSignedDelta(averageDelta)}</span>
              <span className="text-[var(--text-secondary)]"> · {previousCaption}</span>
            </p>
          )}
        </div>
      </div>
      <div className="flex w-full max-w-sm min-w-64 flex-col gap-2 sm:w-auto">
        <p className="flex items-baseline justify-between gap-4 text-sm">
          <span className="font-semibold text-[var(--text-primary)]">Katılım</span>
          <span className="tabular-nums">
            <b className="font-semibold text-[var(--text-primary)]">
              {participation.percent === null ? "—" : `%${participation.percent}`}
            </b>
            <span className="text-[var(--text-secondary)]">
              {" "}
              · {participation.submitted} / {participation.expected} form
            </span>
          </span>
        </p>
        <MeterBar
          percent={participation.percent ?? 0}
          label="Katılım"
          color="color-mix(in srgb, var(--accent-default) 60%, var(--bg-muted))"
        />
      </div>
    </section>
  );
}

/** Bir sprintin ekip sütunları; birden çok sprint varsa üstünde sprintin adı. */
function GroupColumns({ group, showName }: { group: TeamSummaryGroup; showName: boolean }) {
  return (
    <div className="overflow-clip border-t border-[var(--border-default)]" data-slot="sprint-group">
      {showName && (
        <p className="px-5 pt-3 pb-2 text-xs font-semibold tracking-[.02em] text-[var(--accent-text)] uppercase sm:px-6">
          {group.sprintName}
        </p>
      )}
      {/* Sütunların sol ve üst çizgisi; ilk sütun ve ilk satırınki -1px kaydırmayla kartın dışında kalır. */}
      <ul aria-label={`${group.sprintName} ekipleri`} className="-mt-px -ml-px grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        {group.columns.map((column) => (
          <TeamSparkColumn key={column.key} column={column} />
        ))}
      </ul>
    </div>
  );
}

/**
 * Büyük kart: veriden üretilen başlık, alt yazı ve her sprint için ekip sütunları (4, dar ekranda 2 ve 1 sütun). Sıra
 * modelden gelir (sprint başlangıcı; sprintin içinde değişime göre büyükten küçüğe).
 */
function TeamSummaryCard({ model }: { model: TeamSummaryModel }) {
  const groups = model.groups.filter((group) => group.columns.length > 0);
  return (
    <section
      aria-labelledby="sprint-summary-title"
      data-slot="card"
      // overflow-clip (hidden değil): yazdırmada globals.css .overflow-hidden'ı açar; sütun çizgisi kırpması bozulmasın.
      className="overflow-clip rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]"
    >
      <div className="flex flex-col gap-1.5 px-5 pt-5 pb-4 sm:px-6">
        <h2 id="sprint-summary-title" className="text-h2">
          {model.headline}
        </h2>
        <p className="text-[var(--text-secondary)]">{model.subtitle}</p>
      </div>
      {groups.map((group) => (
        <GroupColumns key={group.sprintId} group={group} showName={groups.length > 1} />
      ))}
    </section>
  );
}

/**
 * Büyük kartın altındaki ekip puan kartları (4, orta ekranda 2, dar ekranda 1 sütun), ekiplerin doğal sırasında. Birden
 * çok sprint varsa her sprintin kartları kendi başlığıyla ayrı ızgarada.
 */
function TeamScoreCards({ model }: { model: Pick<TeamSummaryModel, "groups"> }) {
  const groups = model.groups.filter((group) => group.cards.length > 0);
  if (groups.length === 0) return null;
  return (
    <section aria-label="Ekip puanları" className="flex flex-col gap-4">
      {groups.map((group) => (
        <div key={group.sprintId} className="flex flex-col gap-2">
          {groups.length > 1 && (
            <h3 className="text-xs font-semibold tracking-[.02em] text-[var(--accent-text)] uppercase">{group.sprintName}</h3>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {group.cards.map((card) => (
              <TeamScoreCard key={card.key} card={card} />
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}

export function ResultsSummarySection({ model }: { model: TeamSummaryModel }) {
  return (
    <div className="flex flex-col gap-6">
      <ResultsSummaryRow model={model} />
      <TeamSummaryCard model={model} />
      <TeamScoreCards model={model} />
      <CompetencyChangeTableCard table={model.competencyChanges} />
    </div>
  );
}
