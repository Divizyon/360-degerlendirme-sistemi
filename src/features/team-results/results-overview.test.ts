import { describe, expect, it } from "vitest";

import { buildOverviewData, type OverviewPeriod, type OverviewRow, type ResultsOverviewData } from "./overview-rows";
import {
  buildResultsSummaryModel,
  formatScore,
  formatSignedDelta,
  headline,
  overallAverage,
  participation,
  sampleSprintDetailHref,
  scoreDelta,
  sprintDetailHref,
  sprintPreviousCaption,
  sprintSlug,
  subtitle,
  toAblative,
  toDative,
  toLocative,
  toLocativeKi,
} from "./results-overview";

// Sahte veri; gerçek kişi yok.
function row(overrides: Partial<OverviewRow>): OverviewRow {
  return {
    sprintId: 1,
    sprintName: "Alfa",
    iterationId: 10,
    average: 4,
    people: 5,
    distinctPeople: null,
    submitted: 10,
    expected: 10,
    ...overrides,
  };
}

describe("overallAverage", () => {
  it("kişi sayısına göre ağırlıklı ortalama alır ve 2 basamağa yuvarlar", () => {
    const result = overallAverage([row({ average: 4, people: 3 }), row({ average: 3, people: 1 })]);
    expect(result).toBe(3.75);
  });

  it("boş ortalamaları atlar", () => {
    expect(overallAverage([row({ average: null, people: 10 }), row({ average: 4.2, people: 2 })])).toBe(4.2);
  });

  it("ağırlıkların hepsi 0 ise düz ortalama alır", () => {
    expect(overallAverage([row({ average: 4, people: 0 }), row({ average: 3, people: 0 })])).toBe(3.5);
  });

  it("ağırlığı 0 olan satır ağırlıklı ortalamaya girmez", () => {
    expect(overallAverage([row({ average: 1, people: 0 }), row({ average: 4, people: 2 })])).toBe(4);
  });

  it("değer yoksa null döner", () => {
    expect(overallAverage([])).toBeNull();
    expect(overallAverage([row({ average: null })])).toBeNull();
  });

  it("yuvarlamada kayan nokta gürültüsü bırakmaz", () => {
    const result = overallAverage([
      row({ average: 4.1, people: 1 }),
      row({ average: 4.2, people: 1 }),
      row({ average: 4.15, people: 1 }),
    ]);
    expect(result).toBe(4.15);
  });
});

describe("participation", () => {
  it("gönderilen ve beklenen formları toplar, yüzdeyi tam sayıya yuvarlar", () => {
    const result = participation([row({ submitted: 50, expected: 56 }), row({ submitted: 48, expected: 56 })]);
    expect(result).toEqual({ percent: 88, submitted: 98, expected: 112 });
  });

  it("Math.round ile yuvarlar", () => {
    expect(participation([row({ submitted: 1, expected: 8 })]).percent).toBe(13); // 12,5
    expect(participation([row({ submitted: 2, expected: 3 })]).percent).toBe(67);
  });

  it("beklenen 0 ise yüzde null", () => {
    expect(participation([row({ submitted: 0, expected: 0 })])).toEqual({ percent: null, submitted: 0, expected: 0 });
    expect(participation([])).toEqual({ percent: null, submitted: 0, expected: 0 });
  });
});

describe("scoreDelta", () => {
  it("farkı 2 basamağa yuvarlar", () => {
    expect(scoreDelta(4.15, 4.07)).toBe(0.08);
    expect(scoreDelta(4.07, 4.15)).toBe(-0.08);
    expect(scoreDelta(4, 4)).toBe(0);
  });

  it("taraflardan biri boşsa null", () => {
    expect(scoreDelta(null, 4)).toBeNull();
    expect(scoreDelta(4, null)).toBeNull();
    expect(scoreDelta(null, null)).toBeNull();
  });
});


describe("formatScore / formatSignedDelta", () => {
  it("Türkçe virgülle 2 basamak yazar", () => {
    expect(formatScore(4.15)).toBe("4,15");
    expect(formatScore(4)).toBe("4,00");
    expect(formatScore(4.316)).toBe("4,32");
    expect(formatScore(0)).toBe("0,00");
  });

  it("artıda +, eksi de U+2212 işaretiyle yazar; 0'da işaret yok", () => {
    expect(formatSignedDelta(0.14)).toBe("+0,14");
    expect(formatSignedDelta(-0.1)).toBe("\u22120,10");
    expect(formatSignedDelta(0)).toBe("0,00");
    expect(formatSignedDelta(-0.001)).toBe("0,00");
  });
});

