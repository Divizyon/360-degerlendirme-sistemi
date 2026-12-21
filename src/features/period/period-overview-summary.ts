// Summary line above the "Dönem özeti" timeline (038 EK 3, item 2):
// "6 değerlendirme · 3 kapandı · 1 açık · 2 taslak". Counted from the rows that
// are shown; zero counts are left out; status names come from status-labels,
// in lower case. Pure.

import { getPeriodListStatusMeta, type PeriodListStatus } from "./period-status";

/** Order of the counts, as in the design: closed family, open, draft, unknown last. */
export const OVERVIEW_SUMMARY_ORDER: readonly PeriodListStatus[] = [
  "closed",
  "approved",
  "published",
  "active",
  "draft",
  "unknown",
];

export function overviewSummaryText(rows: readonly { status: PeriodListStatus }[]): string {
  const parts = [`${rows.length} değerlendirme`];
  for (const status of OVERVIEW_SUMMARY_ORDER) {
    const count = rows.filter((row) => row.status === status).length;
    if (count > 0) {
      parts.push(`${count} ${getPeriodListStatusMeta(status).label.toLocaleLowerCase("tr-TR")}`);
    }
  }
  return parts.join(" · ");
}
