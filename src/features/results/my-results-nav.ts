// Tabs of "/sonuclarim" and their addresses. The URL is visible to users, so the names are Turkish.
// `gorunum=yorumlar` is also linked from the participant overview (PR #233).
import { MY_RESULTS_PERIOD_PARAM } from "./my-results-period-param";

export const MY_RESULTS_VIEW_PARAM = "gorunum";
export const MY_RESULTS_COMPETENCY_PARAM = "yetkinlik";

export const MY_RESULTS_VIEWS = ["ozet", "gelisim", "yorumlar", "karne"] as const;
export type MyResultsView = (typeof MY_RESULTS_VIEWS)[number];

export const MY_RESULTS_TABS: readonly { view: MyResultsView; label: string }[] = [
  { view: "ozet", label: "Özet" },
  { view: "gelisim", label: "Gelişimim" },
  { view: "yorumlar", label: "Yorumlar" },
];

/** An unknown value opens the summary, not an error. */
export function parseMyResultsView(value: unknown): MyResultsView {
  return MY_RESULTS_VIEWS.find((view) => view === value) ?? "ozet";
}

export function myResultsHref({
  view = "ozet",
  periodId,
  competencyId,
}: {
  view?: MyResultsView;
  periodId?: string | null;
  competencyId?: string | null;
}): string {
  const query = new URLSearchParams();
  if (periodId) query.set(MY_RESULTS_PERIOD_PARAM, periodId);
  if (view !== "ozet") query.set(MY_RESULTS_VIEW_PARAM, view);
  if (competencyId) query.set(MY_RESULTS_COMPETENCY_PARAM, competencyId);
  const text = query.toString();
  return text ? `/sonuclarim?${text}` : "/sonuclarim";
}