describe("Türkçe ekler", () => {
  it("ay adlarına ünlü uyumu ve sertleşmeyle ek getirir", () => {
    expect([toDative("Kasım"), toLocative("Kasım"), toLocativeKi("Kasım")]).toEqual(["Kasım'a", "Kasım'da", "Kasım'daki"]);
    expect([toDative("Aralık"), toLocative("Aralık"), toLocativeKi("Aralık")]).toEqual(["Aralık'a", "Aralık'ta", "Aralık'taki"]);
    expect([toDative("Ekim"), toLocative("Ekim"), toLocativeKi("Ekim")]).toEqual(["Ekim'e", "Ekim'de", "Ekim'deki"]);
    expect([toDative("Eylül"), toLocative("Şubat"), toLocative("Mart"), toLocative("Ağustos"), toLocative("Ocak")]).toEqual([
      "Eylül'e",
      "Şubat'ta",
      "Mart'ta",
      "Ağustos'ta",
      "Ocak'ta",
    ]);
  });

  it("sayıyla biten adda ek sayının okunuşuna uyar", () => {
    expect([toDative("Güz 2026"), toLocative("Güz 2026"), toLocativeKi("Güz 2026")]).toEqual([
      "Güz 2026'ya",
      "Güz 2026'da",
      "Güz 2026'daki",
    ]);
    expect([toDative("Bahar 2027"), toLocative("Bahar 2027")]).toEqual(["Bahar 2027'ye", "Bahar 2027'de"]);
    expect([toDative("Güz 2030"), toLocative("Dönem 2023")]).toEqual(["Güz 2030'a", "Dönem 2023'te"]);
  });

  it("ayrılma eki: -den/-dan, sert ünsüzden sonra -ten/-tan", () => {
    expect(["Eylül", "Ekim", "Kasım", "Aralık"].map(toAblative)).toEqual(["Eylül'den", "Ekim'den", "Kasım'dan", "Aralık'tan"]);
    expect(["Şubat", "Mart", "Ocak", "Haziran"].map(toAblative)).toEqual(["Şubat'tan", "Mart'tan", "Ocak'tan", "Haziran'dan"]);
    expect([toAblative("Güz 2026"), toAblative("Dönem 2023"), toAblative("Bahar 2027")]).toEqual([
      "Güz 2026'dan",
      "Dönem 2023'ten",
      "Bahar 2027'den",
    ]);
  });
});

describe("headline", () => {
  const col = (name: string, delta: number | null) => ({ name, delta });

  it("yükselenleri sayıyla, tek düşeni adıyla yazar", () => {
    expect(headline([col("Kod", 0.14), col("Tasarım", 0.1), col("Ürün", 0.02), col("Günlük", -0.1)], true)).toBe(
      "Üç sprint yükseldi, Günlük geriledi",
    );
  });

  it("birden çok düşen sayıyla; düşen yoksa yalnız yükselenler", () => {
    expect(headline([col("A", 0.1), col("B", 0.2), col("C", -0.1), col("D", -0.3)], true)).toBe(
      "İki sprint yükseldi, iki sprint geriledi",
    );
    expect(headline([col("A", 0.1), col("B", 0)], true)).toBe("Bir sprint yükseldi");
  });

  it("yalnız düşen varsa: tekse adı, çoksa sayısı büyük harfle", () => {
    expect(headline([col("Günlük", -0.2), col("B", 0)], true)).toBe("Günlük geriledi");
    expect(headline([col("A", -0.1), col("B", -0.2), col("C", -0.3)], true)).toBe("Üç sprint geriledi");
  });

  it("önceki dönem ya da fark yoksa genel başlık; hepsi 0 ise değişmedi", () => {
    expect(headline([col("A", null)], false)).toBe("Sprintlerin genel puanı");
    expect(headline([col("A", null), col("B", null)], true)).toBe("Sprintlerin genel puanı");
    expect(headline([], true)).toBe("Sprintlerin genel puanı");
    expect(headline([col("A", 0), col("B", null)], true)).toBe("Sprint puanları değişmedi");
  });

  it("10'dan sonra rakam kullanır", () => {
    expect(headline(Array.from({ length: 11 }, (_, i) => col(`S${i}`, 0.1)), true)).toBe("11 sprint yükseldi");
  });
});

