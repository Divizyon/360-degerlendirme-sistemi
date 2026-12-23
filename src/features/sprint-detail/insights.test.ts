// Sprint detayı metinleri (088): içgörüler, başlık cümlesi, sıra, kişiler, öneriler ve Türkçe ekler. Sahte veri.
import { describe, expect, it } from "vitest";

import {
  attentionInsight,
  buildRecommendations,
  competencyHeadline,
  competencyLocative,
  competencyLocativeKi,
  countPossessive,
  focusRecommendation,
  improvedPeopleStat,
  rankCaption,
  rankSentence,
  sprintRank,
  strengthInsight,
  toGenitive,
  trendInsight,
} from "./insights";

const MINUS = "\u2212";

const COMPETENCIES = [
  { name: "Problem çözme", current: 4.19, delta: 0.22 },
  { name: "İletişim", current: 4.36, delta: 0.2 },
  { name: "Takım çalışması", current: 4.52, delta: 0.15 },
  { name: "Sorumluluk alma", current: 4.35, delta: 0.1 },
  { name: "Teknik yetkinlik", current: 4.44, delta: 0.05 },
  { name: "Geri bildirime açıklık", current: 3.94, delta: -0.05 },
];

describe("Türkçe ekler", () => {
  it("ilgi eki ünlü uyumuyla, ünlüyle biten adda -nın", () => {
    expect(["Zeynep Demir", "Can Öztürk", "Ayşe Kaya", "Deniz Arslan", "Onur Aksoy", "Ece Kılıç", "Pelin Acar"].map(toGenitive)).toEqual([
      "Zeynep Demir'in",
      "Can Öztürk'ün",
      "Ayşe Kaya'nın",
      "Deniz Arslan'ın",
      "Onur Aksoy'un",
      "Ece Kılıç'ın",
      "Pelin Acar'ın",
    ]);
    expect(toGenitive("Ali Uçar Ünlü")).toBe("Ali Uçar Ünlü'nün");
  });

  it("sayıya iyelik eki", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20, 40, 100].map(countPossessive)).toEqual([
      "1'i",
      "2'si",
      "3'ü",
      "4'ü",
      "5'i",
      "6'sı",
      "7'si",
      "8'i",
      "9'u",
      "10'u",
      "20'si",
      "40'ı",
      "100'ü",
    ]);
  });

  it("yetkinlik adına bulunma eki; tamlamada n kaynaştırması", () => {
    expect(["Problem çözme", "İletişim", "Takım çalışması", "Geri bildirime açıklık", "Teknik yetkinlik"].map(competencyLocative)).toEqual([
      "Problem çözme'de",
      "İletişim'de",
      "Takım çalışması'nda",
      "Geri bildirime açıklık'ta",
      "Teknik yetkinlik'te",
    ]);
    expect(["Problem çözme", "Takım çalışması", "Sorumluluk alma", "Teknik yetkinlik"].map(competencyLocativeKi)).toEqual([
      "Problem çözmedeki",
      "Takım çalışmasındaki",
      "Sorumluluk almadaki",
      "Teknik yetkinlikteki",
    ]);
  });

  it("adında kesme işareti olan yetkinlikte yalnız ekin kesme işareti değişir", () => {
    expect(["Kod'u okuma", "Ekip'in iletişimi"].map(competencyLocative)).toEqual(["Kod'u okuma'da", "Ekip'in iletişimi'nde"]);
    expect(["Kod'u okuma", "Ekip'in iletişimi"].map(competencyLocativeKi)).toEqual(["Kod'u okumadaki", "Ekip'in iletişimindeki"]);
  });
});

describe("sıra", () => {
  const sprints = [
    { name: "Marketplace", score: 4.19 },
    { name: "360 Değerlendirme", score: 4.31 },
    { name: "Program İzleme", score: 4.08 },
    { name: "Günlük", score: 3.94 },
    { name: "Puansız", score: null },
  ];

  it("puana göre sıralar, puansız sprint sıraya girmez", () => {
    expect(sprintRank("360 Değerlendirme", sprints)?.position).toBe(1);
    expect(sprintRank("Günlük", sprints)?.position).toBe(4);
    expect(sprintRank("Günlük", sprints)?.ranked).toHaveLength(4);
    expect(sprintRank("Puansız", sprints)).toBeNull();
  });

  it("alt yazı: birinciyse ikinci, değilse birinci", () => {
    const ranked = sprintRank("Marketplace", sprints)?.ranked ?? [];
    expect(rankCaption(ranked, 1)).toBe("Marketplace 4,19 ile ikinci");
    expect(rankCaption(ranked, 3)).toBe("Birinci: 360 Değerlendirme 4,31");
    expect(rankCaption([{ name: "Tek", score: 4 }], 1)).toBe("Bu dönemin tek sprinti");
  });

  it("trend cümlesindeki sıra", () => {
    expect(rankSentence("360 Değerlendirme", 1, 4)).toBe("Bu dönem 4 sprint içinde en yüksek puan 360 Değerlendirme'de.");
    expect(rankSentence("Günlük", 4, 4)).toBe("Bu dönem 4 sprint içinde en düşük puan Günlük'te.");
    expect(rankSentence("Marketplace", 2, 4)).toBe("Bu dönem 4 sprint içinde 2. sırada.");
    expect(rankSentence("Tek", 1, 1)).toBeNull();
  });
});

