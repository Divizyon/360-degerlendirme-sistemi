// Ekip kartının önceki dönem tabanı: a/b/c kuralı (Tech Lead ve PO kararı, 23 Aralık). Sahte veri; gerçek kişi yok.
import { describe, expect, it } from "vitest";

import { membersAverage, resolveTeamBaseline } from "./team-baseline";

describe("membersAverage", () => {
  it("averages per person first, then across people; only members and valid scores count", () => {
    const scores = [
      // u1'in iki satırı: önce kendi ortalaması (4,5), sonra kişilerin ortalaması.
      { participantId: "u1", score: 4.4 },
      { participantId: "u1", score: 4.6 },
      { participantId: "u2", score: 4.0 },
      { participantId: "u2", score: null },
      // Üye değil: girmez.
      { participantId: "u9", score: 1 },
      { participantId: "u3", score: Number.NaN },
    ];
    expect(membersAverage(["u1", "u2", "u3"], scores)).toBeCloseTo(4.25);
    // Satır ortalaması olsaydı (4,4 + 4,6 + 4,0) ÷ 3 = 4,33 olurdu.
    expect(membersAverage(["u1", "u2"], scores)).not.toBeCloseTo(4.33);
  });

  it("is null without members or without any valid score", () => {
    expect(membersAverage([], [{ participantId: "u1", score: 4 }])).toBeNull();
    expect(membersAverage(["u1"], [{ participantId: "u1", score: null }])).toBeNull();
    expect(membersAverage(new Set(["u1"]), [])).toBeNull();
  });
});

describe("resolveTeamBaseline", () => {
  const memberScores = [
    { participantId: "u1", score: 4.0 },
    { participantId: "u2", score: 4.1 },
  ];

  it("a) the same team's score in that period wins, even when members have scores", () => {
    expect(resolveTeamBaseline({ teamScore: 4.08, memberIds: ["u1", "u2"], memberScores })).toEqual({
      value: 4.08,
      source: "team",
    });
    // 0 da geçerli bir puandır.
    expect(resolveTeamBaseline({ teamScore: 0, memberIds: [], memberScores: [] })).toEqual({ value: 0, source: "team" });
  });

  it("b) without a team score: the members' average in that period", () => {
    const baseline = resolveTeamBaseline({ teamScore: null, memberIds: ["u1", "u2"], memberScores });
    expect(baseline?.source).toBe("members");
    expect(baseline?.value).toBeCloseTo(4.05);
    expect(resolveTeamBaseline({ teamScore: undefined, memberIds: ["u2"], memberScores })).toEqual({
      value: 4.1,
      source: "members",
    });
    expect(resolveTeamBaseline({ teamScore: Number.NaN, memberIds: ["u1"], memberScores })?.source).toBe("members");
  });

  it("c) neither: null (new team)", () => {
    expect(resolveTeamBaseline({ teamScore: null, memberIds: ["u7"], memberScores })).toBeNull();
    expect(resolveTeamBaseline({ teamScore: null, memberIds: [], memberScores })).toBeNull();
  });
});