describe("subtitle", () => {
  it("ay adları veriden, eklerle", () => {
    expect(subtitle("Kasım", "Aralık")).toBe(
      "Sprintlerin genel puanı, Kasım'a göre Aralık'taki değişim. Ayrıntı için sprinte tıklayın.",
    );
    expect(subtitle("Ekim", "Kasım")).toBe("Sprintlerin genel puanı, Ekim'e göre Kasım'daki değişim. Ayrıntı için sprinte tıklayın.");
  });

  it("önceki dönem yoksa kısa yazı", () => {
    expect(subtitle(null, "Aralık")).toBe("Sprintlerin genel puanı. Ayrıntı için sprinte tıklayın.");
  });
});

describe("sprintDetailHref", () => {
  it("bütün roller sprint detayı sayfasına gider; dönem ?iterasyon= ile taşınır", () => {
    expect(sprintDetailHref(41, 12)).toBe("/sonuclar/ekipler/sprint/41?iterasyon=12");
    expect(sprintDetailHref(41, null)).toBe("/sonuclar/ekipler/sprint/41");
    expect(sprintDetailHref(null, 12)).toBe("/sonuclar/ekipler");
  });

  it("örnek sprint detayı: ornek-<slug>", () => {
    expect(sprintSlug("360 Değerlendirme")).toBe("360-degerlendirme");
    expect(sprintSlug("  Program İzleme ")).toBe("program-izleme");
    expect(sprintSlug("Günlük")).toBe("gunluk");
    expect(sprintSlug("Çağrı / Şûra")).toBe("cagri-sura");
    expect(sampleSprintDetailHref("Marketplace")).toBe("/sonuclar/ekipler/sprint/ornek-marketplace");
  });
});

