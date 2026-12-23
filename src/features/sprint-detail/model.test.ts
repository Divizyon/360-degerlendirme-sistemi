// buildTeamDetailModel (088; sprint + ekip): sonuçlar özetiyle aynı kurallar (taban a/b/c), ekipler arası sıra,
// okunamayan bölümlerin null olması ve kişi adı yokken (direktör, ADR-0005) adsız metinler. Sahte veri; gerçek kişi yok.
import { describe, expect, it } from "vitest";

import type { OverviewPeriod, ResultsOverviewData } from "@/features/team-results/overview-rows";
import type { OverviewTeamRow } from "@/features/team-results/team-overview-rows";

import { buildTeamDetailModel, competencyFootnote, periodRangeLabel, type TeamDetailInput } from "./model";

const period = (iterationId: number, month: string, year = 2026): OverviewPeriod => ({
  iterationId,
  name: `${month} ${year}`,
  label: month,
  shortLabel: month.slice(0, 3),
});

const teamRow = (overrides: Partial<OverviewTeamRow>): OverviewTeamRow => ({
  key: `${overrides.sprintId ?? 41}-${overrides.teamId ?? 7}`,
  sprintId: 41,
  sprintName: "Kod",
  teamId: 7,
  teamName: "Çınar",
  periodIds: ["p-7"],
  average: 4.2,
  people: 3,
  distinctPeople: 3,
  submitted: 8,
  expected: 9,
  history: [{ iterationId: 11, baseline: { value: 4.0, source: "team" } }],
  competencies: [],
  ...overrides,
});

const CINAR = teamRow({
  competencies: [
    { competencyId: "c1", name: "İletişim", average: 4.333, baseline: { value: 4.1, source: "team" } },
    { competencyId: "c2", name: "Liderlik", average: 3.8, baseline: { value: 3.9, source: "team" } },
  ],
});

const overview: ResultsOverviewData = {
  iterationId: 12,
  iterationName: "Aralık 2026 dönemi",
  periods: [period(11, "Kasım"), period(12, "Aralık")],
  rows: [],
  peopleCount: 8,
  teamRows: [
    CINAR,
    teamRow({ teamId: 8, teamName: "Ardıç", average: 4.4, people: 2, distinctPeople: 2, submitted: 6, expected: 6 }),
    // Başka sprint: sıraya girmez.
    teamRow({ sprintId: 42, sprintName: "Tasarım", teamId: 9, teamName: "Kayın", average: 4.9 }),
  ],
};

const input = (overrides: Partial<TeamDetailInput> = {}): TeamDetailInput => ({
  backHref: "/sonuclar/ekipler?iterasyon=12",
  overview,
  sprintId: 41,
  teamId: 7,
  relationScores: [{ competencyId: "c1", self: 4.0, team: 4.444, manager: null }],
  people: [
    { name: "Ada", previous: 4.0, current: 4.3 },
    { name: "Bora", previous: 4.1, current: 4.0 },
    { name: null, previous: null, current: 4.3 },
  ],
  commentCount: 10,
  ...overrides,
});

