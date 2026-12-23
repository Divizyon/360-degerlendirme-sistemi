// Sonuçlar özetinin ekip kartlı modeli: kenar durumları. Sahte veri; gerçek kişi ya da ekip yok.
import { describe, expect, it } from "vitest";

import type { OverviewPeriod, ResultsOverviewData } from "./overview-rows";
import type { TeamBaseline } from "./team-baseline";
import type { OverviewTeamRow } from "./team-overview-rows";
import { baselineCaption, buildTeamSummaryModel } from "./team-summary";

const period = (iterationId: number, label: string): OverviewPeriod => ({
  iterationId,
  name: `${label} 2026`,
  label,
  shortLabel: label.slice(0, 3),
});

let nextTeamId = 100;
/** Aralık (11) kartı; Kasım (10) tabanı `baseline`. */
const card = (
  name: string,
  average: number | null,
  baseline: TeamBaseline | null,
  overrides: Partial<OverviewTeamRow> = {},
): OverviewTeamRow => {
  const teamId = overrides.teamId ?? nextTeamId++;
  const sprintId = overrides.sprintId ?? 2;
  return {
    key: `${sprintId}-${teamId}`,
    sprintId,
    sprintName: "Sprint B",
    teamId,
    teamName: name,
    periodIds: [`p-${teamId}`],
    average,
    people: 2,
    distinctPeople: 2,
    submitted: 2,
    expected: 2,
    history: [{ iterationId: 10, baseline }],
    competencies: [],
    ...overrides,
  };
};

const team = (value: number): TeamBaseline => ({ value, source: "team" });

const model = (teamRows: OverviewTeamRow[], overrides: Partial<ResultsOverviewData> = {}) =>
  buildTeamSummaryModel({
    iterationId: 11,
    iterationName: "Aralık 2026 dönemi",
    periods: [period(10, "Kasım"), period(11, "Aralık")],
    rows: [],
    periodScores: [
      { iterationId: 10, average: 4, people: 4 },
      { iterationId: 11, average: 4.1, people: 4 },
    ],
    peopleCount: 4,
    teamRows,
    ...overrides,
  });

/** Modeldeki bütün metinler (başlık, alt yazı, kart yazıları, etiketler). */
const texts = (summary: ReturnType<typeof buildTeamSummaryModel>): string[] => [
  summary.headline,
  summary.subtitle,
  summary.previousCaption ?? "",
  ...summary.groups.flatMap((group) => [
    group.sprintName,
    ...group.columns.flatMap((column) => [column.name, column.baselineCaption ?? "", column.href]),
    ...group.cards.flatMap((item) => [item.name, item.baselineCaption ?? "", item.href]),
  ]),
];

describe("buildTeamSummaryModel: başlık cümlesi (yükseldi / geriledi sayımı)", () => {
  it("(i) karışık: bir ekip yükseldi, biri geriledi; yeni, eşit ve puansız ekip sayılmaz", () => {
    const summary = model([
      card("Çınar", 4.2, team(4)),
      card("Meşe", 3.8, team(4)),
      card("Ardıç", 4, team(4)),
      card("Zeytin", 4.5, null),
      card("Kavak", null, team(4)),
    ]);
    expect(summary.headline).toBe("Bir ekip yükseldi, Meşe geriledi");
  });

  it("(ii) hepsi yükseldi: 'Üç ekip yükseldi'", () => {
    expect(model([card("A", 4.2, team(4)), card("B", 4.1, team(4)), card("C", 4.3, team(4))]).headline).toBe(
      "Üç ekip yükseldi",
    );
  });

  it("(iii) hepsi geriledi: 'İki ekip geriledi'; tek gerileyen adıyla", () => {
    expect(model([card("A", 3.8, team(4)), card("B", 3.9, team(4))]).headline).toBe("İki ekip geriledi");
    expect(model([card("Meşe", 3.8, team(4))]).headline).toBe("Meşe geriledi");
  });

  it("(iv) hepsi eşit: 'Ekip puanları değişmedi'; eşit + yeni + puansız da aynı", () => {
    expect(model([card("A", 4, team(4)), card("B", 4.2, team(4.2))]).headline).toBe("Ekip puanları değişmedi");
    expect(model([card("A", 4, team(4)), card("B", 4.5, null), card("C", null, team(4))]).headline).toBe(
      "Ekip puanları değişmedi",
    );
  });

  it("hepsi yeni ya da puansız: karşılaştırmasız başlık", () => {
    const summary = model([card("A", 4.5, null), card("B", null, team(4))]);
    expect(summary.headline).toBe("Ekiplerin genel puanı");
    expect(summary.subtitle).toBe("Ekiplerin genel puanı. Ayrıntı için ekibe tıklayın.");
  });

  it("10'dan fazla yükselen ekipte sayı rakamla yazılır, cümle bozulmaz", () => {
    const rows = Array.from({ length: 12 }, (_, index) => card(`Ekip ${index}`, 4.5, team(4)));
    expect(model(rows).headline).toBe("12 ekip yükseldi");
  });
});