describe("buildResultsSummaryModel", () => {
  const period = (iterationId: number, month: string): OverviewPeriod => ({
    iterationId,
    name: `${month} 2026`,
    label: month,
    shortLabel: month.slice(0, 3),
  });
  const periods = [period(8, "Ağustos"), period(9, "Eylül"), period(10, "Ekim"), period(11, "Kasım"), period(12, "Aralık")];
  const line = (sprintId: number, sprintName: string, scores: Record<number, number>, current: Partial<OverviewRow> = {}) =>
    Object.entries(scores).map(([iterationId, average]) =>
      row({
        sprintId,
        sprintName,
        iterationId: Number(iterationId),
        average,
        people: 1,
        ...(Number(iterationId) === 12 ? current : {}),
      }),
    );
  const rows = [
    ...line(44, "Günlük", { 10: 4.4, 11: 4.41, 12: 4.31 }, { distinctPeople: 5, submitted: 24, expected: 28 }),
    ...line(41, "Kod", { 8: 3.9, 9: 3.95, 10: 4, 11: 4.05, 12: 4.19 }, { distinctPeople: 6, submitted: 25, expected: 28 }),
    ...line(42, "Tasarım", { 11: 4, 12: 4.1 }, { distinctPeople: 7, submitted: 25, expected: 28 }),
    ...line(43, "Ürün", { 11: 3.9, 12: 3.92 }, { distinctPeople: 5, submitted: 24, expected: 28 }),
  ];
  const data: ResultsOverviewData = {
    iterationId: 12,
    iterationName: "Aralık 2026 dönemi",
    periods,
    rows,
    peopleCount: 23,
  };

  it("genel ortalama, önceki döneme fark, katılım, başlık ve alt yazı", () => {
    const model = buildResultsSummaryModel(data);
    expect(model.average).toBe(4.13);
    expect(model.previousAverage).toBe(4.09);
    expect(model.averageDelta).toBe(0.04);
    expect(model.previousCaption).toBe("Kasım'da 4,09");
    expect(model.participation).toEqual({ percent: 88, submitted: 98, expected: 112 });
    expect(model.headline).toBe("Üç sprint yükseldi, Günlük geriledi");
    expect(model.subtitle).toBe("Sprintlerin genel puanı, Kasım'a göre Aralık'taki değişim. Ayrıntı için sprinte tıklayın.");
    expect(model.sprintCount).toBe(4);
    expect(model.peopleCount).toBe(23);
  });

  it("sütunlar değişime göre büyükten küçüğe; son 4 dönem kısa ay adıyla", () => {
    const model = buildResultsSummaryModel(data);
    expect(model.columns.map((c) => [c.name, c.delta, c.trend])).toEqual([
      ["Kod", 0.14, "up"],
      ["Tasarım", 0.1, "up"],
      ["Ürün", 0.02, "up"],
      ["Günlük", -0.1, "down"],
    ]);
    const kod = model.columns[0];
    expect(kod).toMatchObject({ sprintId: 41, people: 6, score: 4.19, previousIndex: 2 });
    expect(kod.points).toEqual([
      { label: "Eyl", value: 3.95 },
      { label: "Eki", value: 4 },
      { label: "Kas", value: 4.05 },
      { label: "Ara", value: 4.19 },
    ]);
    expect(model.columns[3].points.map((p) => p.value)).toEqual([null, 4.4, 4.41, 4.31]);
    expect(model.columns[1].points.map((p) => p.value)).toEqual([null, null, 4, 4.1]);
  });

  it("kartlar satır (sprint başlangıcı) sırasında, sütunla aynı değerler ve sprintin katılımı", () => {
    const model = buildResultsSummaryModel(data);
    expect(model.cards.map((c) => [c.name, c.score, c.delta, c.participation])).toEqual([
      ["Günlük", 4.31, -0.1, { percent: 86, submitted: 24, expected: 28 }],
      ["Kod", 4.19, 0.14, { percent: 89, submitted: 25, expected: 28 }],
      ["Tasarım", 4.1, 0.1, { percent: 89, submitted: 25, expected: 28 }],
      ["Ürün", 3.92, 0.02, { percent: 86, submitted: 24, expected: 28 }],
    ]);
    for (const card of model.cards) {
      expect(card).toMatchObject(model.columns.find((c) => c.sprintId === card.sprintId) ?? {});
    }
  });

  it("href: her rolde sprint detayı sayfası; sprintHref verilirse o kullanılır", () => {
    expect(buildResultsSummaryModel(data).columns[0].href).toBe("/sonuclar/ekipler/sprint/41?iterasyon=12");
    expect(buildResultsSummaryModel(data, { canOpenSprintPage: true }).cards[1].href).toBe(
      "/sonuclar/ekipler/sprint/41?iterasyon=12",
    );
    const custom = buildResultsSummaryModel(data, { sprintHref: (sprint) => `/x/${sprint.sprintId}/${sprint.name}` });
    expect(custom.cards[1].href).toBe("/x/41/Kod");
  });

  it("önceki dönemde olmayan sprint: fark yok, sona dizilir; eşit farkta puan büyük önce", () => {
    const model = buildResultsSummaryModel({
      ...data,
      rows: [
        ...rows,
        row({ sprintId: 45, sprintName: "Yeni", iterationId: 12, average: 4.8, people: 1 }),
        row({ sprintId: 46, sprintName: "Eşit", iterationId: 11, average: 4.1, people: 1 }),
        row({ sprintId: 46, sprintName: "Eşit", iterationId: 12, average: 4.24, people: 1 }),
      ],
    });
    expect(model.columns.map((c) => c.name)).toEqual(["Eşit", "Kod", "Tasarım", "Ürün", "Günlük", "Yeni"]);
    const fresh = model.columns.at(-1);
    expect(fresh).toMatchObject({ delta: null, trend: "none", previousIndex: null, score: 4.8 });
    expect(model.headline).toBe("Dört sprint yükseldi, Günlük geriledi");
  });

  it("önceki dönem yoksa puan gösterilir; fark, başlık ve gri satır boş", () => {
    const model = buildResultsSummaryModel({
      ...data,
      periods: [periods[4]],
      rows: rows.filter((r) => r.iterationId === 12),
    });
    expect(model.averageDelta).toBeNull();
    expect(model.previousAverage).toBeNull();
    expect(model.previousCaption).toBeNull();
    expect(model.headline).toBe("Sprintlerin genel puanı");
    expect(model.subtitle).toBe("Sprintlerin genel puanı. Ayrıntı için sprinte tıklayın.");
    expect(model.columns.every((c) => c.delta === null && c.trend === "none" && c.previousIndex === null)).toBe(true);
    // Değişim yoksa puana göre.
    expect(model.columns.map((c) => c.score)).toEqual([4.31, 4.19, 4.1, 3.92]);
    expect(model.columns[0].points).toEqual([{ label: "Ara", value: 4.31 }]);
  });

  it("geçmiş bir dönem gösterilirse önceki dönem ondan bir önceki; sonraki dönemler seyre girmez", () => {
    const model = buildResultsSummaryModel({ ...data, iterationId: 11 });
    expect(model.previousCaption).toMatch(/^Ekim'de /);
    expect(model.columns.find((c) => c.name === "Kod")?.points.map((p) => p.label)).toEqual(["Ağu", "Eyl", "Eki", "Kas"]);
    expect(model.subtitle).toContain("Ekim'e göre Kasım'daki");
  });

  it("puanı olmayan sprint: puan ve fark null, puanlıların ardında", () => {
    const model = buildResultsSummaryModel({
      ...data,
      periods: [periods[4]],
      rows: [row({ sprintId: 1, sprintName: "Boş", iterationId: 12, average: null, people: 0 }), row({ sprintId: 2, sprintName: "Dolu", iterationId: 12, average: 4 })],
    });
    expect(model.columns.map((c) => [c.name, c.score])).toEqual([
      ["Dolu", 4],
      ["Boş", null],
    ]);
    expect(model.average).toBe(4);
  });

  describe("önceki dönemin ortalaması bütün yayımlanmış sprintlerinden (Kasım A,B,C / Aralık A,B,D)", () => {
    const sprint = (id: number, name: string, iterationId: number, startsOn: string) => ({ id, name, iterationId, startsOn });
    const overview = (sprints: ReturnType<typeof sprint>[], totals: { periodId: string; totalScore: number; scoredCount: number }[]) => {
      const built = buildOverviewData({
        iterationId: 12,
        iterationNames: new Map([
          [11, "Kasım 2026 dönemi"],
          [12, "Aralık 2026 dönemi"],
        ]),
        sprints,
        periods: sprints.map((item) => ({ id: `p${item.id}`, sprintId: item.id })),
        totals,
      });
      if (built === null) throw new Error("özet kurulamadı");
      return built;
    };

    it("Kasım'da X ve fark gerçek dönem ortalamalarından; sprint farkları ada göre eşleşir", () => {
      const model = buildResultsSummaryModel(
        overview(
          [
            sprint(1, "A", 11, "2026-11-01"),
            sprint(2, "B", 11, "2026-11-08"),
            sprint(3, "C", 11, "2026-11-15"),
            sprint(4, "A", 12, "2026-12-01"),
            sprint(5, "B", 12, "2026-12-08"),
            sprint(6, "D", 12, "2026-12-15"),
          ],
          [
            { periodId: "p1", totalScore: 8, scoredCount: 2 }, // A Kasım 4
            { periodId: "p2", totalScore: 9, scoredCount: 3 }, // B Kasım 3
            { periodId: "p3", totalScore: 10, scoredCount: 2 }, // C Kasım 5 (Aralık'ta yok)
            { periodId: "p4", totalScore: 9, scoredCount: 2 }, // A Aralık 4,5
            { periodId: "p5", totalScore: 12, scoredCount: 3 }, // B Aralık 4
            { periodId: "p6", totalScore: 4, scoredCount: 1 }, // D Aralık 4 (Kasım'da yok)
          ],
        ),
      );
      // Kasım: (8 + 9 + 10) / 7 = 3,857 → 3,86 (yalnız A ve B olsaydı 3,40). Aralık: 25 / 6 = 4,17.
      expect(model.previousAverage).toBe(3.86);
      expect(model.average).toBe(4.17);
      expect(model.averageDelta).toBe(0.31);
      expect(model.previousCaption).toBe("Kasım'da 3,86");
      expect(model.cards.map((card) => [card.name, card.delta])).toEqual([
        ["A", 0.5],
        ["B", 1],
        ["D", null],
      ]);
      // Yetkinlik tablosu başlığındaki "Kasım'da" kartlardan: sprintin kendi Kasım puanı (dönem ortalaması değil).
      expect(sprintPreviousCaption(model.cards[0], "Kasım")).toBe("Kasım'da 4,00");
      expect(model.subtitle).toBe("Sprintlerin genel puanı, Kasım'a göre Aralık'taki değişim. Ayrıntı için sprinte tıklayın.");
    });

    it("hiçbir sprint önceki dönemle eşleşmezse alt yazı kısa biçime düşer", () => {
      const model = buildResultsSummaryModel(
        overview(
          [sprint(1, "C", 11, "2026-11-15"), sprint(2, "D", 12, "2026-12-15")],
          [
            { periodId: "p1", totalScore: 5, scoredCount: 1 },
            { periodId: "p2", totalScore: 4, scoredCount: 1 },
          ],
        ),
      );
      expect(model.columns.every((column) => column.delta === null)).toBe(true);
      expect(model.subtitle).toBe("Sprintlerin genel puanı. Ayrıntı için sprinte tıklayın.");
      expect(model.headline).toBe("Sprintlerin genel puanı");
      // Dönem ortalamaları yine karşılaştırılır.
      expect(model.previousCaption).toBe("Kasım'da 5,00");
      expect(model.averageDelta).toBe(-1);
    });
  });
});
