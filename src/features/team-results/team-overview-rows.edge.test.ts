// Ekip kartları (sprint + ekip) kenar durumları. Sahte veri; gerçek kişi ya da ekip yok.
import { describe, expect, it } from "vitest";

import { buildTeamOverviewRows } from "./team-overview-rows";

type Input = Parameters<typeof buildTeamOverviewRows>[0];

const teamNames = new Map([
  [10, "Çınar"],
  [20, "Meşe"],
  [30, "Ardıç"],
  [40, "Zeytin"],
  [50, "Kavak"],
]);

/** Gösterilen dönem 11 (Aralık), önceki dönem 10 (Kasım); varsayılan olarak boş. */
const input = (overrides: Partial<Input>): Input => ({
  iterationId: 11,
  periods: [{ iterationId: 10 }, { iterationId: 11 }],
  sprints: [],
  teamNames,
  allPeriods: [],
  totals: [],
  ...overrides,
});

describe("buildTeamOverviewRows: gruplama", () => {
  it("tek sprint, üç ekip: üç ayrı kart, hepsi aynı sprintte", () => {
    const rows = buildTeamOverviewRows(
      input({
        periods: [{ iterationId: 11 }],
        sprints: [{ id: 1, name: "Sprint A", iterationId: 11, startsOn: "2026-12-01" }],
        allPeriods: [
          { id: "p-10", sprintId: 1, teamId: 10 },
          { id: "p-20", sprintId: 1, teamId: 20 },
          { id: "p-30", sprintId: 1, teamId: 30 },
        ],
      }),
    );
    expect(rows.map((row) => [row.key, row.sprintId, row.teamName])).toEqual([
      ["1-30", 1, "Ardıç"],
      ["1-10", 1, "Çınar"],
      ["1-20", 1, "Meşe"],
    ]);
  });

  it("iki sprint (2 ve 3 ekip): her ekip yalnız kendi sprintinde, tekrar yok", () => {
    const rows = buildTeamOverviewRows(
      input({
        periods: [{ iterationId: 11 }],
        sprints: [
          { id: 2, name: "Sprint B", iterationId: 11, startsOn: "2026-12-15" },
          { id: 1, name: "Sprint A", iterationId: 11, startsOn: "2026-12-01" },
        ],
        allPeriods: [
          { id: "b-30", sprintId: 2, teamId: 30 },
          { id: "a-10", sprintId: 1, teamId: 10 },
          { id: "b-40", sprintId: 2, teamId: 40 },
          { id: "a-20", sprintId: 1, teamId: 20 },
          { id: "b-50", sprintId: 2, teamId: 50 },
        ],
      }),
    );
    expect(rows.map((row) => [row.sprintName, row.teamName, row.periodIds])).toEqual([
      ["Sprint A", "Çınar", ["a-10"]],
      ["Sprint A", "Meşe", ["a-20"]],
      ["Sprint B", "Ardıç", ["b-30"]],
      ["Sprint B", "Kavak", ["b-50"]],
      ["Sprint B", "Zeytin", ["b-40"]],
    ]);
    expect(new Set(rows.map((row) => row.key)).size).toBe(rows.length);
  });

  it("aynı ekip iki sprintte: iki ayrı kart (birim sprint + ekip)", () => {
    const rows = buildTeamOverviewRows(
      input({
        periods: [{ iterationId: 11 }],
        sprints: [
          { id: 1, name: "Sprint A", iterationId: 11, startsOn: "2026-12-01" },
          { id: 2, name: "Sprint B", iterationId: 11, startsOn: "2026-12-15" },
        ],
        allPeriods: [
          { id: "a-10", sprintId: 1, teamId: 10 },
          { id: "b-10", sprintId: 2, teamId: 10 },
        ],
        totals: [
          { periodId: "a-10", totalScore: 8, scoredCount: 2 },
          { periodId: "b-10", totalScore: 9, scoredCount: 2 },
        ],
      }),
    );
    expect(rows.map((row) => [row.key, row.average])).toEqual([
      ["1-10", 4],
      ["2-10", 4.5],
    ]);
  });

  it("aynı başlangıç tarihli ya da tarihsiz sprintler kimliğe göre sıralanır", () => {
    const rows = buildTeamOverviewRows(
      input({
        periods: [{ iterationId: 11 }],
        sprints: [
          { id: 7, name: "Sprint G", iterationId: 11, startsOn: "2026-12-01" },
          { id: 5, name: "Sprint E", iterationId: 11, startsOn: "2026-12-01" },
          { id: 9, name: "Sprint I", iterationId: 11, startsOn: "" },
        ],
        allPeriods: [
          { id: "g", sprintId: 7, teamId: 10 },
          { id: "e", sprintId: 5, teamId: 10 },
          { id: "i", sprintId: 9, teamId: 10 },
        ],
      }),
    );
    expect(rows.map((row) => row.sprintId)).toEqual([5, 7, 9]);
  });

  it("aynı adlı iki ekip kimliğe göre sıralanır; adı olmayan ekip 'Ekip <id>' olur", () => {
    const rows = buildTeamOverviewRows(
      input({
        periods: [{ iterationId: 11 }],
        teamNames: new Map([
          [8, "Çınar"],
          [3, "Çınar"],
        ]),
        sprints: [{ id: 1, name: "Sprint A", iterationId: 11, startsOn: "2026-12-01" }],
        allPeriods: [
          { id: "p-8", sprintId: 1, teamId: 8 },
          { id: "p-3", sprintId: 1, teamId: 3 },
          { id: "p-99", sprintId: 1, teamId: 99 },
        ],
      }),
    );
    expect(rows.map((row) => [row.teamId, row.teamName])).toEqual([
      [3, "Çınar"],
      [8, "Çınar"],
      [99, "Ekip 99"],
    ]);
  });

  it("başka dönemin, dönemi boş (null) ya da listede olmayan sprintin dönemleri kart olmaz", () => {
    const rows = buildTeamOverviewRows(
      input({
        sprints: [
          { id: 1, name: "Sprint K", iterationId: 10, startsOn: "2026-11-01" },
          { id: 2, name: "Sprint A", iterationId: 11, startsOn: "2026-12-01" },
          { id: 3, name: "Sprint X", iterationId: null, startsOn: "2026-12-05" },
          // Dönemi gösterilen dönem ama yayımlanmış sprint dönemi yok: grup açılmaz.
          { id: 4, name: "Sprint Boş", iterationId: 11, startsOn: "2026-12-10" },
        ],
        allPeriods: [
          { id: "k", sprintId: 1, teamId: 10 },
          { id: "a", sprintId: 2, teamId: 20 },
          { id: "x", sprintId: 3, teamId: 30 },
          { id: "unknown", sprintId: 77, teamId: 40 },
        ],
      }),
    );
    expect(rows.map((row) => row.key)).toEqual(["2-20"]);
  });

  it("hiç dönem yoksa ya da seçilen ekibin bu dönemde kartı yoksa boş liste döner", () => {
    expect(buildTeamOverviewRows(input({}))).toEqual([]);
    const rows = buildTeamOverviewRows(
      input({
        sprints: [{ id: 2, name: "Sprint A", iterationId: 11, startsOn: "2026-12-01" }],
        allPeriods: [{ id: "a", sprintId: 2, teamId: 20 }],
        teamId: 10,
      }),
    );
    expect(rows).toEqual([]);
  });
});

