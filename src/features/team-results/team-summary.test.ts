// Sonuçlar özetinin ekip kartlı modeli (23 Aralık). Sahte veri; gerçek kişi ya da ekip yok.
import { describe, expect, it } from "vitest";

import type { OverviewPeriod, ResultsOverviewData } from "./overview-rows";
import type { OverviewTeamRow } from "./team-overview-rows";
import { baselineCaption, buildTeamSummaryModel } from "./team-summary";

const period = (iterationId: number, label: string): OverviewPeriod => ({
  iterationId,
  name: `${label} 2026`,
  label,
  shortLabel: label.slice(0, 3),
});

const row = (overrides: Partial<OverviewTeamRow>): OverviewTeamRow => ({
  key: "2-10",
  sprintId: 2,
  sprintName: "Sprint B",
  teamId: 10,
  teamName: "Çınar",
  periodIds: ["a-10"],
  average: 4.1667,
  people: 3,
  distinctPeople: 3,
  submitted: 7,
  expected: 8,
  history: [
    { iterationId: 9, baseline: { value: 3.9, source: "team" } },
    { iterationId: 10, baseline: { value: 4, source: "team" } },
  ],
  competencies: [],
  ...overrides,
});

const data: ResultsOverviewData = {
  iterationId: 11,
  iterationName: "Aralık 2026 dönemi",
  periods: [period(9, "Ekim"), period(10, "Kasım"), period(11, "Aralık")],
  rows: [],
  periodScores: [
    { iterationId: 9, average: 3.9, people: 4 },
    { iterationId: 10, average: 4.1, people: 4 },
    { iterationId: 11, average: 4.12, people: 6 },
  ],
  peopleCount: 6,
  teamRows: [
    row({
      key: "2-30",
      teamId: 30,
      teamName: "Ardıç",
      average: 4.2,
      people: 2,
      distinctPeople: 2,
      submitted: 3,
      expected: 4,
      history: [
        { iterationId: 9, baseline: null },
        { iterationId: 10, baseline: { value: 4.25, source: "members" } },
      ],
      competencies: [
        { competencyId: "c1", name: "İletişim", average: 4.4, baseline: { value: 4.1, source: "members" } },
        { competencyId: "c2", name: "Analiz", average: 4.0, baseline: null },
      ],
    }),
    row({
      competencies: [{ competencyId: "c1", name: "İletişim", average: 4.5, baseline: { value: 4, source: "team" } }],
    }),
    row({
      key: "2-40",
      teamId: 40,
      teamName: "Zeytin",
      average: 3.9,
      people: 1,
      distinctPeople: 1,
      submitted: 2,
      expected: 2,
      history: [
        { iterationId: 9, baseline: null },
        { iterationId: 10, baseline: null },
      ],
    }),
    row({ key: "3-10", sprintId: 3, sprintName: "Sprint C", average: 4.3, history: [{ iterationId: 10, baseline: { value: 4, source: "team" } }] }),
  ],
};

describe("baselineCaption", () => {
  it("a) 'Kasım'da 4,08'; b) 'Üyelerin Kasım puanı 4,05'; c) 'Yeni ekip'", () => {
    expect(baselineCaption({ value: 4.08, source: "team" }, "Kasım")).toBe("Kasım'da 4,08");
    expect(baselineCaption({ value: 4.0499, source: "members" }, "Kasım")).toBe("Üyelerin Kasım puanı 4,05");
    expect(baselineCaption(null, "Kasım")).toBe("Yeni ekip");
    expect(baselineCaption({ value: 4, source: "team" }, "Aralık")).toBe("Aralık'ta 4,00");
  });
});

