import { describe, expect, it } from "vitest";

import { blockedMessage } from "./blocked";
import { buildComparison } from "./comparison";
import { buildGrowthDataset } from "./dataset";
import type { GrowthOptions } from "./load-growth-comparison";
import { personHrefs } from "./person-links";
import { quickPicks } from "./quick-picks";
import { matchesName } from "./search";
import type { Selection } from "./selection";
import { scorePercent } from "./side-style";
import { describeComparison } from "./summary";
import { layoutSwarm } from "./swarm";
import { ADA, BORA, CEM, DILA, sampleRows } from "./test-rows";

const OPTIONS: GrowthOptions = {
  iterations: [
    { id: 10, name: "Bahar" },
    { id: 20, name: "Güz" },
  ],
  sprints: [
    { id: 7, name: "SPR-1", iterationId: 10, iterationName: "Bahar" },
    { id: 9, name: "SPR-2", iterationId: 20, iterationName: "Güz" },
    { id: 4, name: "SPR-10", iterationId: 20, iterationName: "Güz" },
  ],
  teams: [
    { id: 1, name: "Ardıç" },
    { id: 2, name: "Çınar" },
  ],
  people: [
    { id: ADA, name: "Ada", sprintIds: [7, 9, 4] },
    { id: BORA, name: "Bora", sprintIds: [7, 9, 4] },
    { id: CEM, name: "Cem", sprintIds: [9, 4] },
    { id: DILA, name: "Dila", sprintIds: [4] },
  ],
};
const dataset = buildGrowthDataset(sampleRows());
const EMPTY = { competencyScores: [], typeScores: [], competencies: [] };
const sprint = (a: number, b: number): Selection => ({
  kind: "sprint",
  first: { kind: "sprint", sprintId: a, teamId: null },
  second: { kind: "sprint", sprintId: b, teamId: null },
});

