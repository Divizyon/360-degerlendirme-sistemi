// Örnek sprint detayı (088): sonuçlar özetinin örnek verisiyle tutarlılık ve tasarımdaki değerler. Gerçek kişi yok.
import { describe, expect, it } from "vitest";

import { formatScore } from "@/features/team-results/results-overview";
import { SAMPLE_RESULTS_SUMMARY } from "@/features/team-results/sample-overview";

import { SAMPLE_SPRINT_EXTRAS, SAMPLE_SPRINT_KEYS, sampleSprintDetail } from "./sample";

const MINUS = "\u2212";

describe("SAMPLE_SPRINT_KEYS", () => {
  it("dört örnek sprint, sonuçlar sayfasındaki bağlantılarla aynı anahtarlar", () => {
    expect(SAMPLE_SPRINT_KEYS).toEqual(["ornek-360-degerlendirme", "ornek-marketplace", "ornek-program-izleme", "ornek-gunluk"]);
    expect(SAMPLE_RESULTS_SUMMARY.cards.map((card) => card.href?.split("/").at(-1))).toEqual(SAMPLE_SPRINT_KEYS);
  });

  it("bilinmeyen anahtar null", () => {
    expect(sampleSprintDetail("ornek-yok")).toBeNull();
    expect(sampleSprintDetail("41")).toBeNull();
  });
});