describe("buildTeamSummaryModel: eşit puan ve sıfır değişim", () => {
  it("puan tabana eşitse değişim 0 ve yön 'flat'", () => {
    const [column] = model([card("Çınar", 4.08, team(4.08))]).groups[0].columns;
    expect([column.delta, column.trend]).toEqual([0, "flat"]);
  });

  it("yuvarlanınca eşit olan puanlar (4,001 ve 3,999) değişim 0 sayılır, yükseldi sayılmaz", () => {
    const summary = model([card("Çınar", 4.001, team(3.999))]);
    const [column] = summary.groups[0].columns;
    expect([column.score, column.delta, column.trend]).toEqual([4, 0, "flat"]);
    expect(summary.headline).toBe("Ekip puanları değişmedi");
  });

  it("değişim yuvarlanmış puanlardan hesaplanır (4,166 → 4,17; taban 4,004 → 4,00; fark 0,17)", () => {
    const [column] = model([card("Çınar", 4.166, team(4.004))]).groups[0].columns;
    expect([column.score, column.delta]).toEqual([4.17, 0.17]);
  });

  it("taban 0 geçerlidir: 'Yeni ekip' yazılmaz, değişim hesaplanır", () => {
    const [column] = model([card("Çınar", 1, team(0))]).groups[0].columns;
    expect([column.delta, column.trend, column.baselineCaption]).toEqual([1, "up", "Kasım'da 0,00"]);
  });
});

describe("buildTeamSummaryModel: puanı null olan ekip", () => {
  it("puan, değişim ve grafiğin son noktası boş; NaN, undefined ya da sahte 0 yok", () => {
    const summary = model([card("Kavak", null, team(4)), card("Akasya", Number.NaN, team(4))]);
    for (const column of summary.groups[0].columns) {
      expect(column.score).toBeNull();
      expect(column.delta).toBeNull();
      expect(column.trend).toBe("none");
      expect(column.points.at(-1)).toEqual({ label: "Ara", value: null, source: null });
    }
    for (const text of texts(summary)) {
      expect(text).not.toMatch(/NaN|undefined|null/);
    }
  });

  it("puansız ekip sıralamada sona düşer, sayıma girmez", () => {
    const summary = model([card("Akasya", null, team(4)), card("Çınar", 4.2, team(4)), card("Meşe", 3.9, team(4))]);
    expect(summary.groups[0].columns.map((column) => column.name)).toEqual(["Çınar", "Meşe", "Akasya"]);
    expect(summary.headline).toBe("Bir ekip yükseldi, Meşe geriledi");
  });

  it("bütün ekiplerin puanı null: ortalama kartlardan da null, metinlerde NaN yok", () => {
    const summary = model([card("Kavak", null, null), card("Meşe", null, team(4))], { periodScores: undefined });
    expect(summary.average).toBeNull();
    expect(summary.averageDelta).toBeNull();
    for (const text of texts(summary)) expect(text).not.toMatch(/NaN|undefined/);
  });
});

