// Örnek özet (086): yayımlanmış sonuç yokken gösterilen modelin tutarlılığı. Gerçek kişi ya da sprint yok.
import { describe, expect, it } from "vitest";

import { formatScore, formatSignedDelta, scoreDelta } from "./results-overview";
import { SAMPLE_RESULTS_SUMMARY as sample, sampleResultsSummary } from "./sample-overview";

describe("SAMPLE_RESULTS_SUMMARY", () => {
  it("average, previous period, participation and counts match the design", () => {
    expect(sample.average).toBe(4.15);
    expect(sample.previousAverage).toBe(4.08);
    expect(sample.averageDelta).toBe(0.07);
    expect(sample.averageDelta).toBe(scoreDelta(sample.average, sample.previousAverage));
    expect(sample.previousCaption).toBe("Kasım'da 4,08");
    expect(sample.participation).toEqual({ percent: 88, submitted: 98, expected: 112 });
    expect(sample.sprintCount).toBe(4);
    expect(sample.peopleCount).toBe(23);
  });

  it("headline and subtitle come from the columns", () => {
    expect(sample.headline).toBe("Üç sprint yükseldi, Günlük geriledi");
    expect(sample.subtitle).toBe(
      "Sprintlerin genel puanı, Kasım'a göre Aralık'taki değişim. Ayrıntı için sprinte tıklayın.",
    );
  });

  it("columns are ordered by change, each delta is last − previous point", () => {
    expect(
      sample.columns.map((column) => [column.name, column.people, formatSignedDelta(column.delta ?? 0), column.trend]),
    ).toEqual([
      ["Marketplace", 8, "+0,14", "up"],
      ["360 Değerlendirme", 6, "+0,11", "up"],
      ["Program İzleme", 5, "+0,05", "up"],
      ["Günlük", 4, "\u22120,10", "down"],
    ]);
    for (const column of sample.columns) {
      expect(column.points.map((point) => point.label)).toEqual(["Eyl", "Eki", "Kas", "Ara"]);
      expect(column.previousIndex).toBe(2);
      const values = column.points.map((point) => point.value ?? Number.NaN);
      expect(column.score).toBe(values[3]);
      expect(column.delta).toBe(scoreDelta(values[3], values[2]));
    }
    expect(sample.columns.map((column) => formatScore(column.score ?? 0))).toEqual(["4,19", "4,31", "4,08", "3,94"]);
  });

  it("score cards: natural sprint order with score, people and participation", () => {
    expect(
      sample.cards.map((card) => [
        card.name,
        card.people,
        formatScore(card.score ?? 0),
        card.participation.percent,
        `${card.participation.submitted}/${card.participation.expected}`,
      ]),
    ).toEqual([
      ["360 Değerlendirme", 6, "4,31", 92, "24/26"],
      ["Marketplace", 8, "4,19", 88, "46/52"],
      ["Program İzleme", 5, "4,08", 85, "17/20"],
      ["Günlük", 4, "3,94", 79, "11/14"],
    ]);
    for (const card of sample.cards) {
      const column = sample.columns.find((item) => item.sprintId === card.sprintId);
      expect(card.delta).toBe(column?.delta);
    }
  });

  it("competency change table: 6 competencies, the designed changes and summaries; header equals the cards", () => {
    const table = sample.competencyChanges;
    expect(table).not.toBeNull();
    if (table === null) return;
    expect(table.sprints.map((sprint) => sprint.name)).toEqual(["360 Değerlendirme", "Marketplace", "Program İzleme", "Günlük"]);
    expect(table.rows.map((row) => [row.name, ...row.changes.map((change) => formatSignedDelta(change ?? Number.NaN))])).toEqual([
      ["Problem çözme", "+0,22", "+0,25", "+0,10", "+0,05"],
      ["İletişim", "+0,20", "+0,22", "+0,05", "\u22120,10"],
      ["Takım çalışması", "+0,15", "+0,18", "+0,08", "\u22120,05"],
      ["Sorumluluk alma", "+0,10", "+0,09", "+0,12", "\u22120,15"],
      ["Teknik yetkinlik", "+0,05", "+0,08", "\u22120,02", "\u22120,04"],
      ["Geri bildirime açıklık", "\u22120,05", "+0,02", "\u22120,04", "\u22120,31"],
    ]);
    expect(table.sprints.map((sprint) => sprint.summary)).toEqual([
      "5 arttı, 1 azaldı",
      "6 yetkinlik arttı",
      "4 arttı, 2 azaldı",
      "1 arttı, 5 azaldı",
    ]);
    expect(table.maxChange).toBe(0.31);
    expect(table.sprints.map((sprint) => [formatScore(sprint.score ?? 0), sprint.previousCaption, sprint.falling])).toEqual([
      ["4,31", "Kasım'da 4,20", false],
      ["4,19", "Kasım'da 4,05", false],
      ["4,08", "Kasım'da 4,03", false],
      ["3,94", "Kasım'da 4,04", true],
    ]);
    sample.cards.forEach((card, index) => {
      expect(table.sprints[index].sprintId).toBe(card.sprintId);
      expect(table.sprints[index].score).toBe(card.score);
      expect(table.sprints[index].delta).toBe(card.delta);
    });
  });

  it("uses no real ids", () => {
    for (const column of [...sample.columns, ...sample.cards]) expect(column.sprintId).toBeLessThan(0);
  });
});

describe("örnek veride bağlantılar (088)", () => {
  const detail = (slug: string) => `/sonuclar/ekipler/sprint/ornek-${slug}`;

  it("bütün sütun ve kartlar örnek sprint detayına gider", () => {
    expect(sample.cards.map((card) => card.href)).toEqual([
      detail("360-degerlendirme"),
      detail("marketplace"),
      detail("program-izleme"),
      detail("gunluk"),
    ]);
    for (const column of sample.columns) {
      expect(column.href).toBe(sample.cards.find((card) => card.sprintId === column.sprintId)?.href);
    }
  });

  it("kapsamdaki gerçek sprintler ve rol bağlantıyı değiştirmez", () => {
    const sprints = [
      { id: 41, name: "Marketplace", iterationId: 9 },
      { id: 40, name: "360 Değerlendirme", iterationId: 9 },
    ];
    const linked = sampleResultsSummary(sprints, { canOpenSprintPage: true });
    expect(linked).toEqual(sample);
    expect(sampleResultsSummary()).toEqual(sample);
  });
});
