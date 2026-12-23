// Ekip tabanı (a/b/c) kenar durumları. Sahte veri; gerçek kişi yok.
import { describe, expect, it } from "vitest";

import { membersAverage, resolveTeamBaseline } from "./team-baseline";

describe("membersAverage: kenar durumları", () => {
  it("5 kişilik ekipte yalnız 3 kişinin puanı varsa ortalama o 3 kişiden alınır (eksikler 0 sayılmaz)", () => {
    const scores = [
      { participantId: "u1", score: 4 },
      { participantId: "u2", score: 4.5 },
      { participantId: "u3", score: 3.5 },
    ];
    expect(membersAverage(["u1", "u2", "u3", "u4", "u5"], scores)).toBeCloseTo(4);
  });

  it("aynı kişi üye listesinde iki kez geçse de bir kez sayılır", () => {
    const scores = [
      { participantId: "u1", score: 4 },
      { participantId: "u2", score: 3 },
    ];
    expect(membersAverage(["u1", "u1", "u2"], scores)).toBeCloseTo(3.5);
  });

  it("0 geçerli bir puandır; Infinity ve NaN sayılmaz", () => {
    const scores = [
      { participantId: "u1", score: 0 },
      { participantId: "u2", score: 4 },
      { participantId: "u3", score: Number.POSITIVE_INFINITY },
      { participantId: "u4", score: Number.NaN },
    ];
    expect(membersAverage(["u1", "u2", "u3", "u4"], scores)).toBe(2);
    expect(membersAverage(["u3", "u4"], scores)).toBeNull();
  });

  it("satırların sırası sonucu değiştirmez", () => {
    const scores = [
      { participantId: "u1", score: 4.4 },
      { participantId: "u2", score: 3 },
      { participantId: "u1", score: 4.6 },
    ];
    const forward = membersAverage(["u1", "u2"], scores);
    const backward = membersAverage(["u1", "u2"], scores.toReversed());
    expect(forward).toBeCloseTo(3.75);
    expect(backward).toBeCloseTo(forward ?? Number.NaN);
  });

  it("girdileri değiştirmez", () => {
    const scores = [{ participantId: "u1", score: 4 }];
    const ids = ["u1"];
    membersAverage(ids, scores);
    expect(scores).toEqual([{ participantId: "u1", score: 4 }]);
    expect(ids).toEqual(["u1"]);
  });
});

describe("resolveTeamBaseline: kenar durumları", () => {
  const memberScores = [
    { participantId: "u1", score: 4.2 },
    { participantId: "u2", score: 3.8 },
  ];

  it("ekip puanı Infinity ise (a) sayılmaz, üyelere (b) geçilir", () => {
    expect(
      resolveTeamBaseline({ teamScore: Number.POSITIVE_INFINITY, memberIds: ["u1", "u2"], memberScores }),
    ).toEqual({ value: 4, source: "members" });
  });

  it("ekip puanı yoksa ve üyelerin yalnız bir kısmının puanı varsa (b) o kişilerden alınır", () => {
    expect(resolveTeamBaseline({ teamScore: null, memberIds: ["u1", "u7", "u8"], memberScores })).toEqual({
      value: 4.2,
      source: "members",
    });
  });

  it("üyelerin puanı 0 ise taban 0'dır, 'Yeni ekip' (null) değildir", () => {
    expect(
      resolveTeamBaseline({ teamScore: null, memberIds: ["u1"], memberScores: [{ participantId: "u1", score: 0 }] }),
    ).toEqual({ value: 0, source: "members" });
  });

  it("ekip puanı NaN ve üyelerin puanı hep null ise (c) null döner", () => {
    expect(
      resolveTeamBaseline({
        teamScore: Number.NaN,
        memberIds: ["u1", "u2"],
        memberScores: [
          { participantId: "u1", score: null },
          { participantId: "u2", score: null },
        ],
      }),
    ).toBeNull();
  });

  it("üye listesi Set ya da tek seferlik bir iterator olarak da verilebilir", () => {
    function* ids() {
      yield "u1";
      yield "u2";
    }
    expect(resolveTeamBaseline({ teamScore: null, memberIds: ids(), memberScores })?.value).toBeCloseTo(4);
    expect(resolveTeamBaseline({ teamScore: null, memberIds: new Set(["u2"]), memberScores })?.value).toBeCloseTo(3.8);
  });

  it("taban değeri hiçbir zaman NaN ya da sonsuz değildir", () => {
    const cases = [
      { teamScore: null, memberIds: ["u1"], memberScores: [{ participantId: "u1", score: Number.NaN }] },
      { teamScore: undefined, memberIds: [], memberScores: [] },
      { teamScore: Number.NEGATIVE_INFINITY, memberIds: ["u2"], memberScores },
    ];
    for (const input of cases) {
      const baseline = resolveTeamBaseline(input);
      if (baseline !== null) expect(Number.isFinite(baseline.value)).toBe(true);
    }
  });
});
