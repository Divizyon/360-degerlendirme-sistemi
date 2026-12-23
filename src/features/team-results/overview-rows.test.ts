import { describe, expect, it } from "vitest";

import { buildOverviewData, compareByStart, periodDisplayName, periodLabel, periodShortLabel } from "./overview-rows";

// Sahte veri: iki dönem (Kasım, Aralık), her dönemde "Sprint 1" ve "Sprint 2".
const names = new Map([
  [10, "Kasım 2026 dönemi"],
  [11, "Aralık 2026 dönemi"],
]);
const sprints = [
  { id: 1, name: "Sprint 1", iterationId: 10, startsOn: "2026-11-01" },
  { id: 2, name: "Sprint 2", iterationId: 10, startsOn: "2026-11-15" },
  { id: 3, name: "Sprint 1", iterationId: 11, startsOn: "2026-12-01" },
  { id: 4, name: "Sprint 2", iterationId: 11, startsOn: "2026-12-15" },
  // Sonucu yayımlanmamış sprint: satır üretmez.
  { id: 5, name: "Sprint 3", iterationId: 11, startsOn: "2026-12-29" },
];
const periods = [
  { id: "p1", sprintId: 1 },
  { id: "p2", sprintId: 2 },
  { id: "p3a", sprintId: 3 },
  { id: "p3b", sprintId: 3 },
  { id: "p4", sprintId: 4 },
];
const totals = [
  { periodId: "p1", totalScore: 8, scoredCount: 2 },
  { periodId: "p2", totalScore: 12, scoredCount: 3 },
  { periodId: "p3a", totalScore: 9, scoredCount: 2 },
  { periodId: "p3b", totalScore: 4.5, scoredCount: 1 },
  { periodId: "p4", totalScore: 7, scoredCount: 2 },
];
const forms = [
  { periodId: "p3a", assignedCount: 10, completedCount: 8 },
  { periodId: "p3b", assignedCount: 4, completedCount: 4 },
  { periodId: "p4", assignedCount: 6, completedCount: 3 },
  { periodId: "p1", assignedCount: 5, completedCount: 5 },
];
const participants = [
  { periodId: "p3a", participantId: "kisi-a" },
  { periodId: "p3a", participantId: "kisi-b" },
  { periodId: "p3b", participantId: "kisi-a" },
  { periodId: "p4", participantId: "kisi-a" },
  { periodId: "p4", participantId: "kisi-c" },
];

describe("dönem adları", () => {
  it("seçicide sondaki 'dönemi' atılır", () => {
    expect(periodDisplayName("Aralık 2026 dönemi")).toBe("Aralık 2026");
    expect(periodDisplayName("Güz 2026 Dönemi")).toBe("Güz 2026");
    expect(periodDisplayName("  Bahar   2027 ")).toBe("Bahar 2027");
    expect(periodDisplayName("Dönemi")).toBe("Dönemi");
  });

  it("cümlede ay adı; ay yoksa seçicideki ad", () => {
    expect(periodLabel("Aralık 2026 dönemi")).toBe("Aralık");
    expect(periodLabel("eylül")).toBe("Eylül");
    expect(periodLabel("Güz 2026 Dönemi")).toBe("Güz 2026");
  });

  it("eksende üç harf: Eyl, Eki, Kas, Ara, Oca, Şub, Mar, Nis, May, Haz, Tem, Ağu", () => {
    const months = ["Eylül", "Ekim", "Kasım", "Aralık", "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos"];
    expect(months.map((month) => periodShortLabel(`${month} 2026`))).toEqual([
      "Eyl", "Eki", "Kas", "Ara", "Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu",
    ]);
    expect(periodShortLabel("Güz 2026 Dönemi")).toBe("Güz 2026");
  });
});