describe("trendInsight", () => {
  const points = (values: (number | null)[]) =>
    values.map((value, index) => ({ label: ["Eylül", "Ekim", "Kasım", "Aralık"][index], value }));

  it("dört dönemdir yükseliyor, ilk dönemden bu yana fark ve sıra", () => {
    expect(trendInsight({ sprintName: "360 Değerlendirme", points: points([4.1, 4.15, 4.2, 4.31]), rank: { position: 1, total: 4 } })).toEqual({
      kind: "trend-up",
      title: "Dört dönemdir yükseliyor",
      body: "Eylül'den bu yana +0,21 puan. Bu dönem 4 sprint içinde en yüksek puan 360 Değerlendirme'de.",
    });
  });

  it("üç dönemdir düşüyor: seri kırıldığı yerden başlar", () => {
    expect(trendInsight({ sprintName: "Günlük", points: points([4.0, 4.07, 4.04, 3.94]), rank: { position: 4, total: 4 } })).toEqual({
      kind: "trend-down",
      title: "Üç dönemdir düşüyor",
      body: `Ekim'den bu yana ${MINUS}0,13 puan. Bu dönem 4 sprint içinde en düşük puan Günlük'te.`,
    });
  });

  it("yalnız bu dönem yükseldiyse önceki döneme göre; sıra yoksa yalnız fark", () => {
    expect(trendInsight({ sprintName: "Kod", points: points([4.3, 4.25, 4.2, 4.31]), rank: null })).toEqual({
      kind: "trend-up",
      title: "Bu dönem yükseldi",
      body: "Kasım'a göre +0,11 puan.",
    });
    expect(trendInsight({ sprintName: "Kod", points: points([null, 4.2, 4.1]), rank: { position: 2, total: 3 } })?.title).toBe("Bu dönem düştü");
  });

  it("önceki puan yoksa ya da değişmediyse null", () => {
    expect(trendInsight({ sprintName: "Kod", points: points([4.2, null, 4.3]), rank: null })).toBeNull();
    expect(trendInsight({ sprintName: "Kod", points: points([4.2, 4.2]), rank: null })).toBeNull();
    expect(trendInsight({ sprintName: "Kod", points: points([4.2]), rank: null })).toBeNull();
  });
});

describe("yetkinlik içgörüleri", () => {
  it("güçlü alan: en yüksek puan, açıklamada en büyük artış", () => {
    expect(strengthInsight(COMPETENCIES)).toEqual({
      kind: "strength",
      title: "En güçlü alan: Takım çalışması (4,52)",
      body: "En büyük artış ise Problem çözme'de: +0,22.",
    });
    expect(strengthInsight([{ name: "A", current: 4.5, delta: 0.3 }, { name: "B", current: 4, delta: 0.1 }])?.body).toBe(
      "Bu dönemin en büyük artışı da bu alanda: +0,30.",
    );
    expect(strengthInsight([{ name: "A", current: 4.5, delta: null }])?.body).toBe("Ekibin en yüksek puanlı yetkinliği.");
    expect(strengthInsight([{ name: "A", current: null, delta: null }])).toBeNull();
  });

  it("dikkat: düşen tek yetkinlik en düşük puanlıysa", () => {
    expect(attentionInsight(COMPETENCIES)).toEqual({
      kind: "attention",
      title: "Dikkat: Geri bildirime açıklık",
      body: `Ekibin en düşük puanı (3,94) ve bu dönem düşen tek yetkinlik (${MINUS}0,05).`,
    });
  });

  it("dikkat: en çok düşen, en düşük puanlı değilse puanı ayrıca yazılır", () => {
    const rows = [
      { name: "A", current: 3.83, delta: -0.02 },
      { name: "B", current: 3.86, delta: -0.04 },
      { name: "C", current: 4.2, delta: 0.1 },
    ];
    expect(attentionInsight(rows)).toEqual({
      kind: "attention",
      title: "Dikkat: B",
      body: `Bu dönem en çok düşen yetkinlik (${MINUS}0,04). Puanı 3,86.`,
    });
  });

  it("dikkat: düşen yoksa en düşük puanlı; tek yetkinlikte null", () => {
    expect(attentionInsight([{ name: "A", current: 3.9, delta: 0.02 }, { name: "B", current: 4.2, delta: 0.1 }])?.body).toBe(
      "Ekibin en düşük puanı (3,90). Artış var (+0,02) ama hâlâ en düşük alan.",
    );
    expect(attentionInsight([{ name: "A", current: 3.9, delta: null }, { name: "B", current: 4.2, delta: null }])?.body).toBe(
      "Ekibin en düşük puanı (3,90).",
    );
    expect(attentionInsight([{ name: "A", current: 3.9, delta: -0.1 }])).toBeNull();
  });

  it("başlık cümlesi", () => {
    expect(competencyHeadline(COMPETENCIES)).toBe(
      "6 yetkinliğin 5'i arttı. En büyük artış: Problem çözme (0,22 puan). Düşen: Geri bildirime açıklık (0,05 puan).",
    );
    const up = COMPETENCIES.map((row) => ({ ...row, delta: Math.abs(row.delta) }));
    expect(competencyHeadline(up)).toBe("6 yetkinliğin hepsi arttı. En büyük artış: Problem çözme (0,22 puan).");
    const down = COMPETENCIES.map((row) => ({ ...row, delta: -Math.abs(row.delta) }));
    expect(competencyHeadline(down)).toBe("6 yetkinliğin hiçbiri artmadı. En çok düşen: Problem çözme (0,22 puan).");
    expect(competencyHeadline([{ name: "A", delta: 0.1 }, { name: "B", delta: -0.2 }, { name: "C", delta: -0.1 }])).toBe(
      "3 yetkinliğin 1'i arttı. En büyük artış: A (0,10 puan). Düşen: B (0,20 puan), C (0,10 puan).",
    );
    expect(competencyHeadline([{ name: "A", delta: -0.1 }])).toBe("A azaldı.");
    expect(competencyHeadline([{ name: "A", delta: null }])).toBeNull();
  });
});

