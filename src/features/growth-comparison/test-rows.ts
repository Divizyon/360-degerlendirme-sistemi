// Shared sample rows for the growth comparison tests (invented people and scores).
import type { GrowthRows } from "./dataset";

export const ADA = "00000000-0000-4000-8000-00000000000a";
export const BORA = "00000000-0000-4000-8000-00000000000b";
export const CEM = "00000000-0000-4000-8000-00000000000c";
export const DILA = "00000000-0000-4000-8000-00000000000d";

type Score = [periodId: string, participantId: string, score: number];

/** Two terms, four sprints, two squads. Sprint ids and names are out of date order on purpose. */
export function sampleRows(overrides: Partial<GrowthRows> = {}): GrowthRows {
  const scores: Score[] = [
    ["s1-t1", ADA, 2],
    ["s1-t1", BORA, 3],
    ["s2-t1", ADA, 3],
    ["s2-t1", BORA, 3.05],
    ["s2-t2", CEM, 4],
    ["s3-t1", ADA, 3.5],
    ["s3-t1", BORA, 2.5],
    ["s3-t2", CEM, 4.2],
    ["s3-t2", DILA, 3],
  ];
  const totals = new Map<string, number[]>();
  for (const [periodId, , score] of scores) totals.set(periodId, [...(totals.get(periodId) ?? []), score]);
  return {
    iterations: [
      { id: 20, name: "Güz", startsOn: "2026-09-01", endsOn: "2026-12-31" },
      { id: 10, name: "Bahar", startsOn: "2026-03-01", endsOn: "2026-06-30" },
      { id: 30, name: "Gelecek", startsOn: "2027-03-01", endsOn: "2027-06-30" },
    ],
    sprints: [
      { id: 9, name: "SPR-2", iterationId: 20, startsOn: "2026-10-01" }, // s2
      { id: 4, name: "SPR-10", iterationId: 20, startsOn: "2026-11-01" }, // s3
      { id: 7, name: "SPR-1", iterationId: 10, startsOn: "2026-03-01" }, // s1
      { id: 5, name: "Yayımsız", iterationId: 20, startsOn: "2026-12-01" },
    ],
    teams: [
      { id: 2, name: "Çınar" },
      { id: 1, name: "Ardıç" },
    ],
    people: [
      { id: CEM, name: "Cem" },
      { id: ADA, name: "Ada" },
      { id: BORA, name: "Bora" },
      { id: DILA, name: "Dila" },
    ],
    periods: [
      { id: "s1-t1", sprintId: 7, teamId: 1 },
      { id: "s2-t1", sprintId: 9, teamId: 1 },
      { id: "s2-t2", sprintId: 9, teamId: 2 },
      { id: "s3-t1", sprintId: 4, teamId: 1 },
      { id: "s3-t2", sprintId: 4, teamId: 2 },
    ],
    periodTotals: [...totals].map(([periodId, values]) => ({
      periodId,
      totalScore: values.reduce((a, b) => a + b, 0),
      scoredCount: values.length,
    })),
    overallScores: scores.map(([periodId, participantId, score]) => ({ periodId, participantId, score })),
    hiddenPeers: [],
    ...overrides,
  };
}
