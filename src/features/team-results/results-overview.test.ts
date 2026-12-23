import { describe, expect, it } from "vitest";

import type { OverviewRow } from "./overview-rows";
import {
  formatScore,
  formatSignedDelta,
  headline,
  overallAverage,
  participation,
  scoreDelta,
  subtitle,
  teamDetailHref,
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

describe("teamDetailHref", () => {
  it("ekip detayı: /sonuclar/ekipler/sprint/<sprint>/ekip/<ekip>; dönem ?iterasyon= ile taşınır", () => {
    expect(teamDetailHref({ sprintId: 41, teamId: 7, iterationId: 12 })).toBe("/sonuclar/ekipler/sprint/41/ekip/7?iterasyon=12");
    expect(teamDetailHref({ sprintId: 41, teamId: 7, iterationId: null })).toBe("/sonuclar/ekipler/sprint/41/ekip/7");
    expect(teamDetailHref({ sprintId: 41, teamId: 7 })).toBe("/sonuclar/ekipler/sprint/41/ekip/7");
  });
});
