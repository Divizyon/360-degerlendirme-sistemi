// buildSprintDetailModel (088): sonuçlar özetiyle aynı kurallar, okunamayan bölümlerin null olması. Sahte veri.
import { describe, expect, it } from "vitest";

import type { OverviewPeriod, ResultsOverviewData } from "@/features/team-results/overview-rows";

import { buildSprintDetailModel, periodRangeLabel, type SprintDetailInput } from "./model";

const period = (iterationId: number, month: string, year = 2026): OverviewPeriod => ({
  iterationId,
  name: `${month} ${year}`,
  label: month,
  shortLabel: month.slice(0, 3),
});

const overview: ResultsOverviewData = {
  iterationId: 12,
  iterationName: "Aralık 2026 dönemi",
  periods: [period(11, "Kasım"), period(12, "Aralık")],
  rows: [
    { sprintId: 41, sprintName: "Kod", iterationId: 11, average: 4.0, people: 3, distinctPeople: null, submitted: 9, expected: 9 },
    { sprintId: 41, sprintName: "Kod", iterationId: 12, average: 4.2, people: 3, distinctPeople: 3, submitted: 8, expected: 9 },
    { sprintId: 42, sprintName: "Tasarım", iterationId: 12, average: 4.4, people: 2, distinctPeople: 2, submitted: 6, expected: 6 },
  ],
  peopleCount: 5,
  competencyRows: [
    { competencyId: "c1", name: "İletişim", sprintId: 41, iterationId: 11, average: 4.1 },
    { competencyId: "c1", name: "İletişim", sprintId: 41, iterationId: 12, average: 4.333 },
    { competencyId: "c2", name: "Liderlik", sprintId: 41, iterationId: 11, average: 3.9 },
    { competencyId: "c2", name: "Liderlik", sprintId: 41, iterationId: 12, average: 3.8 },
    { competencyId: "c1", name: "İletişim", sprintId: 42, iterationId: 12, average: 4.6 },
  ],
};

const input = (overrides: Partial<SprintDetailInput> = {}): SprintDetailInput => ({
  key: "41",
  sample: false,
  backHref: "/sonuclar/ekipler?iterasyon=12",
  overview,
  sprintId: 41,
  relationScores: [{ competencyId: "c1", self: 4.0, team: 4.444, manager: null }],
  people: [
    { name: "Ada", previous: 4.0, current: 4.3 },
    { name: "Bora", previous: 4.1, current: 4.0 },
    { name: null, previous: null, current: 4.3 },
  ],
  commentCount: 10,
  ...overrides,
});

describe("buildSprintDetailModel", () => {
  it("puan, fark, sıra ve katılım sonuçlar özetiyle aynı", () => {
    const model = buildSprintDetailModel(input());
    expect(model).not.toBeNull();
    if (model === null) return;
    expect([model.sprintName, model.iterationName, model.peopleCount, model.score, model.delta]).toEqual(["Kod", "Aralık 2026", 3, 4.2, 0.2]);
    expect(model.previousCaption).toBe("Kasım'da 4,00");
    expect(model.trend.points).toEqual([
      { label: "Kasım", value: 4 },
      { label: "Aralık", value: 4.2 },
    ]);
    expect(model.trend.subtitle).toBe("Kasım – Aralık 2026 genel puan ortalaması");
    expect(model.stats.rank).toEqual({ position: 2, total: 2, caption: "Birinci: Tasarım 4,40" });
    expect(model.stats.participation).toEqual({ percent: 89, submitted: 8, expected: 9 });
    expect(model.stats.improvedPeople).toEqual({ improved: 1, total: 2, caption: "En büyük artış: Ada +0,30" });
    expect(model.stats.comments).toEqual({ count: 10, perPerson: 3 });
  });

  it("yetkinlikler: yalnız bu sprintin çizgisi, 2 basamak, rozetler ve ilişki puanları", () => {
    const model = buildSprintDetailModel(input());
    expect(model?.competencyChange?.rows).toEqual([
      { name: "İletişim", previous: 4.1, current: 4.33, delta: 0.23 },
      { name: "Liderlik", previous: 3.9, current: 3.8, delta: -0.1 },
    ]);
    expect(model?.competencyChange?.headline).toBe("2 yetkinliğin 1'i arttı. En büyük artış: İletişim (0,23 puan). Düşen: Liderlik (0,10 puan).");
    expect(model?.competencyScores?.rows).toEqual([
      { name: "İletişim", self: 4, team: 4.44, manager: null, average: 4.33, delta: 0.23, badge: "highest" },
      { name: "Liderlik", self: null, team: null, manager: null, average: 3.8, delta: -0.1, badge: "lowest" },
    ]);
  });

  it("okunamayan bölümler null; öneriler kişisiz", () => {
    const model = buildSprintDetailModel(input({ relationScores: null, people: null, commentCount: null }));
    expect(model?.stats.improvedPeople).toBeNull();
    expect(model?.stats.comments).toBeNull();
    expect(model?.competencyScores?.subtitle).toBe("Aralık 2026 · yetkinlik ortalamaları ve Kasım'a göre değişim");
    expect(model?.recommendations.map((item) => item.title)).toEqual(["Liderlik alanına odaklanın", "Başarıyı görünür kılın"]);
  });

  it("önceki dönem yoksa değişim kartı ve kişi kartı yok; yetkinlik yoksa iki tablo da yok", () => {
    const single: ResultsOverviewData = {
      ...overview,
      periods: [period(12, "Aralık")],
      rows: overview.rows.filter((row) => row.iterationId === 12),
      competencyRows: overview.competencyRows?.filter((row) => row.iterationId === 12),
    };
    const model = buildSprintDetailModel(input({ overview: single }));
    expect([model?.delta, model?.previousCaption, model?.competencyChange, model?.stats.improvedPeople]).toEqual([null, null, null, null]);
    expect(model?.competencyScores?.subtitle).toBe("Aralık 2026 · kim nasıl puanladı");
    expect(model?.insights.map((item) => item.kind)).toEqual(["strength", "attention"]);
    expect(model?.trend.subtitle).toBe("Aralık 2026 genel puan ortalaması");

    const bare = buildSprintDetailModel(input({ overview: { ...overview, competencyRows: undefined } }));
    expect([bare?.competencyChange, bare?.competencyScores]).toEqual([null, null]);
  });

  it("sprint gösterilen dönemde yoksa null", () => {
    expect(buildSprintDetailModel(input({ sprintId: 99 }))).toBeNull();
  });
});

describe("periodRangeLabel", () => {
  it("aynı yılda ay adı, farklı yılda tam ad", () => {
    expect(periodRangeLabel(period(1, "Eylül"), period(4, "Aralık"))).toBe("Eylül – Aralık 2026");
    expect(periodRangeLabel(period(1, "Ekim", 2025), period(4, "Ocak"))).toBe("Ekim 2025 – Ocak 2026");
    expect(periodRangeLabel({ name: "Güz 2026", label: "Güz 2026" }, period(4, "Aralık"))).toBe("Güz 2026 – Aralık 2026");
    expect(periodRangeLabel(period(4, "Aralık"), period(4, "Aralık"))).toBe("Aralık 2026");
  });
});
