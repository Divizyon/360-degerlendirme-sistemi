// Sonuçlar sayfasının Dönem → Sprint → Ekip seçicileri (ortak PeriodSelect; Efe, 22 Aralık 2026). ?iterasyon=, ?sprint=
// ve ?ekip= iki görünümde ortaktır. Üstteki seçici değişince alttakiler o kapsama göre süzülür: dönem değişince sprint
// ve ekip düşer (dönemin en son sprinti, Tüm ekipler), sprint değişince ekip yeni sprintte de varsa korunur.
// 086 (CU-z8r3febjb0): Sprint sonuçları görünümünde Dönem seçici sayfa başlığındadır; adres ?sprint= ile bir sprint
// taşıyorsa Sprint (ilk seçenek "Tüm sprintler") ve Ekip seçicileri yine çizilir.
// Efe (23 Ara): sayfanın üstündeki "Sonuç türü" barı (Sprint sonuçları | Envanter sonuçları sekmeleri ve alt çizgi)
// kalktı. Envanter görünümü adresle (?gorunum=envanter) açılır, menüde öğesi yoktur; başlığındaki "Sprint sonuçları →"
// sprint görünümüne döner; simetriği Sprint sonuçları başlığındaki "Envanter sonuçları →" (InventoryResultsLink, 23 Ara).
// Seçiciler başlık satırının sağında, başlığın actions alanında durur.
import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { PeriodSelect } from "@/components/ui-kit/period-select";

import { ALL_TEAMS_ID, ALL_TEAMS_LABEL, resultsModeHref, resultsModeLabel, type ResultsMode } from "./results-mode";

const ALL_SPRINTS_ID = "tum-sprintler";

export type TopBarIteration = { id: number; name: string };
export type TopBarSprint = { id: number; name: string; dateLabel?: string; iterationId: number | null; teamIds: number[] };
export type TopBarTeam = { id: number; name: string };

export function ResultsScopeSelectors({
  current,
  iterations = [],
  sprints = [],
  teams = [],
  iterationId = null,
  sprintId = null,
  teamId = null,
  extra,
  allSprintsLabel,
}: {
  /** Seçici bağlantılarının açtığı görünüm. */
  current: ResultsMode;
  /** Dönemler (iterasyon), yeniden eskiye. Boşsa dönem seçici çizilmez. */
  iterations?: readonly TopBarIteration[];
  /** Sonucu yayımlanmış sprintler (ortak.sprints), yeniden eskiye; seçili döneme göre süzülür. */
  sprints?: readonly TopBarSprint[];
  /** Ekip adları; seçenekler seçili sprintin teamIds'inden. */
  teams?: readonly TopBarTeam[];
  iterationId?: number | null;
  sprintId?: number | null;
  /** null: "Tüm ekipler". */
  teamId?: number | null;
  /** Bu görünümün seçici bağlantılarında korunacak ek parametreler (ör. sprint görünümünde sekme). */
  extra?: readonly [string, string][];
  /** Verilirse Sprint seçicinin ilk seçeneği bu etiketle "bütün sprintler" olur (sprintId null iken seçili). */
  allSprintsLabel?: string;
}) {
  const href = (state: { iterationId?: number | null; sprintId?: number | null; teamId?: number | null }) =>
    resultsModeHref(current, { ...state, extra });
  const visibleSprints = iterationId === null ? sprints : sprints.filter((sprint) => sprint.iterationId === iterationId);
  const selectedSprint = visibleSprints.find((sprint) => sprint.id === sprintId) ?? null;
  const teamNames = new Map(teams.map((team) => [team.id, team.name]));

  const iterationOptions = iterations.map((iteration) => ({
    id: String(iteration.id),
    label: iteration.name,
    href: href({ iterationId: iteration.id }),
  }));
  const sprintOptions = [
    ...(allSprintsLabel && visibleSprints.length > 0
      ? [{ id: ALL_SPRINTS_ID, label: allSprintsLabel, description: null, href: href({ iterationId }) }]
      : []),
    ...visibleSprints.map((sprint) => ({
      id: String(sprint.id),
      label: sprint.name,
      description: sprint.dateLabel ?? null,
      href: href({
        iterationId: sprint.iterationId,
        sprintId: sprint.id,
        teamId: teamId !== null && sprint.teamIds.includes(teamId) ? teamId : null,
      }),
    })),
  ];
  const teamOptions = selectedSprint
    ? [
        { id: ALL_TEAMS_ID, label: ALL_TEAMS_LABEL, href: href({ iterationId, sprintId: selectedSprint.id }) },
        ...selectedSprint.teamIds.map((id) => ({
          id: String(id),
          label: teamNames.get(id) ?? `Ekip ${id}`,
          href: href({ iterationId, sprintId: selectedSprint.id, teamId: id }),
        })),
      ]
    : [];

  if (iterationOptions.length === 0 && sprintOptions.length === 0 && teamOptions.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2.5" data-slot="results-scope-selectors" data-print-hidden>
      {iterationOptions.length > 0 && (
        <PeriodSelect
          label="Dönem"
          options={iterationOptions}
          selectedId={iterationId !== null ? String(iterationId) : null}
        />
      )}
      {sprintOptions.length > 0 && (
        <PeriodSelect
          label="Sprint"
          options={sprintOptions}
          selectedId={selectedSprint ? String(selectedSprint.id) : allSprintsLabel ? ALL_SPRINTS_ID : null}
        />
      )}
      {teamOptions.length > 0 && (
        <PeriodSelect label="Ekip" options={teamOptions} selectedId={teamId !== null ? String(teamId) : ALL_TEAMS_ID} />
      )}
    </div>
  );
}

/** Envanter sonuçları başlığındaki "Sprint sonuçları →" bağlantısı; seçili dönem korunur. */
export function SprintResultsLink({ iterationId = null }: { iterationId?: number | null }) {
  return (
    <Link
      href={resultsModeHref("sprint", { iterationId })}
      data-print-hidden
      className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)] underline-offset-4 hover:text-[var(--text-primary)] hover:underline"
    >
      Sprint Sonuçları
      <ArrowRight aria-hidden="true" className="size-4" />
    </Link>
  );
}

/**
 * Sprint sonuçları başlığındaki "Envanter sonuçları →" bağlantısı (SprintResultsLink'in simetriği); seçili dönem korunur.
 * Yalnız envanter görünümünü açabilen rollere (program ekibi, direktör) çizilir; rol kontrolü sayfada.
 */
export function InventoryResultsLink({ iterationId = null }: { iterationId?: number | null }) {
  return (
    <Link
      href={resultsModeHref("envanter", { iterationId })}
      data-print-hidden
      className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)] underline-offset-4 hover:text-[var(--text-primary)] hover:underline"
    >
      {resultsModeLabel("envanter")}
      <ArrowRight aria-hidden="true" className="size-4" />
    </Link>
  );
}
