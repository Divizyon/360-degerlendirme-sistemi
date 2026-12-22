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

/** peerEmpty: veritabanı akran puanını boş döndürdü (puan yok). */
const results = (peerEmpty = false, peerCount = 4): MemberResultRow[] => [
  { competency_id: "c1", rater_type: "self", avg_score: 4.5, rater_count: 1 },
  { competency_id: "c1", rater_type: "teammate", avg_score: peerEmpty ? null : 3.2, rater_count: peerEmpty ? 0 : peerCount },
  { competency_id: "c1", rater_type: "mentor", avg_score: 3.3, rater_count: 1 },
  { competency_id: "c2", rater_type: "self", avg_score: 4.7, rater_count: 1 },
];

describe("buildMemberRow – period weights (REV23)", () => {
  const WEIGHTS = [
    { typeId: "self", weight: 20 },
    { typeId: "teammate", weight: 20 },
    { typeId: "mentor", weight: 60 },
  ];

  it("uses the period weights for the self-gap and builds the breakdown", () => {
    const row = buildMemberRow({ id: "u1", name: "Ada" }, scores(4.4), results(), names, WEIGHTS);
    // 4,6 − (4,4×20 + 3,4×60)/80 = 4,6 − 3,65 = 0,95 (eşit ağırlıkta 0,7 olurdu)
    expect(row.selfGap?.gap).toBe(0.95);
    expect(row.weightBreakdown?.rows.filter((r) => r.kind === "included").map((r) => r.type)).toEqual([
      "self",
      "teammate",
      "mentor",
    ]);
    expect(row.weightBreakdown?.rows.find((r) => r.type === "technical")).toMatchObject({ kind: "excluded" });
  });

  it("never puts a number on a peer score the database returns as hidden and empty", () => {
    const row = buildMemberRow({ id: "u1", name: "Ada" }, scores(3.4, true), results(true), names, WEIGHTS);
    expect(row.weightBreakdown?.rows.find((r) => r.type === "teammate")).toMatchObject({ score: { status: "hidden" } });
    expect(row.weightBreakdown?.peerHidden).toBe(true);
  });

  it("falls back to equal weights and no breakdown when the weights cannot be read", () => {
    const row = buildMemberRow({ id: "u1", name: "Ada" }, scores(3.4), results(), names, null);
    expect(row.selfGap).toMatchObject({ gap: 1.2 });
    expect(row.weightBreakdown).toBeNull();
  });
});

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

  // PO, 22 Aralık 2026: değerlendirici sayısı şartı yok; "Gizli" akran durumu kaldırıldı.
  it.each([1, 2])("shows peer, overall, self-gap and competency peer scores with %s peer(s)", (peerCount) => {
    const row = buildMemberRow({ id: "u1", name: "Ada" }, scores(3.4), results(false, peerCount), names);
    expect(row.peer).toEqual({ status: "scored", score: 3.4, raterCount: peerCount });
    expect(row.overall).toBe(3.6);
    expect(row.selfGap).toMatchObject({ gap: 1.2, label: "blindSpot" });
    expect(row.competencies.find((c) => c.id === "c1")).toMatchObject({ teammate: 3.2 });
  });

  it("shows '—' (none) for a peer score the database returns empty, keeps self and mentor, never 0", () => {
    const row = buildMemberRow({ id: "u1", name: "Ada" }, scores(3.4, true), results(true), names);
    expect(row.peer).toEqual({ status: "none" });
    expect(row.overall).toBeNull();
    expect(row.competencies.every((c) => c.teammate === null)).toBe(true);
    expect(row.self).toBe(4.6);
    expect(row.mentor).toBe(3.4);
    // Akran puanı yoksa öz farkı mentorla hesaplanır: 4,6 − 3,4 = 1,2
    expect(row.selfGap).toMatchObject({ gap: 1.2 });
  });

  it("has no 'hidden' peer status any more", () => {
    const rows = [
      buildMemberRow({ id: "u1", name: "Ada" }, scores(3.4), results(false, 1), names),
      buildMemberRow({ id: "u2", name: "Can" }, scores(3.4, true), results(true), names),
    ];
    expect(rows.map((r) => r.peer.status)).toEqual(["scored", "none"]);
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
