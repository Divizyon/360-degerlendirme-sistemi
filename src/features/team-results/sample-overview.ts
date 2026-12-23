// Sonuçlar özetinin örnek verisi (086): yayımlanmış sonuç yokken ekran boş kalmasın diye özet bu modelle, "Örnek veri"
// rozetiyle gösterilir. Gerçek kişi, sprint ya da dönem yok; kimlikler negatiftir ve sütunlar bağlantı değildir.
// Model gerçek veriyle aynı saf fonksiyondan (buildResultsSummaryModel) geçer.
import type { OverviewRow, ResultsOverviewData } from "./overview-rows";
import { buildResultsSummaryModel, type ResultsSummaryModel } from "./results-overview";

const PERIODS = [
  { iterationId: -1, name: "Eylül 2026", label: "Eylül", shortLabel: "Eyl" },
  { iterationId: -2, name: "Ekim 2026", label: "Ekim", shortLabel: "Eki" },
  { iterationId: -3, name: "Kasım 2026", label: "Kasım", shortLabel: "Kas" },
  { iterationId: -4, name: "Aralık 2026", label: "Aralık", shortLabel: "Ara" },
];
const CURRENT = PERIODS[PERIODS.length - 1];

/**
 * Sprint çizgileri, sprint başlangıcı sırasında (kartlar bu sırayla dizilir): son 4 dönemin puanı (eskiden yeniye),
 * kişi sayısı ve gösterilen dönemin formları (toplam 98 / 112).
 */
const LINES = [
  { sprintId: -12, name: "360 Programı", people: 6, scores: [4.1, 4.15, 4.2, 4.31], submitted: 24, expected: 26 },
  { sprintId: -13, name: "İzleme", people: 5, scores: [3.97, 4.0, 4.03, 4.08], submitted: 17, expected: 20 },
  { sprintId: -11, name: "Marketplace", people: 8, scores: [3.95, 3.99, 4.05, 4.19], submitted: 46, expected: 52 },
  { sprintId: -14, name: "Günlük", people: 4, scores: [4.07, 4.06, 4.04, 3.94], submitted: 11, expected: 14 },
];

const rows: OverviewRow[] = LINES.flatMap((line) =>
  PERIODS.map((period, index): OverviewRow => {
    const isCurrent = period.iterationId === CURRENT.iterationId;
    return {
      sprintId: line.sprintId,
      sprintName: line.name,
      iterationId: period.iterationId,
      average: line.scores[index],
      people: line.people,
      distinctPeople: isCurrent ? line.people : null,
      submitted: isCurrent ? line.submitted : line.expected,
      expected: line.expected,
    };
  }),
);

const SAMPLE_OVERVIEW_DATA: ResultsOverviewData = {
  iterationId: CURRENT.iterationId,
  iterationName: CURRENT.name,
  periods: PERIODS,
  iterations: PERIODS.toReversed().map(({ iterationId, name }) => ({ iterationId, name })),
  rows,
  selectedSprintId: null,
  peopleCount: LINES.reduce((sum, line) => sum + line.people, 0),
};

const model = buildResultsSummaryModel(SAMPLE_OVERVIEW_DATA);

/** Örnek özet: sütunlar ve kartlar gerçek bir sprinte gitmesin diye bağlantısızdır (href null). */
export const SAMPLE_RESULTS_SUMMARY: ResultsSummaryModel = {
  ...model,
  columns: model.columns.map((column) => ({ ...column, href: null })),
  cards: model.cards.map((card) => ({ ...card, href: null })),
};