describe("buildTeamDetailModel", () => {
  it("ekip adı, sprint, puan, taban ve katılım sonuçlar özetiyle aynı", () => {
    const model = buildTeamDetailModel(input());
    expect(model).not.toBeNull();
    if (model === null) return;
    expect([model.teamName, model.sprintName, model.iterationName, model.peopleCount, model.score, model.delta]).toEqual([
      "Çınar",
      "Kod",
      "Aralık 2026",
      3,
      4.2,
      0.2,
    ]);
    expect(model.previousCaption).toBe("Kasım'da 4,00");
    expect(model.trend.title).toBe("Çınar puanının seyri");
    expect(model.trend.points).toEqual([
      { label: "Kasım", value: 4 },
      { label: "Aralık", value: 4.2 },
    ]);
    expect(model.trend.subtitle).toBe("Kasım – Aralık 2026 genel puan ortalaması");
    expect(model.stats.participation).toEqual({ percent: 89, submitted: 8, expected: 9 });
    expect(model.stats.improvedPeople).toEqual({ improved: 1, total: 2, caption: "En büyük artış: Ada +0,30" });
    expect(model.stats.comments).toEqual({ count: 10, perPerson: 3 });
  });

  it("ekipler arası sıra: yalnız aynı sprintin ekipleri", () => {
    const model = buildTeamDetailModel(input());
    expect(model?.stats.rank).toEqual({ position: 2, total: 2, caption: "Birinci: Ardıç 4,40" });
    expect(model?.insights[0]).toEqual({
      kind: "trend-up",
      title: "Bu dönem yükseldi",
      body: "Kasım'a göre +0,20 puan. Bu sprintte 2 ekip içinde en düşük puan Çınar'da.",
    });
  });

  it("eşit puanda sıra kararlı: ekip adına göre", () => {
    const tied: ResultsOverviewData = {
      ...overview,
      teamRows: [
        teamRow({ teamId: 7, teamName: "Çınar", average: 4.2 }),
        teamRow({ teamId: 8, teamName: "Ardıç", average: 4.2 }),
      ],
    };
    expect(buildTeamDetailModel(input({ overview: tied }))?.stats.rank).toEqual({
      position: 2,
      total: 2,
      caption: "Birinci: Ardıç 4,20",
    });
    expect(buildTeamDetailModel(input({ overview: tied, teamId: 8 }))?.stats.rank?.position).toBe(1);
  });

  it("taban kaynağı yazılı: üyelerin puanı, yeni ekip", () => {
    const members: ResultsOverviewData = {
      ...overview,
      teamRows: [teamRow({ history: [{ iterationId: 11, baseline: { value: 4.05, source: "members" } }] })],
    };
    const model = buildTeamDetailModel(input({ overview: members }));
    expect(model?.previousCaption).toBe("Üyelerin Kasım puanı 4,05");
    expect(model?.delta).toBe(0.15);
    expect(model?.trend.subtitle).toBe("Kasım – Aralık 2026 genel puan ortalaması. Kasım için üyelerin puanı gösteriliyor.");

    const fresh: ResultsOverviewData = {
      ...overview,
      teamRows: [teamRow({ history: [{ iterationId: 11, baseline: null }] })],
    };
    const freshModel = buildTeamDetailModel(input({ overview: fresh }));
    expect([freshModel?.previousCaption, freshModel?.delta]).toEqual(["Yeni ekip", null]);
  });

  it("yetkinlikler: ekibin puanı ve tabanı, 2 basamak, rozetler ve ilişki puanları", () => {
    const model = buildTeamDetailModel(input());
    expect(model?.competencyChange?.rows).toEqual([
      { name: "İletişim", previous: 4.1, current: 4.33, delta: 0.23 },
      { name: "Liderlik", previous: 3.9, current: 3.8, delta: -0.1 },
    ]);
    expect(model?.competencyChange?.headline).toBe(
      "2 yetkinliğin 1'i arttı. En büyük artış: İletişim (0,23 puan). Düşen: Liderlik (0,10 puan).",
    );
    expect(model?.competencyChange?.footnote).toBe(
      "Ortadaki çizgi ekibin Kasım puanıdır. Çubuk ne kadar uzunsa Aralık'taki değişim o kadar büyüktür.",
    );
    expect(model?.competencyScores?.rows).toEqual([
      { name: "İletişim", self: 4, team: 4.44, manager: null, average: 4.33, delta: 0.23, badge: "highest" },
      { name: "Liderlik", self: null, team: null, manager: null, average: 3.8, delta: -0.1, badge: "lowest" },
    ]);
  });

  it("kişi adı yoksa (direktör): kartta ve önerilerde isim geçmez, yalnız sayı kalır", () => {
    const model = buildTeamDetailModel(
      input({
        people: [
          { name: null, previous: 4.0, current: 4.3 },
          { name: null, previous: 4.1, current: 4.0 },
          { name: null, previous: 3.5, current: 3.6 },
        ],
      }),
    );
    expect(model?.stats.improvedPeople).toEqual({ improved: 2, total: 3, caption: "Kasım'a göre" });
    expect(model?.recommendations.map((item) => item.title)).toEqual(["Liderlik alanına odaklanın", "Başarıyı görünür kılın"]);
    const text = JSON.stringify(model);
    for (const name of ["Ada", "Bora"]) expect(text).not.toContain(name);
    expect(text).not.toContain("birebir");
    expect(text).not.toContain("takdir");
  });

  it("okunamayan bölümler null; öneriler kişisiz", () => {
    const model = buildTeamDetailModel(input({ relationScores: null, people: null, commentCount: null }));
    expect(model?.stats.improvedPeople).toBeNull();
    expect(model?.stats.comments).toBeNull();
    expect(model?.competencyScores?.subtitle).toBe("Aralık 2026 · yetkinlik ortalamaları ve Kasım'a göre değişim");
    expect(model?.recommendations.map((item) => item.title)).toEqual(["Liderlik alanına odaklanın", "Başarıyı görünür kılın"]);
  });

  it("önceki dönem yoksa değişim ve kişi kartı yok; yetkinlik yoksa iki tablo da yok", () => {
    const single: ResultsOverviewData = {
      ...overview,
      periods: [period(12, "Aralık")],
      teamRows: [{ ...CINAR, history: [], competencies: CINAR.competencies.map((item) => ({ ...item, baseline: null })) }],
    };
    const model = buildTeamDetailModel(input({ overview: single }));
    expect([model?.delta, model?.previousCaption, model?.competencyChange, model?.stats.improvedPeople]).toEqual([
      null,
      null,
      null,
      null,
    ]);
    expect(model?.stats.rank).toEqual({ position: 1, total: 1, caption: "Bu sprintin tek ekibi" });
    expect(model?.competencyScores?.subtitle).toBe("Aralık 2026 · kim nasıl puanladı");
    expect(model?.insights.map((item) => item.kind)).toEqual(["strength", "attention"]);
    expect(model?.trend.subtitle).toBe("Aralık 2026 genel puan ortalaması");

    const bare = buildTeamDetailModel(input({ overview: { ...overview, teamRows: [{ ...CINAR, competencies: [] }] } }));
    expect([bare?.competencyChange, bare?.competencyScores]).toEqual([null, null]);
  });

  it("ekip bu sprintte yoksa null", () => {
    expect(buildTeamDetailModel(input({ teamId: 99 }))).toBeNull();
    expect(buildTeamDetailModel(input({ sprintId: 42 }))).toBeNull();
    expect(buildTeamDetailModel(input({ overview: { ...overview, teamRows: undefined } }))).toBeNull();
  });
});

describe("competencyFootnote", () => {
  it("tabanın kaynağına göre", () => {
    expect(competencyFootnote(new Set(["members"]), "Kasım", "Aralık")).toBe(
      "Ortadaki çizgi üyelerin Kasım puanıdır. Çubuk ne kadar uzunsa Aralık'taki değişim o kadar büyüktür.",
    );
    expect(competencyFootnote(new Set(["team", "members"]), "Kasım", "Aralık")).toMatch(
      /^Ortadaki çizgi Kasım puanıdır \(ekibin ya da üyelerin\)\./,
    );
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