describe("buildTeamOverviewRows: aynı sprint + ekibin iki turu", () => {
  const twoRounds = input({
    periods: [{ iterationId: 11 }],
    sprints: [{ id: 1, name: "Sprint A", iterationId: 11, startsOn: "2026-12-01" }],
    allPeriods: [
      { id: "r1", sprintId: 1, teamId: 10 },
      { id: "r2", sprintId: 1, teamId: 10 },
    ],
    totals: [
      { periodId: "r1", totalScore: 3, scoredCount: 1 },
      { periodId: "r2", totalScore: 12, scoredCount: 3 },
    ],
    participants: [
      { periodId: "r1", participantId: "u1" },
      { periodId: "r2", participantId: "u1" },
      { periodId: "r2", participantId: "u2" },
      { periodId: "r2", participantId: "u3" },
    ],
    forms: [
      { periodId: "r1", assignedCount: 2, completedCount: 2 },
      { periodId: "r2", assignedCount: 6, completedCount: 4 },
    ],
  });

  it("tek kart; puan scored_count ağırlıklı birleşir (düz tur ortalaması değil)", () => {
    const rows = buildTeamOverviewRows(twoRounds);
    expect(rows).toHaveLength(1);
    expect(rows[0].periodIds).toEqual(["r1", "r2"]);
    // (3 + 12) ÷ (1 + 3) = 3,75; turların düz ortalaması (3 + 4) ÷ 2 = 3,5 olurdu.
    expect(rows[0].average).toBeCloseTo(3.75);
    expect(rows[0].people).toBe(4);
    // İki turda da olan u1 bir kez sayılır.
    expect(rows[0].distinctPeople).toBe(3);
    expect([rows[0].submitted, rows[0].expected]).toEqual([6, 8]);
  });

  it("puanı hesaplanmamış tur (toplam null ya da sayı 0) birleşime girmez", () => {
    const rows = buildTeamOverviewRows({
      ...twoRounds,
      totals: [
        { periodId: "r1", totalScore: null, scoredCount: 2 },
        { periodId: "r2", totalScore: 8, scoredCount: 2 },
      ],
    });
    expect(rows[0].average).toBe(4);
    expect(rows[0].people).toBe(2);
  });

  it("hiçbir turun puanı yoksa kart puanı null'dır (0 ya da NaN değil)", () => {
    const rows = buildTeamOverviewRows({
      ...twoRounds,
      totals: [
        { periodId: "r1", totalScore: null, scoredCount: 0 },
        { periodId: "r2", totalScore: 5, scoredCount: 0 },
      ],
    });
    expect(rows[0].average).toBeNull();
    expect(rows[0].people).toBe(0);
  });
});

