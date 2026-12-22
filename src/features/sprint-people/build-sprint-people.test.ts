import { describe, expect, it } from "vitest";

import { baseTeamName, buildSprintPeople, filterAndSortPeople, UNKNOWN_PERSON } from "./build-sprint-people";

const periods = [
  { periodId: "p1", teamName: "Çınar" },
  { periodId: "p2", teamName: "Çınar · 2. değerlendirme" },
];

describe("buildSprintPeople", () => {
  const people = buildSprintPeople({
    periods,
    participants: [
      { period_id: "p1", participant_id: "a", removed_at: null },
      { period_id: "p2", participant_id: "a", removed_at: null },
      { period_id: "p1", participant_id: "b", removed_at: null },
      { period_id: "p1", participant_id: "c", removed_at: "2026-12-01" },
      { period_id: "x", participant_id: "d", removed_at: null },
    ],
    users: [
      { id: "a", name: "Ayşe", surname: "Kurt" },
      { id: "b", name: null, surname: null },
    ],
    typeScores: [
      { period_id: "p1", participant_id: "a", evaluation_type: null, score: 4 },
      { period_id: "p2", participant_id: "a", evaluation_type: null, score: 3 },
      { period_id: "p1", participant_id: "a", evaluation_type: "self", score: 1 },
    ],
    assignments: [
      { period_id: "p1", rater_id: "a", status: "completed", removed_at: null },
      { period_id: "p2", rater_id: "a", status: "pending", removed_at: null },
      { period_id: "p1", rater_id: "a", status: "completed", removed_at: "2026-12-02" },
      { period_id: "p1", rater_id: "b", status: "draft", removed_at: null },
    ],
    // Seviye kayıtlı level_id'den değil, sprint genel puanından (iteration_levels aralığı).
    levels: [
      { label: "Gelişiyor", minScore: 1, maxScore: 3.49 },
      { label: "Usta", minScore: 3.5, maxScore: 5 },
    ],
  });

  it("yalnız sprintin dönemlerindeki, kaldırılmamış katılımcıları alır", () => {
    expect(people.map((p) => p.participantId).sort()).toEqual(["a", "b"]);
  });

  it("genel puanların ortalamasını, görev sayılarını ve sprint genel puanının program seviyesini (iteration_levels) verir", () => {
    const a = people.find((p) => p.participantId === "a");
    expect(a).toMatchObject({ name: "Ayşe Kurt", score: 3.5, completedTasks: 1, totalTasks: 2, levelLabel: "Usta", levelRank: { rank: 2, total: 2 } });
    expect(a?.teamNames).toEqual(["Çınar"]);
  });

  it("puan yoksa puan ve seviye null, ad yoksa yedek ad", () => {
    const b = people.find((p) => p.participantId === "b");
    expect(b).toMatchObject({ name: UNKNOWN_PERSON, score: null, completedTasks: 0, totalTasks: 1, levelLabel: null, levelRank: null });
  });

  it("arar ve puana göre sıralar; puansız sona", () => {
    expect(filterAndSortPeople(people, "ayşe", "name").map((p) => p.participantId)).toEqual(["a"]);
    expect(filterAndSortPeople(people, "çınar", "score").map((p) => p.participantId)).toEqual(["a", "b"]);
  });
});

describe("yardımcılar", () => {
  it("ekip adından değerlendirme sırasını atar", () => {
    expect(baseTeamName("Çınar · 2. değerlendirme")).toBe("Çınar");
    expect(baseTeamName("Çınar")).toBe("Çınar");
  });
});

describe("seviye listesi", () => {
  it("liste okunamazsa seviye boş kalır", () => {
    const [a] = buildSprintPeople({
      periods,
      participants: [{ period_id: "p1", participant_id: "a", removed_at: null }],
      users: [],
      typeScores: [{ period_id: "p1", participant_id: "a", evaluation_type: null, score: 4 }],
      assignments: [],
      levels: null,
    });
    expect(a).toMatchObject({ score: 4, levelLabel: null, levelRank: null });
  });
});
