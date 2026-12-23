// Sonuçlar özetinin örnek verisi (086): yayımlanmış sonuç yokken ekran boş kalmasın diye özet bu modelle, "Örnek veri"
// rozetiyle gösterilir. Gerçek kişi ya da puan yok; kimlikler negatiftir. Bağlantılar örnek sprint detayı sayfasına
// gider (088: /sonuclar/ekipler/sprint/ornek-<slug>); sprint detayının örnek verisi (sprint-detail/sample.ts) de bu
// dosyadaki kaynaktan türetilir, iki ekranın sayıları aynı kalır.
// Model gerçek veriyle aynı saf fonksiyondan (buildResultsSummaryModel) geçer.
import type { OverviewCompetencyRow, OverviewRow, ResultsOverviewData } from "./overview-rows";
import { buildResultsSummaryModel, sampleSprintDetailHref, type ResultsSummaryModel } from "./results-overview";

export const SAMPLE_PERIODS = [
  { iterationId: -1, name: "Eylül 2026", label: "Eylül", shortLabel: "Eyl" },
  { iterationId: -2, name: "Ekim 2026", label: "Ekim", shortLabel: "Eki" },
  { iterationId: -3, name: "Kasım 2026", label: "Kasım", shortLabel: "Kas" },
  { iterationId: -4, name: "Aralık 2026", label: "Aralık", shortLabel: "Ara" },
] as const;
const PERIODS = SAMPLE_PERIODS;
const CURRENT = PERIODS[PERIODS.length - 1];

/**
 * Sprint çizgileri, sprint başlangıcı sırasında (kartlar ve yetkinlik tablosu bu sırayla dizilir): son 4 dönemin
 * puanı (eskiden yeniye), kişi sayısı ve gösterilen dönemin formları (toplam 98 / 112).
 */
export const SAMPLE_LINES = [
  { sprintId: -12, name: "360 Değerlendirme", people: 6, scores: [4.1, 4.15, 4.2, 4.31], submitted: 24, expected: 26 },
  { sprintId: -11, name: "Marketplace", people: 8, scores: [3.95, 3.99, 4.05, 4.19], submitted: 46, expected: 52 },
  { sprintId: -13, name: "Program İzleme", people: 5, scores: [3.97, 4.0, 4.03, 4.08], submitted: 17, expected: 20 },
  { sprintId: -14, name: "Günlük", people: 4, scores: [4.07, 4.06, 4.04, 3.94], submitted: 11, expected: 14 },
] as const;
const LINES = SAMPLE_LINES;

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

const PREVIOUS = PERIODS[PERIODS.length - 2];

/**
 * Yetkinlik puanları: sprint başına (LINES sırasıyla: 360 Değerlendirme, Marketplace, Program İzleme, Günlük) Kasım
 * puanı ve Aralık'taki değişim. Aralık puanı = Kasım puanı + değişim. Değişimler sonuçlar sayfasındaki yetkinlik
 * değişimi tablosudur; puanlar sprint detayındaki yetkinlik kartlarıdır.
 */
export const SAMPLE_COMPETENCIES = [
  { id: "sample-problem-solving", name: "Problem çözme", previous: [3.97, 4.1, 4.05, 4.15], changes: [0.22, 0.25, 0.1, 0.05] },
  { id: "sample-communication", name: "İletişim", previous: [4.16, 4.05, 4.0, 4.1], changes: [0.2, 0.22, 0.05, -0.1] },
  { id: "sample-teamwork", name: "Takım çalışması", previous: [4.37, 4.2, 4.15, 4.25], changes: [0.15, 0.18, 0.08, -0.05] },
  { id: "sample-ownership", name: "Sorumluluk alma", previous: [4.25, 4.0, 3.95, 4.05], changes: [0.1, 0.09, 0.12, -0.15] },
  { id: "sample-technical", name: "Teknik yetkinlik", previous: [4.39, 3.9, 3.85, 3.95], changes: [0.05, 0.08, -0.02, -0.04] },
  { id: "sample-feedback", name: "Geri bildirime açıklık", previous: [3.99, 3.95, 3.9, 4.0], changes: [-0.05, 0.02, -0.04, -0.31] },
] as const;

const round2 = (value: number) => Math.round(value * 100) / 100;

const competencyRows: OverviewCompetencyRow[] = SAMPLE_COMPETENCIES.flatMap((competency) =>
  LINES.flatMap((line, index) => {
    const previous = competency.previous[index];
    const base = { competencyId: competency.id, name: competency.name, sprintId: line.sprintId };
    return [
      { ...base, iterationId: PREVIOUS.iterationId, average: previous },
      { ...base, iterationId: CURRENT.iterationId, average: round2(previous + competency.changes[index]) },
    ];
  }),
);

/** Örnek özetin girdisi: sonuçlar özeti ve sprint detayı (sprint-detail/sample.ts) aynı veriden kurulur. */
export const SAMPLE_OVERVIEW_DATA: ResultsOverviewData = {
  iterationId: CURRENT.iterationId,
  iterationName: CURRENT.name,
  periods: [...PERIODS],
  rows,
  peopleCount: LINES.reduce((sum, line) => sum + line.people, 0),
  competencyRows,
};

/**
 * Örnek özet: sütun ve kart bağlantıları örnek sprint detayına gider ("/sonuclar/ekipler/sprint/ornek-marketplace"),
 * kullanıcının rolünden ve kapsamındaki gerçek sprintlerden bağımsız.
 */
export const SAMPLE_RESULTS_SUMMARY: ResultsSummaryModel = buildResultsSummaryModel(SAMPLE_OVERVIEW_DATA, {
  sprintHref: (sprint) => sampleSprintDetailHref(sprint.name),
});

/** Kapsamdaki gerçek sprint (getResultScope().sprints). 088'den beri örnek bağlantılar bunu kullanmaz. */
export type SampleLinkSprint = { id: number; name: string; iterationId: number | null };

/**
 * Örnek özet (SAMPLE_RESULTS_SUMMARY). Parametreler sayfanın eski çağrısı bozulmasın diye kabul edilir ve yok sayılır:
 * örnek modda bütün bağlantılar örnek sprint detayına gider (088).
 */
export const sampleResultsSummary: (
  sprints?: readonly SampleLinkSprint[],
  options?: { canOpenSprintPage?: boolean },
) => ResultsSummaryModel = () => SAMPLE_RESULTS_SUMMARY;
