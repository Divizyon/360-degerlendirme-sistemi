// Örnek özet (086): yayımlanmış sonuç yokken gösterilen modelin tutarlılığı. Gerçek kişi ya da sprint yok.
import { describe, expect, it } from "vitest";

import { formatScore, formatSignedDelta, scoreDelta } from "./results-overview";
import { SAMPLE_RESULTS_SUMMARY as sample } from "./sample-overview";

describe("SAMPLE_RESULTS_SUMMARY", () => {
  it("average, previous period, participation and counts match the design", () => {
    expect(sample.average).toBe(4.15);
    expect(sample.previousAverage).toBe(4.08);
    expect(sample.averageDelta).toBe(0.07);
    expect(sample.averageDelta).toBe(scoreDelta(sample.average, sample.previousAverage));
    expect(sample.previousLabel).toBe("Kasım");
    expect(sample.previousCaption).toBe("Kasım'da 4,08");
    expect(sample.participation).toEqual({ percent: 88, submitted: 98, expected: 112 });
    expect(sample.sprintCount).toBe(4);
    expect(sample.peopleCount).toBe(23);
    expect(sample.periods.map((period) => period.name)).toEqual(["Aralık 2026", "Kasım 2026", "Ekim 2026", "Eylül 2026"]);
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
      ["360 Programı", 6, "+0,11", "up"],
      ["İzleme", 5, "+0,05", "up"],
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
      ["360 Programı", 6, "4,31", 92, "24/26"],
      ["İzleme", 5, "4,08", 85, "17/20"],
      ["Marketplace", 8, "4,19", 88, "46/52"],
      ["Günlük", 4, "3,94", 79, "11/14"],
    ]);
    for (const card of sample.cards) {
      const column = sample.columns.find((item) => item.sprintId === card.sprintId);
      expect(card.delta).toBe(column?.delta);
    }
  });

  it("does not point at real sprints or periods", () => {
    for (const column of [...sample.columns, ...sample.cards]) {
      expect(column.href).toBeNull();
      expect(column.sprintId).toBeLessThan(0);
    }
    expect(sample.iterationId).toBeLessThan(0);
    expect(sample.periods.every((period) => period.iterationId < 0)).toBe(true);
  });
});
