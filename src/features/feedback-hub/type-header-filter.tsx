"use client";

import { SoftGetForm } from "@/components/ui-kit/soft-get-form";

import {
  ALL_TEAMS_VALUE,
  GIVEN_TYPE_LABELS,
  type GivenStatusFilter,
  type GivenTypeFilter,
  TEAM_PARAM,
} from "./given-feedback";

export function TypeHeaderFilter({
  periodId,
  allTeams = false,
  typeFilter,
  statusFilter,
  searchQuery,
}: {
  periodId: string;
  allTeams?: boolean;
  typeFilter: GivenTypeFilter;
  statusFilter: GivenStatusFilter;
  searchQuery: string;
}) {
  return (
    <SoftGetForm
      action="/geri-bildirimler"
      className="inline-flex items-center gap-1.5"
    >
      <input type="hidden" name="gorunum" value="verilen" />
      <input type="hidden" name="degerlendirme" value={periodId} />
      {allTeams ? <input type="hidden" name={TEAM_PARAM} value={ALL_TEAMS_VALUE} /> : null}
      {statusFilter !== "all" ? (
        <input type="hidden" name="durum" value={statusFilter} />
      ) : null}
      {searchQuery !== "" ? (
        <input type="hidden" name="ara" value={searchQuery} />
      ) : null}

      <select
        key={typeFilter}
        name="tur"
        defaultValue={typeFilter}
        aria-label="Değerlendirme türüne göre filtrele"
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
        className="h-8 rounded-[var(--radius-button)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 text-xs font-semibold text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
      >
        <option value="all">Tüm türler</option>
        <option value="teammate">{GIVEN_TYPE_LABELS.teammate}</option>
        <option value="mentor">{GIVEN_TYPE_LABELS.mentor}</option>
        <option value="program_team">{GIVEN_TYPE_LABELS.program_team}</option>
      </select>

      <button
        type="submit"
        className="sr-only focus:not-sr-only focus:rounded-[var(--radius-button)] focus:bg-[var(--bg-muted)] focus:px-2 focus:py-1 focus:text-xs focus:font-semibold focus:text-[var(--text-primary)]"
      >
        Uygula
      </button>
    </SoftGetForm>
  );
}