describe("buildTeamSummaryModel: tek ekip ve gruplar", () => {
  it("tek ekip: tek grup, tek kart, tek sütun; başlık hatasız", () => {
    const summary = model([card("Çınar", 4.2, team(4), { teamId: 10 })]);
    expect(summary.groups).toHaveLength(1);
    expect(summary.groups[0].cards).toHaveLength(1);
    expect(summary.groups[0].columns).toHaveLength(1);
    expect([summary.sprintCount, summary.teamCount]).toEqual([1, 1]);
    expect(summary.headline).toBe("Bir ekip yükseldi");
  });

  it("aynı ekip iki sprintte: iki grupta iki kart, ekip sayısı 1", () => {
    const summary = model([
      card("Çınar", 4.2, team(4), { teamId: 10, sprintId: 2, sprintName: "Sprint B" }),
      card("Çınar", 4.3, team(4), { teamId: 10, sprintId: 3, sprintName: "Sprint C" }),
    ]);
    expect(summary.groups.map((group) => [group.sprintName, group.cards.map((item) => item.key)])).toEqual([
      ["Sprint B", ["2-10"]],
      ["Sprint C", ["3-10"]],
    ]);
    expect([summary.sprintCount, summary.teamCount]).toEqual([2, 1]);
  });

  it("sütunlar: eşit değişimde puana, eşit puanda ada göre; kartlar gelen sırada kalır", () => {
    const summary = model([
      card("Meşe", 4.2, team(4)),
      card("Ardıç", 4.2, team(4)),
      card("Çınar", 4.5, team(4.3)),
      card("Zeytin", 3.9, null),
    ]);
    expect(summary.groups[0].columns.map((column) => column.name)).toEqual(["Çınar", "Ardıç", "Meşe", "Zeytin"]);
    expect(summary.groups[0].cards.map((item) => item.name)).toEqual(["Meşe", "Ardıç", "Çınar", "Zeytin"]);
  });

  it("gruplar kart satırlarının sprint sırasını korur; bir sprintin kartları başka grupta görünmez", () => {
    const summary = model([
      card("A", 4, null, { sprintId: 5, sprintName: "Sprint E" }),
      card("B", 4, null, { sprintId: 5, sprintName: "Sprint E" }),
      card("C", 4, null, { sprintId: 6, sprintName: "Sprint F" }),
    ]);
    expect(summary.groups.map((group) => [group.sprintId, group.cards.map((item) => item.name)])).toEqual([
      [5, ["A", "B"]],
      [6, ["C"]],
    ]);
    for (const group of summary.groups) {
      for (const item of group.cards) expect(item.sprintId).toBe(group.sprintId);
    }
  });
});

