import { describe, expect, it } from "vitest";

import { buildTeamScores, type ParticipantResultRow } from "./team-scores";

function row(overrides: Partial<ParticipantResultRow>): ParticipantResultRow {
  return {
    periodId: "p1",
    participantId: "u1",
    competencyId: "c1",
    relation: "self",
    raterId: null,
    score: 4,
    raterCount: 1,
    hiddenByThreshold: false,
    ...overrides,
  };
}

const teams = [
  { periodId: "p1", teamId: 2, teamName: "Zeta" },
  { periodId: "p2", teamId: 1, teamName: "Alfa" },
];

function relationScore(
  result: ReturnType<typeof buildTeamScores>,
  periodId: string,
  competencyId: string,
  relation: string,
) {
  return result
    .find((t) => t.periodId === periodId)
    ?.competencies.find((c) => c.competencyId === competencyId)
    ?.relations.find((r) => r.relation === relation);
}

describe("buildTeamScores", () => {
  it("genel puanı dönemin kayıtlı sprint ortalamasından alır (AC3)", () => {
    const result = buildTeamScores({
      teams,
      periodAverages: [
        { periodId: "p1", averageScore: 3.75 },
        { periodId: "p2", averageScore: 4.1 },
      ],
      participantResults: [],
      competencies: [],
    });

    expect(result.map((t) => [t.teamName, t.overall])).toEqual([
      ["Alfa", 4.1],
      ["Zeta", 3.75],
    ]);
  });

  it("geçerli genel puan yoksa ya da sonuç satırı yoksa genel puan null olur, sıfır değil (AC5)", () => {
    const result = buildTeamScores({
      teams,
      periodAverages: [{ periodId: "p1", averageScore: null }],
      participantResults: [],
      competencies: [],
    });

    expect(result.every((t) => t.overall === null)).toBe(true);
  });

  it("yetkinlik puanı ilişki bazında katılımcı sonuçlarının ortalamasıdır (AC3)", () => {
    const result = buildTeamScores({
      teams,
      periodAverages: [],
      participantResults: [
        row({ participantId: "u1", relation: "self", score: 4 }),
        row({ participantId: "u2", relation: "self", score: 3 }),
        row({ participantId: "u1", relation: "mentor", score: 5 }),
      ],
      competencies: [{ id: "c1", name: "İletişim" }],
    });

    expect(relationScore(result, "p1", "c1", "self")).toEqual({
      relation: "self",
      score: 3.5,
      participantCount: 2,
    });
    expect(relationScore(result, "p1", "c1", "mentor")?.score).toBe(5);
    expect(result.find((t) => t.periodId === "p1")?.competencies[0]?.name).toBe("İletişim");
  });

  it("puanı olmayan ve eşik nedeniyle gizlenen sonuçları sıfır saymaz, ortalamaya katmaz (AC4)", () => {
    const result = buildTeamScores({
      teams,
      periodAverages: [],
      participantResults: [
        row({ participantId: "u1", relation: "teammate", score: 4, raterCount: 3 }),
        row({ participantId: "u2", relation: "teammate", score: 1, raterCount: 3, hiddenByThreshold: true }),
        row({ participantId: "u3", relation: "teammate", score: 2, raterCount: 2 }),
        row({ participantId: "u4", relation: "teammate", score: null, raterCount: 0 }),
      ],
      competencies: [{ id: "c1", name: "İletişim" }],
    });

    expect(relationScore(result, "p1", "c1", "teammate")).toEqual({
      relation: "teammate",
      score: 4,
      participantCount: 1,
    });
  });

  it("akran eşiği altındaki katılımcının yalnız akran puanı düşer; öz ve mentor puanları sayılır", () => {
    // Bilinçli yorum (PR'da belirtilir): genel puanda bu katılımcı sprint ortalamasına girmez
    // (period_results), yetkinlik tablosunda ise geçerli olan öz ve mentor puanları kullanılır.
    const result = buildTeamScores({
      teams,
      periodAverages: [],
      participantResults: [
        row({ participantId: "u1", relation: "teammate", score: 2, raterCount: 2, hiddenByThreshold: true }),
        row({ participantId: "u1", relation: "self", score: 5 }),
        row({ participantId: "u1", relation: "mentor", score: 4 }),
      ],
      competencies: [{ id: "c1", name: "İletişim" }],
    });

    expect(relationScore(result, "p1", "c1", "teammate")?.score).toBeNull();
    expect(relationScore(result, "p1", "c1", "self")?.score).toBe(5);
    expect(relationScore(result, "p1", "c1", "mentor")?.score).toBe(4);
  });

  it("hiç geçerli sonucu olmayan yetkinlik ekipte görünür ama puanı null olur (AC5)", () => {
    const result = buildTeamScores({
      teams,
      periodAverages: [],
      participantResults: [row({ relation: "teammate", score: 2, raterCount: 1, hiddenByThreshold: true })],
      competencies: [{ id: "c1", name: "İletişim" }],
    });

    const relations = result.find((t) => t.periodId === "p1")?.competencies[0]?.relations ?? [];
    expect(relations).toHaveLength(4);
    expect(relations.every((r) => r.score === null && r.participantCount === 0)).toBe(true);
  });

  it("değerlendirici bazındaki satırları ve yetkinliği boş satırları almaz", () => {
    const result = buildTeamScores({
      teams,
      periodAverages: [],
      participantResults: [
        row({ relation: "mentor", score: 4 }),
        row({ relation: "mentor", raterId: "m1", score: 1 }),
        row({ relation: "mentor", competencyId: null, score: 1 }),
        row({ relation: null, score: 1 }),
      ],
      competencies: [{ id: "c1", name: "İletişim" }],
    });

    const team = result.find((t) => t.periodId === "p1");
    expect(team?.competencies).toHaveLength(1);
    expect(relationScore(result, "p1", "c1", "mentor")?.score).toBe(4);
    expect(relationScore(result, "p1", "c1", "self")?.score).toBeNull();
  });

  it("puanları ekibin kendi dönemine göre ayırır", () => {
    const result = buildTeamScores({
      teams,
      periodAverages: [],
      participantResults: [row({ periodId: "p1", score: 2 }), row({ periodId: "p2", score: 5 })],
      competencies: [{ id: "c1", name: "İletişim" }],
    });

    expect(relationScore(result, "p1", "c1", "self")?.score).toBe(2);
    expect(relationScore(result, "p2", "c1", "self")?.score).toBe(5);
  });

  it("yetkinlikleri Türkçe ada göre sıralar; adı bilinmeyene yer tutucu yazar", () => {
    const result = buildTeamScores({
      teams: [teams[0]],
      periodAverages: [],
      participantResults: [
        row({ competencyId: "c2" }),
        row({ competencyId: "c1" }),
        row({ competencyId: "c3" }),
      ],
      competencies: [
        { id: "c1", name: "Çözüm" },
        { id: "c2", name: "Cesaret" },
      ],
    });

    expect(result[0]?.competencies.map((c) => c.name)).toEqual(["Adı bilinmeyen yetkinlik", "Cesaret", "Çözüm"]);
  });

  it("ignores combined competency rows (relation: null) in both averages and competency list", () => {
    const result = buildTeamScores({
      teams: [teams[0]],
      periodAverages: [],
      participantResults: [
        row({ competencyId: "c1", relation: "self", score: 4 }),
        row({ competencyId: "c1", relation: null, score: 2 }),
        row({ competencyId: "c-combined-only", relation: null, score: 3.5 }),
      ],
      competencies: [
        { id: "c1", name: "İletişim" },
        { id: "c-combined-only", name: "Sadece Birleşik" },
      ],
    });

    expect(result[0]?.competencies.map((c) => c.competencyId)).toEqual(["c1"]);
    const selfCell = result[0]?.competencies[0]?.relations.find((r) => r.relation === "self");
    expect(selfCell).toEqual({ relation: "self", score: 4, participantCount: 1 });
  });
});
