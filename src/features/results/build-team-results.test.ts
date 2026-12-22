import { describe, expect, it } from "vitest";

import { buildTeamResults } from "./build-team-results";
import type { ParticipantResultInsert } from "./result-rows";

const PERIOD_ID = "5eed3000-0000-4000-8000-0000000000a1";
const TEAM_ID = 7;

/** Birleşik satır: rater_type ve rater_id boş. */
function combined(
  participant: string,
  competency: string,
  avgScore: number | null,
  extra: Partial<ParticipantResultInsert> = {},
): ParticipantResultInsert {
  return {
    period_id: PERIOD_ID,
    participant_id: participant,
    competency_id: competency,
    rater_type: null,
    rater_id: null,
    avg_score: avgScore,
    rater_count: avgScore === null ? 0 : 3,
    hidden_by_threshold: false,
    ...extra,
  };
}

describe("buildTeamResults", () => {
  it("averages the combined rows per competency and fills the fixed columns", () => {
    const rows = buildTeamResults(
      [combined("p1", "c1", 4), combined("p2", "c1", 3), combined("p3", "c1", 5), combined("p1", "c2", 2), combined("p2", "c2", 3), combined("p3", "c2", 3)],
      PERIOD_ID,
      TEAM_ID,
    );

    expect(rows).toEqual([
      { period_id: PERIOD_ID, team_id: TEAM_ID, competency_id: "c1", avg_score: 4, rater_count: 3, self_avg: null, others_avg: null },
      { period_id: PERIOD_ID, team_id: TEAM_ID, competency_id: "c2", avg_score: 2.67, rater_count: 3, self_avg: null, others_avg: null },
    ]);
  });

  it("rounds the average to two decimals", () => {
    const [row] = buildTeamResults(
      [combined("p1", "c1", 4.11), combined("p2", "c1", 4.12), combined("p3", "c1", 4.12)],
      PERIOD_ID,
      TEAM_ID,
    );

    expect(row.avg_score).toBe(4.12);
  });

  it("leaves empty results out instead of counting them as zero", () => {
    const rows = buildTeamResults(
      [combined("p1", "c1", 4), combined("p2", "c1", 4), combined("p3", "c1", 4), combined("p4", "c1", null)],
      PERIOD_ID,
      TEAM_ID,
    );

    expect(rows).toEqual([expect.objectContaining({ competency_id: "c1", avg_score: 4, rater_count: 3 })]);
  });

  it("counts an old row marked hidden_by_threshold when it has a score (flag no longer read)", () => {
    // Eski dönemlerde yazılmış hidden_by_threshold = true satırı artık ortalamaya girer.
    const rows = buildTeamResults(
      [combined("p1", "c1", 4), combined("p2", "c1", 4), combined("p3", "c1", 1, { hidden_by_threshold: true })],
      PERIOD_ID,
      TEAM_ID,
    );

    expect(rows).toEqual([expect.objectContaining({ competency_id: "c1", avg_score: 3, rater_count: 3 })]);
  });

  it("ignores per-relation and per-rater rows", () => {
    const rows = buildTeamResults(
      [
        combined("p1", "c1", 4),
        combined("p2", "c1", 4),
        combined("p3", "c1", 4),
        combined("p1", "c1", 1, { rater_type: "teammate" }),
        combined("p1", "c1", 1, { rater_type: "mentor", rater_id: "m1" }),
        combined("p1", null as unknown as string, 1),
      ],
      PERIOD_ID,
      TEAM_ID,
    );

    expect(rows).toEqual([expect.objectContaining({ avg_score: 4, rater_count: 3 })]);
  });

  // PO, 22 Aralık 2026: ekipte en az 3 katılımcı şartı kalktı.
  it("writes a team row for one and two participants too", () => {
    expect(buildTeamResults([combined("p1", "c1", 4)], PERIOD_ID, TEAM_ID)).toEqual([
      { period_id: PERIOD_ID, team_id: TEAM_ID, competency_id: "c1", avg_score: 4, rater_count: 1, self_avg: null, others_avg: null },
    ]);

    const two = [combined("p1", "c1", 4), combined("p2", "c1", 5)];
    expect(buildTeamResults(two, PERIOD_ID, TEAM_ID)).toEqual([
      expect.objectContaining({ avg_score: 4.5, rater_count: 2 }),
    ]);

    // Üçüncü katılımcının sonucu boşsa sayı 2 kalır, sıfır sayılmaz.
    expect(buildTeamResults([...two, combined("p3", "c1", null)], PERIOD_ID, TEAM_ID)).toEqual([
      expect.objectContaining({ avg_score: 4.5, rater_count: 2 }),
    ]);
  });

  it("writes no row for a competency where no participant has a score", () => {
    expect(buildTeamResults([combined("p1", "c1", null), combined("p2", "c1", null)], PERIOD_ID, TEAM_ID)).toEqual([]);
  });

  it("decides each competency on its own", () => {
    const rows = buildTeamResults(
      [combined("p1", "c1", 4), combined("p2", "c1", 4), combined("p3", "c1", 4), combined("p1", "c2", 5), combined("p2", "c2", null)],
      PERIOD_ID,
      TEAM_ID,
    );

    expect(rows.map((r) => [r.competency_id, r.avg_score, r.rater_count])).toEqual([
      ["c1", 4, 3],
      ["c2", 5, 1],
    ]);
  });

  it("writes nothing when the period has no team", () => {
    const rows = [combined("p1", "c1", 4), combined("p2", "c1", 4), combined("p3", "c1", 4)];

    expect(buildTeamResults(rows, PERIOD_ID, null)).toEqual([]);
    expect(buildTeamResults(rows, PERIOD_ID, undefined)).toEqual([]);
  });
});