describe("buildTeamOverviewRows: önceki dönem tabanı (a/b/c)", () => {
  // Kasım (10): Sprint K. Aralık (11): Sprint A.
  const sprints = [
    { id: 1, name: "Sprint K", iterationId: 10, startsOn: "2026-11-01" },
    { id: 2, name: "Sprint A", iterationId: 11, startsOn: "2026-12-01" },
  ];

  it("a) aynı ekip kimliği, üyeler değişmiş olsa da ekibin Kasım puanı kullanılır", () => {
    const rows = buildTeamOverviewRows(
      input({
        sprints,
        allPeriods: [
          { id: "k-10", sprintId: 1, teamId: 10 },
          { id: "a-10", sprintId: 2, teamId: 10 },
        ],
        totals: [
          { periodId: "k-10", totalScore: 8.2, scoredCount: 2 },
          { periodId: "a-10", totalScore: 4.5, scoredCount: 1 },
        ],
        // Aralık'taki üyeler Kasım'da başka kişiler; puanları başka ama (a) kazanır.
        members: [{ periodId: "a-10", participantId: "u5" }],
        memberScores: [
          { periodId: "k-10", participantId: "u1", score: 4.1 },
          { periodId: "k-10", participantId: "u5", score: 2 },
        ],
      }),
    );
    expect(rows[0].history).toEqual([{ iterationId: 10, baseline: { value: 4.1, source: "team" } }]);
  });

  it("a → b) ekibin Kasım dönemi yayımlanmamışsa (listede yok) üyelerin Kasım ortalaması kullanılır", () => {
    const rows = buildTeamOverviewRows(
      input({
        sprints,
        // Ekip 10'un Kasım dönemi taslak: allPeriods yalnız yayımlanmışları içerir. Üyeler Kasım'da ekip 20'deydi.
        allPeriods: [
          { id: "k-20", sprintId: 1, teamId: 20 },
          { id: "a-10", sprintId: 2, teamId: 10 },
        ],
        totals: [{ periodId: "k-20", totalScore: 8, scoredCount: 2 }],
        members: [
          { periodId: "a-10", participantId: "u1" },
          { periodId: "a-10", participantId: "u2" },
        ],
        memberScores: [
          { periodId: "k-20", participantId: "u1", score: 3.9 },
          { periodId: "k-20", participantId: "u2", score: 4.3 },
          // Taslak dönemin satırı: yayımlanmış dönem listesinde olmadığı için sayılmaz.
          { periodId: "k-10-draft", participantId: "u1", score: 1 },
        ],
      }),
    );
    const baseline = rows[0].history[0].baseline;
    expect(baseline?.source).toBe("members");
    expect(baseline?.value).toBeCloseTo(4.1);
  });

  it("a → b) ekibin Kasım dönemi var ama puanı hesaplanmamışsa (null) üyelere geçilir", () => {
    const rows = buildTeamOverviewRows(
      input({
        sprints,
        allPeriods: [
          { id: "k-10", sprintId: 1, teamId: 10 },
          { id: "a-10", sprintId: 2, teamId: 10 },
        ],
        totals: [{ periodId: "k-10", totalScore: null, scoredCount: 0 }],
        members: [{ periodId: "a-10", participantId: "u1" }],
        memberScores: [{ periodId: "k-10", participantId: "u1", score: 3.6 }],
      }),
    );
    expect(rows[0].history[0].baseline).toEqual({ value: 3.6, source: "members" });
  });

  it("b) 5 üyeden yalnız 3'ünün Kasım puanı var: ortalama o 3 kişiden", () => {
    const rows = buildTeamOverviewRows(
      input({
        sprints,
        allPeriods: [
          { id: "k-20", sprintId: 1, teamId: 20 },
          { id: "a-30", sprintId: 2, teamId: 30 },
        ],
        members: ["u1", "u2", "u3", "u4", "u5"].map((participantId) => ({ periodId: "a-30", participantId })),
        memberScores: [
          { periodId: "k-20", participantId: "u1", score: 4 },
          { periodId: "k-20", participantId: "u2", score: 3 },
          { periodId: "k-20", participantId: "u3", score: 5 },
        ],
      }),
    );
    expect(rows[0].history[0].baseline).toEqual({ value: 4, source: "members" });
  });

  it("b) üyelerin gösterilen dönemdeki (Aralık) puanları tabana girmez", () => {
    const rows = buildTeamOverviewRows(
      input({
        sprints,
        allPeriods: [
          { id: "k-20", sprintId: 1, teamId: 20 },
          { id: "a-30", sprintId: 2, teamId: 30 },
        ],
        members: [{ periodId: "a-30", participantId: "u1" }],
        memberScores: [
          { periodId: "k-20", participantId: "u1", score: 3 },
          { periodId: "a-30", participantId: "u1", score: 5 },
        ],
      }),
    );
    expect(rows[0].history[0].baseline).toEqual({ value: 3, source: "members" });
  });

  it("b) taban yalnız bu kartın üyelerinden; aynı sprintteki başka ekibin üyeleri girmez", () => {
    const rows = buildTeamOverviewRows(
      input({
        sprints,
        allPeriods: [
          { id: "k-20", sprintId: 1, teamId: 20 },
          { id: "a-30", sprintId: 2, teamId: 30 },
          { id: "a-40", sprintId: 2, teamId: 40 },
        ],
        members: [
          { periodId: "a-30", participantId: "u1" },
          { periodId: "a-40", participantId: "u2" },
        ],
        memberScores: [
          { periodId: "k-20", participantId: "u1", score: 3 },
          { periodId: "k-20", participantId: "u2", score: 5 },
        ],
      }),
    );
    const baseline = (key: string) => rows.find((row) => row.key === key)?.history[0].baseline;
    expect(baseline("2-30")).toEqual({ value: 3, source: "members" });
    expect(baseline("2-40")).toEqual({ value: 5, source: "members" });
  });

  it("c) önceki dönem var ama ne ekibin ne üyelerin puanı var: taban null", () => {
    const rows = buildTeamOverviewRows(
      input({
        sprints,
        allPeriods: [
          { id: "k-20", sprintId: 1, teamId: 20 },
          { id: "a-50", sprintId: 2, teamId: 50 },
        ],
        totals: [{ periodId: "k-20", totalScore: 8, scoredCount: 2 }],
        members: [{ periodId: "a-50", participantId: "u9" }],
        memberScores: [{ periodId: "k-20", participantId: "u1", score: 4 }],
      }),
    );
    expect(rows[0].history).toEqual([{ iterationId: 10, baseline: null }]);
  });

  it("önceki dönem listede var ama hiç yayımlanmış dönemi yok: hata vermez, taban null", () => {
    const rows = buildTeamOverviewRows(
      input({
        sprints: [sprints[1]],
        allPeriods: [{ id: "a-10", sprintId: 2, teamId: 10 }],
        members: [{ periodId: "a-10", participantId: "u1" }],
      }),
    );
    expect(rows[0].history).toEqual([{ iterationId: 10, baseline: null }]);
  });

  it("üye ve katılımcı listesi hiç verilmezse (b) uygulanamaz: taban null", () => {
    const rows = buildTeamOverviewRows(
      input({
        sprints,
        allPeriods: [
          { id: "k-20", sprintId: 1, teamId: 20 },
          { id: "a-30", sprintId: 2, teamId: 30 },
        ],
        memberScores: [{ periodId: "k-20", participantId: "u1", score: 4 }],
      }),
    );
    expect(rows[0].history[0].baseline).toBeNull();
    expect(rows[0].distinctPeople).toBeNull();
  });

  it("birden çok önceki dönem: her dönem kendi kuralıyla, eskiden yeniye", () => {
    const rows = buildTeamOverviewRows(
      input({
        iterationId: 12,
        periods: [{ iterationId: 9 }, { iterationId: 10 }, { iterationId: 11 }, { iterationId: 12 }],
        sprints: [
          { id: 1, name: "Sprint E", iterationId: 9, startsOn: "2026-10-01" },
          { id: 2, name: "Sprint K", iterationId: 10, startsOn: "2026-11-01" },
          { id: 3, name: "Sprint A", iterationId: 11, startsOn: "2026-12-01" },
          { id: 4, name: "Sprint O", iterationId: 12, startsOn: "2027-01-05" },
        ],
        allPeriods: [
          // Ekim: ekip 20 (üyeler orada) → b. Kasım: ekip 10'un kendi puanı → a. Aralık: hiçbir şey → c.
          { id: "e-20", sprintId: 1, teamId: 20 },
          { id: "k-10", sprintId: 2, teamId: 10 },
          { id: "a-30", sprintId: 3, teamId: 30 },
          { id: "o-10", sprintId: 4, teamId: 10 },
        ],
        totals: [
          { periodId: "k-10", totalScore: 7.6, scoredCount: 2 },
          { periodId: "o-10", totalScore: 4, scoredCount: 1 },
        ],
        members: [{ periodId: "o-10", participantId: "u1" }],
        memberScores: [{ periodId: "e-20", participantId: "u1", score: 3.5 }],
      }),
    );
    expect(rows[0].history).toEqual([
      { iterationId: 9, baseline: { value: 3.5, source: "members" } },
      { iterationId: 10, baseline: { value: 3.8, source: "team" } },
      { iterationId: 11, baseline: null },
    ]);
  });
});

