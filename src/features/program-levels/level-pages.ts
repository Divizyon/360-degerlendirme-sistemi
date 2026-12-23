// Program ve kişi seviyesi belirleme sayfalarının adları, yolları ve URL yardımcıları (Efe, 22 Aralık 2026).
// Sayfalar Sonuçlar sayfasından açılır; seçili sprint ve sekme (?sprint=, ?sekme=) adreste taşınır ki
// "Sonuçlara dön" aynı görünüme dönsün.
import { parseSprintParam } from "@/features/team-results/load-team-results";
import {
  PEOPLE_TAB,
  parseTeamResultsTab,
  SPRINT_PARAM,
  TAB_PARAM,
  TEAM_PARAM,
  type TeamResultsTab,
} from "@/features/team-results/team-results-view";

import type { LevelScope } from "./iteration-levels-load";

export const ITERATION_PARAM = "iterasyon";
export const RESULTS_HREF = "/sonuclar/ekipler";

export const LEVEL_PAGES = {
  program: { title: "Program seviyesi belirleme", readOnlyTitle: "Program seviyesi", href: "/program-seviyesi" },
  person: { title: "Kişi seviyesi belirleme", readOnlyTitle: "Kişi seviyesi", href: "/program-seviyesi/kisi" },
} as const satisfies Record<LevelScope, { title: string; readOnlyTitle: string; href: string }>;

export const OTHER_SCOPE: Record<LevelScope, LevelScope> = { program: "person", person: "program" };

/** Sonuçlar sayfasında dönülecek görünüm. */
export type ResultsReturn = { sprintId: number | null; tab: TeamResultsTab; teamId?: number | null };
export const DEFAULT_RESULTS_RETURN: ResultsReturn = { sprintId: null, tab: "overview", teamId: null };

type SearchParams = Record<string, string | string[] | undefined>;

export function parseIterationParam(value: string | string[] | undefined): number | null {
  const raw = Array.isArray(value) ? value[0] : value;
  const id = raw === undefined ? Number.NaN : Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export function parseResultsReturn(params: SearchParams): ResultsReturn {
  return {
    sprintId: parseSprintParam(params[SPRINT_PARAM]),
    tab: parseTeamResultsTab(params[TAB_PARAM]),
    teamId: parseSprintParam(params[TEAM_PARAM]),
  };
}

function returnParams(ret: ResultsReturn): [string, string][] {
  const entries: [string, string][] = [];
  if (ret.sprintId !== null) entries.push([SPRINT_PARAM, String(ret.sprintId)]);
  if (ret.sprintId !== null && ret.teamId != null) entries.push([TEAM_PARAM, String(ret.teamId)]);
  if (ret.tab === "people") entries.push([TAB_PARAM, PEOPLE_TAB]);
  return entries;
}

function withQuery(base: string, entries: [string, string][]): string {
  const query = new URLSearchParams(entries).toString();
  return query ? `${base}?${query}` : base;
}

/** "Sonuçlara dön": adreste sprint varsa o sprint (ve sekme), yoksa Sonuçlar sayfası. */
export function resultsBackHref(ret: ResultsReturn): string {
  return withQuery(RESULTS_HREF, returnParams(ret));
}

/** Seviye sayfası bağlantısı; iterasyon ve dönülecek Sonuçlar görünümü korunur. */
export function levelPageHref(
  scope: LevelScope,
  iterationId: number | null,
  ret: ResultsReturn = DEFAULT_RESULTS_RETURN,
): string {
  const entries: [string, string][] = iterationId === null ? [] : [[ITERATION_PARAM, String(iterationId)]];
  return withQuery(LEVEL_PAGES[scope].href, [...entries, ...returnParams(ret)]);
}