describe("sampleSprintDetail", () => {
  it("her örnek sprint sonuçlar özetindeki kartla aynı puan, fark, kişi ve katılım", () => {
    for (const key of SAMPLE_SPRINT_KEYS) {
      const model = sampleSprintDetail(key);
      expect(model).not.toBeNull();
      if (model === null) continue;
      const card = SAMPLE_RESULTS_SUMMARY.cards.find((item) => item.name === model.sprintName);
      expect(model.sample).toBe(true);
      expect(model.key).toBe(key);
      expect(model.backHref).toBe("/sonuclar/ekipler");
      expect(model.score).toBe(card?.score);
      expect(model.delta).toBe(card?.delta);
      expect(model.peopleCount).toBe(card?.people);
      expect(model.stats.participation).toEqual(card?.participation);
      expect(model.trend.points.map((point) => point.value)).toEqual(card?.points.map((point) => point.value));
      // Yetkinlik farkları sonuçlar sayfasındaki yetkinlik değişimi tablosuyla birebir aynı.
      const index = SAMPLE_RESULTS_SUMMARY.cards.indexOf(card ?? SAMPLE_RESULTS_SUMMARY.cards[0]);
      expect(model.competencyChange?.rows.map((row) => [row.name, row.delta])).toEqual(
        SAMPLE_RESULTS_SUMMARY.competencyChanges?.rows.map((row) => [row.name, row.changes[index]]),
      );
      expect(model.insights.length).toBe(3);
      expect(model.recommendations.length).toBe(3);
    }
  });

  it("kişilerin genel puan ortalaması sprint puanına ve önceki puana eşit; kişi sayısı kartla aynı", () => {
    const mean = (values: number[]) => Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 100) / 100;
    for (const card of SAMPLE_RESULTS_SUMMARY.cards) {
      const people = SAMPLE_SPRINT_EXTRAS[card.name]?.people ?? [];
      expect(people).toHaveLength(card.people ?? -1);
      expect(mean(people.map(([, , current]) => current))).toBe(card.score);
      const previous = card.points[card.previousIndex ?? -1]?.value;
      expect(mean(people.map(([, before]) => before))).toBe(previous);
      expect(new Set(people.map(([name]) => name)).size).toBe(people.length);
    }
    const all = Object.values(SAMPLE_SPRINT_EXTRAS).flatMap((extras) => extras.people.map(([name]) => name));
    expect(new Set(all).size).toBe(all.length);
  });

  it("360 Değerlendirme: tasarımdaki değerler", () => {
    const model = sampleSprintDetail("ornek-360-degerlendirme");
    expect(model).not.toBeNull();
    if (model === null) return;
    expect([model.sprintName, model.iterationName, model.peopleCount]).toEqual(["360 Değerlendirme", "Aralık 2026", 6]);
    expect([formatScore(model.score ?? 0), model.delta, model.previousCaption]).toEqual(["4,31", 0.11, "Kasım'da 4,20"]);
    expect(model.insights).toEqual([
      {
        kind: "trend-up",
        title: "Dört dönemdir yükseliyor",
        body: "Eylül'den bu yana +0,21 puan. Bu dönem 4 sprint içinde en yüksek puan 360 Değerlendirme'de.",
      },
      { kind: "strength", title: "En güçlü alan: Takım çalışması (4,52)", body: "En büyük artış ise Problem çözme'de: +0,22." },
      {
        kind: "attention",
        title: "Dikkat: Geri bildirime açıklık",
        body: `Ekibin en düşük puanı (3,94) ve bu dönem düşen tek yetkinlik (${MINUS}0,05).`,
      },
    ]);
    expect(model.trend).toEqual({
      title: "360 Değerlendirme puanının seyri",
      subtitle: "Eylül – Aralık 2026 genel puan ortalaması",
      points: [
        { label: "Eylül", value: 4.1 },
        { label: "Ekim", value: 4.15 },
        { label: "Kasım", value: 4.2 },
        { label: "Aralık", value: 4.31 },
      ],
    });
    expect(model.stats).toEqual({
      rank: { position: 1, total: 4, caption: "Marketplace 4,19 ile ikinci" },
      participation: { percent: 92, submitted: 24, expected: 26 },
      improvedPeople: { improved: 6, total: 6, caption: "En büyük artış: Zeynep Demir +0,32" },
      comments: { count: 41, perPerson: 7 },
    });
    expect(model.competencyChange).toEqual({
      headline: "6 yetkinliğin 5'i arttı. En büyük artış: Problem çözme (0,22 puan). Düşen: Geri bildirime açıklık (0,05 puan).",
      previousLabel: "Kasım",
      currentLabel: "Aralık",
      footnote: "Ortadaki çizgi Kasım puanıdır. Çubuk ne kadar uzunsa Aralık'taki değişim o kadar büyüktür.",
      rows: [
        { name: "Problem çözme", previous: 3.97, current: 4.19, delta: 0.22 },
        { name: "İletişim", previous: 4.16, current: 4.36, delta: 0.2 },
        { name: "Takım çalışması", previous: 4.37, current: 4.52, delta: 0.15 },
        { name: "Sorumluluk alma", previous: 4.25, current: 4.35, delta: 0.1 },
        { name: "Teknik yetkinlik", previous: 4.39, current: 4.44, delta: 0.05 },
        { name: "Geri bildirime açıklık", previous: 3.99, current: 3.94, delta: -0.05 },
      ],
    });
    expect(model.competencyScores?.subtitle).toBe("Aralık 2026 · kim nasıl puanladı ve Kasım'a göre değişim");
    expect(
      model.competencyScores?.rows.map((row) => [row.name, row.self, row.team, row.manager, row.average, row.delta, row.badge]),
    ).toEqual([
      ["Problem çözme", 4.02, 4.26, 4.21, 4.19, 0.22, null],
      ["İletişim", 4.19, 4.43, 4.38, 4.36, 0.2, null],
      ["Takım çalışması", 4.35, 4.59, 4.54, 4.52, 0.15, "highest"],
      ["Sorumluluk alma", 4.18, 4.42, 4.37, 4.35, 0.1, null],
      ["Teknik yetkinlik", 4.27, 4.51, 4.46, 4.44, 0.05, null],
      ["Geri bildirime açıklık", 3.77, 4.01, 3.96, 3.94, -0.05, "lowest"],
    ]);
    expect(model.recommendations).toEqual([
      expect.objectContaining({ title: "Geri bildirim kültürüne odaklanın" }),
      { title: "Can Öztürk ile birebir görüşün", body: "Ekibin en düşük puanı (3,90). Artış var (+0,12) ama destek planı netleşmeli." },
      {
        title: "Başarıyı görünür kılın",
        body: "Problem çözmedeki artışı ekip toplantısında paylaşın; Zeynep Demir'in gelişimini takdir edin.",
      },
    ]);
  });

  it("Günlük: düşen sprint, son sırada", () => {
    const model = sampleSprintDetail("ornek-gunluk");
    expect(model?.delta).toBe(-0.1);
    expect(model?.insights[0]).toMatchObject({ kind: "trend-down", title: "Dört dönemdir düşüyor" });
    expect(model?.stats.rank).toEqual({ position: 4, total: 4, caption: "Birinci: 360 Değerlendirme 4,31" });
  });
});