describe("buildTeamOverviewRows: yetkinlikler", () => {
  const sprints = [
    { id: 1, name: "Sprint K", iterationId: 10, startsOn: "2026-11-01" },
    { id: 2, name: "Sprint A", iterationId: 11, startsOn: "2026-12-01" },
  ];
  const allPeriods = [
    { id: "k-10", sprintId: 1, teamId: 10 },
    { id: "a-10", sprintId: 2, teamId: 10 },
  ];

  it("ekibin önceki yetkinlik puanı null ise üyelere (b) geçilir; yalnız önceki dönemde olan yetkinlik listelenmez", () => {
    const rows = buildTeamOverviewRows(
      input({
        sprints,
        allPeriods: [...allPeriods, { id: "k-20", sprintId: 1, teamId: 20 }],
        members: [{ periodId: "a-10", participantId: "u1" }],
        competencyScores: [
          { periodId: "a-10", participantId: "u1", competencyId: "c1", score: 4 },
          // Ekibin Kasım satırları var ama puanı yok → teamScore null → b.
          { periodId: "k-10", participantId: "u2", competencyId: "c1", score: null },
          { periodId: "k-10", participantId: "u1", competencyId: "c1", score: null },
          // u1'in Kasım'da başka ekipteki puanı: b bunu kullanır.
          { periodId: "k-20", participantId: "u1", competencyId: "c1", score: 3.8 },
          // Yalnız Kasım'da olan yetkinlik.
          { periodId: "k-10", participantId: "u1", competencyId: "c9", score: 3 },
        ],
        competencies: [
          { id: "c1", name: "İletişim" },
          { id: "c9", name: "Eski yetkinlik" },
        ],
      }),
    );
    expect(rows[0].competencies).toEqual([
      { competencyId: "c1", name: "İletişim", average: 4, baseline: { value: 3.8, source: "members" } },
    ]);
  });

  it("gösterilen dönemde puanı olmayan yetkinlik: ortalama null (0 değil)", () => {
    const rows = buildTeamOverviewRows(
      input({
        sprints,
        allPeriods,
        totals: [{ periodId: "k-10", totalScore: 4, scoredCount: 1 }],
        competencyScores: [
          { periodId: "a-10", participantId: "u1", competencyId: "c1", score: null },
          { periodId: "k-10", participantId: "u1", competencyId: "c1", score: 3.5 },
        ],
      }),
    );
    expect(rows[0].competencies).toEqual([
      { competencyId: "c1", name: "Adı bulunamayan yetkinlik", average: null, baseline: { value: 3.5, source: "team" } },
    ]);
  });

  it("ilk dönem: yetkinliklerin tabanı null; yetkinlik puanı verilmezse liste boş", () => {
    const first = buildTeamOverviewRows(
      input({
        periods: [{ iterationId: 11 }],
        sprints,
        allPeriods,
        competencyScores: [
          { periodId: "a-10", participantId: "u1", competencyId: "c1", score: 4 },
          { periodId: "k-10", participantId: "u1", competencyId: "c1", score: 3 },
        ],
      }),
    );
    expect(first[0].competencies.map((item) => item.baseline)).toEqual([null]);
    expect(buildTeamOverviewRows(input({ sprints, allPeriods }))[0].competencies).toEqual([]);
  });

  it("yetkinlikler Türkçe ada göre sıralanır", () => {
    const rows = buildTeamOverviewRows(
      input({
        sprints,
        allPeriods,
        competencyScores: ["c1", "c2", "c3"].map((competencyId) => ({
          periodId: "a-10",
          participantId: "u1",
          competencyId,
          score: 4,
        })),
        competencies: [
          { id: "c1", name: "Zaman yönetimi" },
          { id: "c2", name: "Çözüm odaklılık" },
          { id: "c3", name: "İletişim" },
        ],
      }),
    );
    expect(rows[0].competencies.map((item) => item.name)).toEqual(["Çözüm odaklılık", "İletişim", "Zaman yönetimi"]);
  });
});