describe("layoutSwarm", () => {
  const size = { width: 740, padding: 30, radius: 7, maxSpread: 200 };

  it("never overlaps two dots, even with many equal changes", () => {
    const items = Array.from({ length: 60 }, (_, i) => ({ delta: (i % 7) / 100 }));
    const { dots } = layoutSwarm(items, size);
    expect(dots).toHaveLength(60);
    for (const [i, a] of dots.entries()) {
      for (const b of dots.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(14);
    }
  });

  it("stays low when everybody has the same change", () => {
    const layout = layoutSwarm(Array.from({ length: 50 }, () => ({ delta: 0.2 })), { ...size, maxSpread: 84 });
    expect(layout.spread).toBeLessThanOrEqual(84);
    expect(layout.radius).toBeLessThan(size.radius);
    expect(layout.dots).toHaveLength(50);
    for (const [i, a] of layout.dots.entries()) {
      for (const b of layout.dots.slice(i + 1)) {
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(2 * layout.radius);
      }
    }
  });

  it("keeps zero on the axis and covers the largest change", () => {
    expect(layoutSwarm([{ delta: 0.7 }, { delta: 1.2 }], size)).toMatchObject({ min: -0.5, max: 1.5 });
    expect(layoutSwarm([], size)).toMatchObject({ min: -0.5, max: 0.5, spread: 0, ticks: [-0.5, 0, 0.5] });
  });
});

describe("matchesName", () => {
  it("follows Turkish letters", () => {
    expect(matchesName("İpek Işık", "ipek")).toBe(true);
    expect(matchesName("İpek Işık", " IŞIK ")).toBe(true);
    expect(matchesName("Yiğit", "yığ")).toBe(false);
  });
});

describe("scorePercent", () => {
  it("maps the 0–5 axis", () => {
    expect([0, 2.5, 5, 6].map(scorePercent)).toEqual([0, 50, 100, 100]);
  });
});

describe("describeComparison", () => {
  const base = buildComparison(sprint(9, 4), dataset, EMPTY);
  const withDeltas = (deltas: (number | null)[], extra = {}) =>
    describeComparison({
      ...base,
      ...extra,
      competencies: deltas.map((delta, i) => ({
        id: `${i}`,
        name: `Y${i + 1}`,
        first: { score: 3 },
        second: { score: 3 },
        delta,
      })),
    });

  it("names the biggest increase and the decrease for the same subject", () => {
    expect(withDeltas([0.6, 0.1, -0.2, null])).toBe("En çok artan: Y1 (+0,60). En çok düşen: Y3 (−0,20).");
    expect(withDeltas([0.6, 0.1])).toBe("En çok artan: Y1 (+0,60). En az artan: Y2 (+0,10).");
    expect(withDeltas([0, -0.3])).toBe("Hiçbir yetkinlik artmadı. En çok düşen: Y2 (−0,30).");
    expect(withDeltas([0, 0])).toBe("Yetkinlik puanları değişmedi.");
    expect(withDeltas([0.4])).toBe("En çok artan: Y1 (+0,40).");
  });

  it("does not call a difference between two people an increase", () => {
    expect(withDeltas([0.2, -0.9], { sameSubject: false })).toBe("En büyük fark Y2 yetkinliğinde: −0,90.");
  });

  it("explains an empty or identical comparison", () => {
    expect(withDeltas([null])).toBe("İki tarafta ortak puanı olan yetkinlik yok.");
    expect(withDeltas([0.2], { identical: true })).toContain("aynı seçim");
  });
});

describe("quickPicks", () => {
  it("offers the ready sprint choices", () => {
    expect(quickPicks(sprint(9, 4), OPTIONS).map((pick) => pick.label)).toEqual([
      "Son iki sprint",
      "İlk ve son sprint",
    ]);
  });

  it("keeps the chosen squads", () => {
    const side = (sprintId: number, teamId: number) => ({ kind: "sprint" as const, sprintId, teamId });
    const picks = quickPicks({ kind: "sprint", first: side(9, 1), second: side(9, 2) }, OPTIONS);
    expect(picks[1].selection).toMatchObject({ first: { sprintId: 7, teamId: 1 }, second: { sprintId: 4, teamId: 2 } });
  });

  it("leaves out what the results do not allow", () => {
    const two = { ...OPTIONS, sprints: OPTIONS.sprints.slice(0, 2) };
    expect(quickPicks(sprint(7, 9), two).map((pick) => pick.label)).toEqual(["Son iki sprint"]);
    expect(quickPicks(sprint(7, 7), { ...OPTIONS, sprints: OPTIONS.sprints.slice(0, 1) })).toEqual([]);
  });

  it("offers a second person who has a result in the same sprint", () => {
    const side = { kind: "katilimci" as const, participantId: DILA, sprintId: 4 };
    const picks = quickPicks({ kind: "katilimci", first: side, second: side }, OPTIONS);
    expect(picks).toHaveLength(1); // Dila has a single sprint
    expect(picks[0].selection).toMatchObject({ first: { participantId: DILA }, second: { participantId: ADA, sprintId: 4 } });
  });
});

describe("personHrefs", () => {
  it("opens the same two sprints for the person", () => {
    const hrefs = personHrefs(buildComparison(sprint(9, 4), dataset, EMPTY), OPTIONS);
    expect(hrefs[CEM]).toBe(`/karsilastirma/gelisim?tur=katilimci&a=9&akisi=${CEM}&b=4&bkisi=${CEM}`);
    expect(Object.keys(hrefs)).toHaveLength(3);
  });

  it("uses the person's last sprint of each term in a term comparison", () => {
    const terms: Selection = {
      kind: "donem",
      first: { kind: "donem", iterationId: 10 },
      second: { kind: "donem", iterationId: 20 },
    };
    const hrefs = personHrefs(buildComparison(terms, dataset, EMPTY), OPTIONS);
    expect(hrefs[ADA]).toContain(`a=7&akisi=${ADA}&b=4`);
    expect(hrefs[CEM]).toBeUndefined();
  });
});

describe("blockedMessage", () => {
  const message = (selection: Selection, options: GrowthOptions = OPTIONS) =>
    blockedMessage(buildComparison(selection, dataset, EMPTY), options);

  it("lets a real comparison through", () => {
    expect(message(sprint(9, 4))).toBeNull();
  });

  it("explains what is missing when only one sprint, term or result exists", () => {
    const oneSprint = { ...OPTIONS, sprints: OPTIONS.sprints.slice(0, 1) };
    expect(message(sprint(7, 7), oneSprint)?.title).toContain("ikinci bir sprint");
    const term = { kind: "donem" as const, iterationId: 20 };
    const terms: Selection = { kind: "donem", first: term, second: term };
    expect(message(terms, { ...OPTIONS, iterations: OPTIONS.iterations.slice(1) })).toMatchObject({
      title: "Karşılaştırmak için ikinci bir dönem gerekiyor",
      action: { href: "/karsilastirma/gelisim?tur=sprint" },
    });
    const dila = { kind: "katilimci" as const, participantId: DILA, sprintId: 4 };
    expect(message({ kind: "katilimci", first: dila, second: dila })?.title).toContain("tek sprint");
  });

  it("asks to change one side when the same choice was made twice", () => {
    expect(message(sprint(4, 4))?.title).toBe("İki tarafta da aynı seçim var");
  });

  it("names the side that has no score at all", () => {
    const rows = sampleRows();
    const noScores = buildGrowthDataset({
      ...rows,
      overallScores: rows.overallScores.filter((row) => !row.periodId.startsWith("s2")),
      periodTotals: rows.periodTotals.filter((row) => !row.periodId.startsWith("s2")),
    });
    const result = blockedMessage(buildComparison(sprint(9, 4), noScores, EMPTY), OPTIONS);
    expect(result?.title).toBe("Güz · SPR-2 · Tüm program: puan yok");
  });
});