describe("buildOverviewData", () => {
  it("dönem × sprint çizgisi satırları; çizgi kimliği gösterilen dönemin sprinti", () => {
    const data = buildOverviewData({
      iterationId: 11,
      iterationNames: names,
      sprints,
      periods,
      totals,
      forms,
      participants,
    });
    expect(data?.periods).toEqual([
      { iterationId: 10, name: "Kasım 2026", label: "Kasım", shortLabel: "Kas" },
      { iterationId: 11, name: "Aralık 2026", label: "Aralık", shortLabel: "Ara" },
    ]);
    expect(data?.iterationName).toBe("Aralık 2026 dönemi");
    expect(data?.rows).toEqual([
      { sprintId: 3, sprintName: "Sprint 1", iterationId: 10, average: 4, people: 2, distinctPeople: null, submitted: 5, expected: 5 },
      { sprintId: 4, sprintName: "Sprint 2", iterationId: 10, average: 4, people: 3, distinctPeople: null, submitted: 0, expected: 0 },
      // Aynı kişi iki değerlendirmede bir kez sayılır.
      { sprintId: 3, sprintName: "Sprint 1", iterationId: 11, average: 4.5, people: 3, distinctPeople: 2, submitted: 12, expected: 14 },
      { sprintId: 4, sprintName: "Sprint 2", iterationId: 11, average: 3.5, people: 2, distinctPeople: 2, submitted: 3, expected: 6 },
    ]);
    expect(data?.peopleCount).toBe(3);
  });

  it("yetkinlik puanları: dönem × çizgi × yetkinlik ortalaması, ada göre; puan okunmadıysa alan yok", () => {
    const base = { iterationId: 11, iterationNames: names, sprints, periods, totals };
    expect(buildOverviewData(base)).not.toHaveProperty("competencyRows");

    const data = buildOverviewData({
      ...base,
      competencyScores: [
        { periodId: "p1", competencyId: "c-com", score: 4 },
        { periodId: "p3a", competencyId: "c-com", score: 4 },
        { periodId: "p3b", competencyId: "c-com", score: 4.5 },
        { periodId: "p3a", competencyId: "c-prob", score: null },
        { periodId: "p4", competencyId: "c-unknown", score: 3 },
      ],
      competencies: [
        { id: "c-com", name: "İletişim" },
        { id: "c-prob", name: "Problem çözme" },
      ],
    });
    expect(data?.competencyRows).toEqual([
      { competencyId: "c-unknown", name: "Adı bulunamayan yetkinlik", sprintId: 4, iterationId: 11, average: 3 },
      { competencyId: "c-com", name: "İletişim", sprintId: 3, iterationId: 10, average: 4 },
      // Aynı adlı sprintin iki değerlendirmesi birlikte.
      { competencyId: "c-com", name: "İletişim", sprintId: 3, iterationId: 11, average: 4.25 },
      { competencyId: "c-prob", name: "Problem çözme", sprintId: 3, iterationId: 11, average: null },
    ]);
  });

  it("geçmiş dönem gösterilirse sonraki dönemler seyre girmez; kişi sayısı bütün dönem", () => {
    const data = buildOverviewData({
      iterationId: 10,
      iterationNames: names,
      sprints,
      periods,
      totals,
      participants: [
        { periodId: "p1", participantId: "kisi-x" },
        { periodId: "p2", participantId: "kisi-y" },
      ],
    });
    expect(data?.periods.map((p) => p.iterationId)).toEqual([10]);
    expect(data?.peopleCount).toBe(2);
    expect(data?.rows.every((row) => row.iterationId === 10)).toBe(true);
  });

  it("dönemde yayımlanmış sprint yoksa null; ad yoksa 'Dönem N'", () => {
    expect(buildOverviewData({ iterationId: 99, iterationNames: names, sprints, periods, totals })).toBeNull();
    const data = buildOverviewData({ iterationId: 11, iterationNames: new Map(), sprints, periods, totals });
    expect(data?.peopleCount).toBeNull();
    expect(data?.periods.map((p) => p.label)).toEqual(["Dönem 10", "Dönem 11"]);
  });

  it("dönem puanı dönemin bütün yayımlanmış sprintlerinden: Kasım A,B,C / Aralık A,B,D", () => {
    const data = buildOverviewData({
      iterationId: 11,
      iterationNames: names,
      sprints: [
        { id: 1, name: "A", iterationId: 10, startsOn: "2026-11-01" },
        { id: 2, name: "B", iterationId: 10, startsOn: "2026-11-08" },
        { id: 3, name: "C", iterationId: 10, startsOn: "2026-11-15" },
        { id: 4, name: "A", iterationId: 11, startsOn: "2026-12-01" },
        { id: 5, name: "B", iterationId: 11, startsOn: "2026-12-08" },
        { id: 6, name: "D", iterationId: 11, startsOn: "2026-12-15" },
      ],
      periods: [1, 2, 3, 4, 5, 6].map((id) => ({ id: `p${id}`, sprintId: id })),
      totals: [
        { periodId: "p1", totalScore: 8, scoredCount: 2 }, // A Kasım 4
        { periodId: "p2", totalScore: 9, scoredCount: 3 }, // B Kasım 3
        { periodId: "p3", totalScore: 10, scoredCount: 2 }, // C Kasım 5 (Aralık'ta yok)
        { periodId: "p4", totalScore: 9, scoredCount: 2 },
        { periodId: "p5", totalScore: 12, scoredCount: 3 },
        { periodId: "p6", totalScore: 4, scoredCount: 1 },
      ],
    });
    // Satırlar yalnız gösterilen dönemin çizgileri (A, B, D); Kasım'da C satırı yok.
    expect(data?.rows.filter((row) => row.iterationId === 10).map((row) => row.sprintName)).toEqual(["A", "B"]);
    // Dönem puanı C dahil: (8 + 9 + 10) / (2 + 3 + 2) ve Aralık (9 + 12 + 4) / 6.
    expect(data?.periodScores).toEqual([
      { iterationId: 10, average: 27 / 7, people: 7 },
      { iterationId: 11, average: 25 / 6, people: 6 },
    ]);
  });

  it("başlangıç tarihi olmayan sprint ve dönem en başa düşmez; sıralama kimliğe göre", () => {
    expect(compareByStart({ id: 2, startsOn: "2026-11-01" }, { id: 1, startsOn: "2026-12-01" })).toBeLessThan(0);
    expect(compareByStart({ id: 2, startsOn: "" }, { id: 1, startsOn: "2026-12-01" })).toBeGreaterThan(0);
    expect(compareByStart({ id: 1, startsOn: "" }, { id: 2, startsOn: "" })).toBeLessThan(0);

    const data = buildOverviewData({
      iterationId: 11,
      iterationNames: names,
      sprints: [
        // Tarihsiz sprint dönemin başlangıcını "" yapmaz: dönem tarihli sprintlerine göre sıralanır.
        { id: 1, name: "Sprint 1", iterationId: 10, startsOn: "" },
        { id: 2, name: "Sprint 2", iterationId: 10, startsOn: "2026-11-15" },
        // Aralık: tarihsiz sprint (id 9) tarihli sprintlerden (id 3, 4) önce gelmez.
        { id: 9, name: "Tarihsiz", iterationId: 11, startsOn: "" },
        { id: 3, name: "Sprint 1", iterationId: 11, startsOn: "2026-12-01" },
        { id: 4, name: "Sprint 2", iterationId: 11, startsOn: "2026-12-15" },
      ],
      periods: [1, 2, 3, 4, 9].map((id) => ({ id: `p${id}`, sprintId: id })),
      totals: [],
    });
    expect(data?.periods.map((p) => p.iterationId)).toEqual([10, 11]);
    expect([...new Set(data?.rows.map((row) => row.sprintName))]).toEqual(["Sprint 1", "Sprint 2", "Tarihsiz"]);
  });
});