describe("kişiler ve öneriler", () => {
  const PEOPLE = [
    { name: "Zeynep Demir", previous: 4.2, current: 4.52 },
    { name: "Elif Yıldız", previous: 4.43, current: 4.48 },
    { name: "Can Öztürk", previous: 3.78, current: 3.9 },
  ];

  it("puanı yükselen kişi: iki dönemde puanı olanlar, en büyük artış adıyla", () => {
    expect(improvedPeopleStat(PEOPLE)).toEqual({ improved: 3, total: 3, caption: "En büyük artış: Zeynep Demir +0,32" });
    expect(improvedPeopleStat([...PEOPLE, { name: "Yeni", previous: null, current: 4 }])?.total).toBe(3);
    expect(improvedPeopleStat([{ name: null, previous: 4, current: 4.2 }])).toEqual({ improved: 1, total: 1, caption: null });
    expect(improvedPeopleStat([{ name: "A", previous: 4.2, current: 4 }])).toEqual({ improved: 0, total: 1, caption: null });
    expect(improvedPeopleStat([{ name: "A", previous: null, current: 4 }])).toBeNull();
    expect(improvedPeopleStat(null)).toBeNull();
  });

  it("üç öneri: en düşük yetkinlik, en düşük kişi, başarıyı görünür kılma", () => {
    expect(buildRecommendations({ competencies: COMPETENCIES, people: PEOPLE })).toEqual([
      focusRecommendation("Geri bildirime açıklık", 3.94),
      { title: "Can Öztürk ile birebir görüşün", body: "Ekibin en düşük puanı (3,90). Artış var (+0,12) ama destek planı netleşmeli." },
      {
        title: "Başarıyı görünür kılın",
        body: "Problem çözmedeki artışı ekip toplantısında paylaşın; Zeynep Demir'in gelişimini takdir edin.",
      },
    ]);
    expect(focusRecommendation("Geri bildirime açıklık", 3.94).title).toBe("Geri bildirim kültürüne odaklanın");
  });

  it("kişi verisi yoksa kişi maddeleri atlanır; bilinmeyen yetkinlikte genel cümle", () => {
    const recommendations = buildRecommendations({ competencies: [{ name: "Liderlik", current: 3.5, delta: 0.1 }], people: null });
    expect(recommendations).toEqual([
      {
        title: "Liderlik alanına odaklanın",
        body: "Ekibin en düşük puanlı yetkinliği (3,50). Bir sonraki sprint için bu alanda somut bir hedef belirleyin.",
      },
      { title: "Başarıyı görünür kılın", body: "Liderlikteki artışı ekip toplantısında paylaşın." },
    ]);
    const nameless = buildRecommendations({ competencies: [], people: PEOPLE.map((person) => ({ ...person, name: null })) });
    expect(nameless).toEqual([]);
  });

  it("en düşük kişi düştüyse cümle değişir", () => {
    const [, person] = buildRecommendations({
      competencies: COMPETENCIES,
      people: [
        { name: "Duygu Aslan", previous: 3.96, current: 3.83 },
        { name: "Pelin Acar", previous: 3.98, current: 4.05 },
      ],
    });
    expect(person).toEqual({
      title: "Duygu Aslan ile birebir görüşün",
      body: `Ekibin en düşük puanı (3,83) ve bu dönem düştü (${MINUS}0,13). Destek planı netleşmeli.`,
    });
  });
});