describe("buildTeamSummaryModel: mini grafik ve dönemler", () => {
  it("6 dönemde yalnız son 4 nokta; önceki nokta sondan ikinci", () => {
    const labels = ["Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
    const periods = labels.map((label, index) => period(6 + index, label));
    const row = card("Çınar", 4.2, null, {
      history: [6, 7, 8, 9, 10].map((iterationId) => ({ iterationId, baseline: team(iterationId / 10 + 3) })),
    });
    const [column] = model([row], { periods, periodScores: undefined }).groups[0].columns;
    expect(column.points.map((point) => point.label)).toEqual(["Eyl", "Eki", "Kas", "Ara"]);
    expect(column.points.map((point) => point.value)).toEqual([3.8, 3.9, 4, 4.2]);
    expect(column.previousIndex).toBe(2);
    expect(column.delta).toBe(0.2);
  });

  it("geçmişte boş dönem (taban null) grafikte null nokta olur, önceki taban varsa önceki nokta yine sondan ikinci", () => {
    const row = card("Ardıç", 4, null, {
      history: [
        { iterationId: 9, baseline: null },
        { iterationId: 10, baseline: { value: 3.9, source: "members" } },
      ],
    });
    const [column] = model([row], { periods: [period(9, "Ekim"), period(10, "Kasım"), period(11, "Aralık")] })
      .groups[0].columns;
    expect(column.points).toEqual([
      { label: "Eki", value: null, source: null },
      { label: "Kas", value: 3.9, source: "members" },
      { label: "Ara", value: 4, source: "current" },
    ]);
    expect(column.previousIndex).toBe(1);
    expect(column.baselineCaption).toBe("Üyelerin Kasım puanı 3,90");
  });

  it("geçmişte gösterilen dönem yoksa (tarih dışı dönem) hata vermez: karşılaştırma ve önceki etiket yok", () => {
    const summary = model([card("Çınar", 4.2, team(4))], { iterationId: 99, iterationName: "Bilinmeyen dönem" });
    const [column] = summary.groups[0].columns;
    expect([column.delta, column.baselineCaption, column.previousIndex]).toEqual([null, null, null]);
    expect(summary.previousCaption).toBeNull();
    expect(summary.competencyChanges).toBeNull();
    expect(summary.headline).toBe("Ekiplerin genel puanı");
  });

  it("periodScores yoksa ortalama kartlardan kişi sayısına göre ağırlıklı; önceki ortalama yok", () => {
    const summary = model(
      [card("A", 4, team(4), { people: 3 }), card("B", 5, team(4), { people: 1 })],
      { periodScores: undefined },
    );
    expect(summary.average).toBe(4.25);
    expect(summary.previousAverage).toBeNull();
    expect(summary.averageDelta).toBeNull();
    expect(summary.previousCaption).toBeNull();
  });

  it("katılım: beklenen form 0 ise yüzde null (0 ya da NaN değil)", () => {
    const summary = model([card("A", 4, team(4), { submitted: 0, expected: 0 })]);
    expect(summary.participation).toEqual({ percent: null, submitted: 0, expected: 0 });
    expect(summary.groups[0].cards[0].participation.percent).toBeNull();
  });
});

describe("baselineCaption: metinler", () => {
  it("(a) bulunma eki ayın sesine uyar", () => {
    expect(baselineCaption(team(4.08), "Ekim")).toBe("Ekim'de 4,08");
    expect(baselineCaption(team(4.08), "Eylül")).toBe("Eylül'de 4,08");
    expect(baselineCaption(team(4.08), "Şubat")).toBe("Şubat'ta 4,08");
    expect(baselineCaption(team(4.08), "Nisan")).toBe("Nisan'da 4,08");
    expect(baselineCaption(team(4.08), "Güz 2026")).toBe("Güz 2026'da 4,08");
  });

  it("(b) ay dışındaki dönem adıyla da cümle kurulur", () => {
    expect(baselineCaption({ value: 3.5, source: "members" }, "Güz 2026")).toBe("Üyelerin Güz 2026 puanı 3,50");
  });

  it("puan iki basamağa yuvarlanır ve virgülle yazılır; 0 ve 5 sınırları", () => {
    expect(baselineCaption(team(3.999), "Kasım")).toBe("Kasım'da 4,00");
    expect(baselineCaption(team(0), "Kasım")).toBe("Kasım'da 0,00");
    expect(baselineCaption({ value: 5, source: "members" }, "Kasım")).toBe("Üyelerin Kasım puanı 5,00");
  });

  it("(c) taban yoksa dönem adından bağımsız 'Yeni ekip'", () => {
    expect(baselineCaption(null, "")).toBe("Yeni ekip");
    expect(baselineCaption(null, "Güz 2026")).toBe("Yeni ekip");
  });
});
