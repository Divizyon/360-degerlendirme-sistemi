import { describe, expect, it } from "vitest";

import { buildMemberRow, countMemberGapLabels, type MemberResultRow, type MemberScoreRow } from "./member-rows";

const names = new Map([
  ["c1", "İletişim"],
  ["c2", "Çözüm odaklılık"],
]);

const scores = (peer: number | null, hidden = false, overall: number | null = 3.6): MemberScoreRow[] => [
  { evaluation_type: null, score: hidden ? null : overall, hidden },
  { evaluation_type: "self", score: 4.6, hidden: false },
  { evaluation_type: "teammate", score: hidden ? null : peer, hidden },
  { evaluation_type: "mentor", score: 3.4, hidden: false },
];

const results = (peerHidden = false): MemberResultRow[] => [
  { competency_id: "c1", rater_type: "self", avg_score: 4.5, rater_count: 1, hidden_by_threshold: false },
  { competency_id: "c1", rater_type: "teammate", avg_score: peerHidden ? null : 3.2, rater_count: peerHidden ? 2 : 4, hidden_by_threshold: peerHidden },
  { competency_id: "c1", rater_type: "mentor", avg_score: 3.3, rater_count: 1, hidden_by_threshold: false },
  { competency_id: "c2", rater_type: "self", avg_score: 4.7, rater_count: 1, hidden_by_threshold: false },
];

describe("buildMemberRow", () => {
  it("builds the row: overall, types, peer count, self-gap and competencies by name", () => {
    const row = buildMemberRow({ id: "u1", name: "Ada" }, scores(3.4), results(), names);
    expect(row.overall).toBe(3.6);
    expect(row.peer).toEqual({ status: "scored", score: 3.4, raterCount: 4 });
    // 4,6 − ortalama(3,4; 3,4) = 1,2 → kör nokta
    expect(row.selfGap).toMatchObject({ gap: 1.2, label: "blindSpot" });
    expect(row.competencies.map((c) => c.name)).toEqual(["Çözüm odaklılık", "İletişim"]);
    expect(row.competencies[1]).toMatchObject({ self: 4.5, teammate: 3.2, mentor: 3.3 });
  });

  it("hides peer, overall and self-gap together when peer is below the threshold (AGENTS.md §6)", () => {
    const row = buildMemberRow({ id: "u1", name: "Ada" }, scores(3.4, true), results(true), names);
    expect(row.peer).toEqual({ status: "hidden" });
    expect(row.overall).toBeNull();
    expect(row.selfGap).toBeNull();
    expect(row.competencies.every((c) => c.teammate === null)).toBe(true);
    // Öz ve mentor yine görünür.
    expect(row.self).toBe(4.6);
    expect(row.mentor).toBe(3.4);
  });

  it("treats a peer score with fewer than 3 raters as hidden, even if a score came through", () => {
    const thin = results().map((r) => (r.rater_type === "teammate" ? { ...r, rater_count: 2 } : r));
    const row = buildMemberRow({ id: "u1", name: "Ada" }, scores(3.4), thin, names);
    expect(row.peer).toEqual({ status: "hidden" });
    expect(row.overall).toBeNull();
  });

  it("shows no peer and no number for missing scores (never 0)", () => {
    const row = buildMemberRow({ id: "u1", name: "Ada" }, [], [], names);
    expect(row).toMatchObject({ overall: null, self: null, mentor: null, peer: { status: "none" }, selfGap: null });
  });
});

describe("countMemberGapLabels", () => {
  it("counts members, not competencies", () => {
    const blind = buildMemberRow({ id: "u1", name: "Ada" }, scores(3.4), results(), names);
    const aligned = buildMemberRow({ id: "u2", name: "Can" }, scores(4.4), results(), names);
    expect(countMemberGapLabels([blind, aligned])).toEqual({ blindSpot: 1, hiddenStrength: 0 });
    expect(countMemberGapLabels([])).toBeNull();
  });
});
