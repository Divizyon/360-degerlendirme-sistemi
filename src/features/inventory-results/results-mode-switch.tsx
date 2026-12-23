// Sonuçlar sayfasının üst bölümü (Efe, 23 Aralık 2026): tarayıcı penceresi gibi. En üstte "Sprint sonuçları" | "Envanter
// sonuçları" sekmeleri (ortak BrowserTabs), sekmenin açıldığı panel tek araç çubuğu: solda iki görünümü birlikte etkileyen
// Dönem → Sprint → Ekip seçicileri (ortak PeriodSelect), sağda sayfanın işlemleri (`actions`: İşlemler menüsü, PDF).
// Kartlar panelin dışında, altta durur (kart içinde kart olmasın). ?iterasyon=, ?sprint= ve ?ekip= iki görünümde ortaktır,
// görünüm değişince korunur. Üstteki seçici değişince alttakiler o kapsama göre süzülür: dönem değişince sprint ve ekip
// düşer (dönemin en son sprinti, Tüm ekipler), sprint değişince ekip yeni sprintte de varsa korunur.
import type * as React from "react";

import { BrowserTabs } from "@/components/ui-kit/browser-tabs";
import { PeriodSelect } from "@/components/ui-kit/period-select";

import { ALL_TEAMS_ID, ALL_TEAMS_LABEL, RESULTS_MODES, resultsModeHref, type ResultsMode } from "./results-mode";

// Telefonda etiketler aynı genişlikte, seçiciler satırı doldurur; geniş ekranda üçü ve işlemler tek satıra sığar.
const SELECT_CLASS =
  "w-full sm:w-auto [&>span]:w-14 sm:[&>span]:w-auto [&_button]:min-w-0 [&_button]:flex-1 sm:[&_button]:min-w-40 sm:[&_button]:max-w-60 sm:[&_button]:flex-none";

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
  actions,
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
  /** Araç çubuğunun sağındaki işlemler (İşlemler menüsü, PDF). */
  actions?: React.ReactNode;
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
  const sprintOptions = visibleSprints.map((sprint) => ({
    id: String(sprint.id),
    label: sprint.name,
    description: sprint.dateLabel ?? null,
    href: href({
      iterationId: sprint.iterationId,
      sprintId: sprint.id,
      teamId: teamId !== null && sprint.teamIds.includes(teamId) ? teamId : null,
    }),
  }));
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

  // Hata durumunda seçici de işlem de yoksa panelden yalnız sekmelerin altındaki çizgi kalır.
  const emptyToolbar = iterationOptions.length + sprintOptions.length + teamOptions.length === 0 && !actions;

  return (
    <div data-print-hidden>
      <BrowserTabs
        label="Sonuç türü"
        current={current}
        tabs={RESULTS_MODES.map((mode) => ({
          key: mode.id,
          label: mode.label,
          href: resultsModeHref(mode.id, { iterationId, sprintId, teamId }),
        }))}
        className={
          emptyToolbar
            ? "[&>[data-browser-tab-panel]]:rounded-none [&>[data-browser-tab-panel]]:border-x-0 [&>[data-browser-tab-panel]]:border-b-0 [&>[data-browser-tab-panel]]:p-0"
            : "[&>[data-browser-tab-panel]]:p-3"
        }
      >
        <div className="flex flex-wrap items-center gap-3">
          {iterationOptions.length > 0 && (
            <PeriodSelect
              label="Dönem"
              options={iterationOptions}
              selectedId={iterationId !== null ? String(iterationId) : null}
              className={SELECT_CLASS}
            />
          )}
          {sprintOptions.length > 0 && (
            <PeriodSelect
              label="Sprint"
              options={sprintOptions}
              selectedId={selectedSprint ? String(selectedSprint.id) : null}
              className={SELECT_CLASS}
            />
          )}
          {teamOptions.length > 0 && (
            <PeriodSelect
              label="Ekip"
              options={teamOptions}
              selectedId={teamId !== null ? String(teamId) : ALL_TEAMS_ID}
              className={SELECT_CLASS}
            />
          )}
          {actions && <div className="ml-auto flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      </BrowserTabs>
    </div>
  );
}
