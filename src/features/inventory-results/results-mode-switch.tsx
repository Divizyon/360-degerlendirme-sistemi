// Sonuçlar sayfasının en üstündeki ortak bar (Efe, 22 Aralık 2026): solda "Sprint sonuçları" | "Envanter sonuçları",
// sağda iki görünümü birlikte etkileyen Dönem → Sprint → Ekip seçicileri (ortak PeriodSelect). SegmentTabs kalıbı, yeni
// renk yok. "Sonuç türü" etiketi ve alt çizgiyle sayfanın geri kalanından ayrılır. ?iterasyon=, ?sprint= ve ?ekip= iki
// görünümde ortaktır, görünüm değişince korunur. Üstteki seçici değişince alttakiler o kapsama göre süzülür: dönem
// değişince sprint ve ekip düşer (dönemin en son sprinti, Tüm ekipler), sprint değişince ekip yeni sprintte de varsa
// korunur.
// 086 (CU-z8r3febjb0): Sprint sonuçları görünümünde Dönem seçici sayfa başlığına taşındı; bar yalnız "Sonuç türü"nü
// gösterir. Adres ?sprint= ile bir sprint taşıyorsa Sprint (ilk seçenek "Tüm sprintler") ve Ekip seçicileri yine çizilir.
import { PeriodSelect } from "@/components/ui-kit/period-select";
import { SegmentTabs } from "@/features/sprint-people/segment-tabs";

import { ALL_TEAMS_ID, ALL_TEAMS_LABEL, RESULTS_MODES, resultsModeHref, type ResultsMode } from "./results-mode";

const ALL_SPRINTS_ID = "tum-sprintler";

export type TopBarIteration = { id: number; name: string };
export type TopBarSprint = { id: number; name: string; dateLabel?: string; iterationId: number | null; teamIds: number[] };
export type TopBarTeam = { id: number; name: string };

export function ResultsModeSwitch({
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

  return (
    <div className="flex flex-col gap-2 border-b border-[var(--border-default)] pb-4" data-print-hidden>
      <span className="text-xs font-semibold tracking-wide text-[var(--text-secondary)] uppercase">Sonuç türü</span>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentTabs
          ariaLabel="Sonuç türü"
          current={current}
          items={RESULTS_MODES.map((mode) => ({ ...mode, href: resultsModeHref(mode.id, { iterationId, sprintId, teamId }) }))}
        />
        <div className="flex flex-wrap items-center gap-3">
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
      </div>
    </div>
  );
}