describe("buildTeamSummaryModel", () => {
  const model = buildTeamSummaryModel(data);

  it("one group per sprint, cards in team order, columns by change; counts and the overall average", () => {
    expect(model.groups.map((group) => [group.sprintName, group.cards.map((card) => card.name)])).toEqual([
      ["Sprint B", ["Ardıç", "Çınar", "Zeytin"]],
      ["Sprint C", ["Çınar"]],
    ]);
    expect(model.groups[0].columns.map((column) => column.name)).toEqual(["Çınar", "Ardıç", "Zeytin"]);
    expect([model.sprintCount, model.teamCount, model.peopleCount]).toEqual([2, 3, 6]);
    expect(model.average).toBe(4.12);
    expect(model.previousAverage).toBe(4.1);
    expect(model.averageDelta).toBe(0.02);
    expect(model.previousCaption).toBe("Kasım'da 4,10");
    expect(model.participation).toEqual({ percent: 86, submitted: 19, expected: 22 });
  });

  it("change and caption follow the baseline: team (a), members (b), new team (c)", () => {
    const cards = model.groups[0].cards;
    expect(cards.map((card) => [card.name, card.score, card.delta, card.trend, card.baselineCaption])).toEqual([
      ["Ardıç", 4.2, -0.05, "down", "Üyelerin Kasım puanı 4,25"],
      ["Çınar", 4.17, 0.17, "up", "Kasım'da 4,00"],
      ["Zeytin", 3.9, null, "none", "Yeni ekip"],
    ]);
    expect(cards.map((card) => card.participation.percent)).toEqual([75, 88, 100]);
  });

  it("sparkline: last ≤4 periods with the baselines; the previous point only when there is a baseline", () => {
    const [ardic, cinar, zeytin] = model.groups[0].cards;
    expect(cinar.points).toEqual([
      { label: "Eki", value: 3.9, source: "team" },
      { label: "Kas", value: 4, source: "team" },
      { label: "Ara", value: 4.17, source: "current" },
    ]);
    expect(cinar.previousIndex).toBe(1);
    expect(ardic.points.map((point) => [point.value, point.source])).toEqual([
      [null, null],
      [4.25, "members"],
      [4.2, "current"],
    ]);
    expect(zeytin.previousIndex).toBeNull();
  });

  it("links: every card and column goes to the team detail of its sprint", () => {
    expect(model.groups.flatMap((group) => group.cards.map((card) => card.href))).toEqual([
      "/sonuclar/ekipler/sprint/2/ekip/30?iterasyon=11",
      "/sonuclar/ekipler/sprint/2/ekip/10?iterasyon=11",
      "/sonuclar/ekipler/sprint/2/ekip/40?iterasyon=11",
      "/sonuclar/ekipler/sprint/3/ekip/10?iterasyon=11",
    ]);
    for (const group of model.groups) {
      for (const column of group.columns) {
        expect(column.href).toBe(group.cards.find((card) => card.key === column.key)?.href);
      }
    }
  });

  it("headline and subtitle speak of teams", () => {
    expect(model.headline).toBe("İki ekip yükseldi, Ardıç geriledi");
    expect(model.subtitle).toBe("Ekiplerin genel puanı, Kasım'a göre Aralık'taki değişim. Ayrıntı için ekibe tıklayın.");
  });

  it("competency table: one column per card, change against the baseline; no baseline is '—'", () => {
    const table = model.competencyChanges;
    expect(table?.sprints.map((column) => [column.key, column.name, column.previousCaption])).toEqual([
      ["2-30", "Ardıç", "Üyelerin Kasım puanı 4,25"],
      ["2-10", "Çınar", "Kasım'da 4,00"],
      ["2-40", "Zeytin", "Yeni ekip"],
      ["3-10", "Çınar", "Kasım'da 4,00"],
    ]);
    expect(table?.rows).toEqual([
      { competencyId: "c2", name: "Analiz", changes: [null, null, null, null] },
      { competencyId: "c1", name: "İletişim", changes: [0.3, 0.5, null, null] },
    ]);
    expect(table?.sprints.map((column) => column.falling)).toEqual([true, false, false, false]);
  });

  it("first period: no change, no caption, no table; headline without comparison", () => {
    const first = buildTeamSummaryModel({
      ...data,
      periods: [period(11, "Aralık")],
      periodScores: [{ iterationId: 11, average: 4.12, people: 6 }],
      teamRows: [row({ history: [] })],
    });
    const [card] = first.groups[0].cards;
    expect([card.delta, card.baselineCaption, card.previousIndex]).toEqual([null, null, null]);
    expect(first.averageDelta).toBeNull();
    expect(first.previousCaption).toBeNull();
    expect(first.competencyChanges).toBeNull();
    expect(first.headline).toBe("Ekiplerin genel puanı");
    expect(first.subtitle).toBe("Ekiplerin genel puanı. Ayrıntı için ekibe tıklayın.");
  });

  it("only new teams: no comparison in the subtitle", () => {
    const fresh = buildTeamSummaryModel({
      ...data,
      teamRows: [row({ history: [{ iterationId: 10, baseline: null }] })],
    });
    expect(fresh.groups[0].cards[0].baselineCaption).toBe("Yeni ekip");
    expect(fresh.headline).toBe("Ekiplerin genel puanı");
    expect(fresh.subtitle).toBe("Ekiplerin genel puanı. Ayrıntı için ekibe tıklayın.");
  });

  it("no team rows: no groups", () => {
    const empty = buildTeamSummaryModel({ ...data, teamRows: undefined });
    expect(empty.groups).toEqual([]);
    expect(empty.teamCount).toBe(0);
  });
});
