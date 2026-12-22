import { describe, expect, it } from "vitest";

import type { SectionProgressRow } from "@/features/mentor-inventory-progress/schemas";

import {
  buildProgramInventory,
  filterAndSortInventoryPeople,
  latestSprintByPerson,
  listInventoryIterations,
} from "./program-inventory";
import {
  legacyInventoryRedirect,
  parseInventoryIteration,
  parseResultsMode,
  resolveSprint,
  resolveTeam,
  resultsModeHref,
} from "./results-mode";

const row = (
  participant: string,
  team: number,
  section: string,
  baseline: number | null,
  end: number | null,
  iteration = 97,
): SectionProgressRow => ({
  participant_id: participant,
  iteration_id: iteration,
  team_id: team,
  section,
  section_position: section === "A" ? 1 : 2,
  baseline_score: baseline,
  end_score: end,
  inventory_gap: baseline !== null && end !== null ? end - baseline : null,
  compared_question_count: baseline !== null && end !== null ? 3 : 0,
});

const ROWS: SectionProgressRow[] = [
  row("p1", 1, "A", 2, 3),
  row("p1", 1, "B", 1, 2),
  row("p2", 1, "A", 4, 4),
  row("p2", 1, "B", 3, 2),
  // p3: bitiş envanteri yok; ortalamalara girmez ama listede "bitiş yok" görünür.
  row("p3", 2, "A", 1, null),
  row("p3", 2, "B", 1, null),
  row("p4", 2, "A", 2, 2.5),
  row("p4", 2, "B", 3, 3.5),
  row("p9", 1, "A", 5, 5, 90),
];

const NAMES = {
  users: new Map([
    ["p1", "Ada Bir"],
    ["p2", "Can İki"],
    ["p3", "Ece Üç"],
    ["p4", "Şule Dört"],
  ]),
  teams: new Map([
    [1, "Ekip Bir"],
    [2, "Ekip İki"],
  ]),
};

describe("buildProgramInventory", () => {
  const inventory = buildProgramInventory({ iterationId: 97, rows: ROWS, names: NAMES, includePeople: true })!;

  it("yalnız seçili iterasyonu alır; genel ortalamada başlangıç, bitiş ve fark aynı kişilerden", () => {
    expect(inventory.overall.personCount).toBe(4);
    expect(inventory.overall.comparedCount).toBe(3);
    // Kişi genelleri: p1 1,5→2,5 (+1), p2 3,5→3 (−0,5), p4 2,5→3 (+0,5); p3 karşılaştırılamaz.
    expect(inventory.overall.baseline).toBeCloseTo(2.5);
    expect(inventory.overall.end).toBeCloseTo(2.8333);
    expect(inventory.overall.gap).toBeCloseTo(0.3333);
    expect(inventory.overall.end! - inventory.overall.baseline!).toBeCloseTo(inventory.overall.gap!);
  });

  it("bölüm ve ekip × bölüm ortalamaları", () => {
    expect(inventory.sections.map((s) => [s.section, s.baseline, s.end])).toEqual([
      ["A", 8 / 3, 9.5 / 3],
      ["B", 7 / 3, 7.5 / 3],
    ]);
    expect(inventory.teams.map((t) => [t.teamName, t.personCount])).toEqual([
      ["Ekip Bir", 2],
      ["Ekip İki", 2],
    ]);
    const second = inventory.teams[1];
    // Ekip İki'de yalnız p4 karşılaştırılabilir: bölüm A 2→2,5.
    expect(second.sections[0]).toMatchObject({ section: "A", baseline: 2, end: 2.5, gap: 0.5 });
    expect(second.overall).toMatchObject({ baseline: 2.5, end: 3, gap: 0.5 });
  });

  it("kişi listesi: durum, ad ve sprint bağlantısı; direktörde liste yok", () => {
    const people = buildProgramInventory({
      iterationId: 97,
      rows: ROWS,
      names: NAMES,
      includePeople: true,
      personSprints: new Map([["p1", 122]]),
    })!.people!;
    expect(people.map((p) => [p.name, p.status, p.sprintId])).toEqual([
      ["Ada Bir", "compared", 122],
      ["Can İki", "compared", null],
      ["Ece Üç", "no_end", null],
      ["Şule Dört", "compared", null],
    ]);
    expect(people[2]).toMatchObject({ baseline: 1, end: null, gap: null });

    const director = buildProgramInventory({ iterationId: 97, rows: ROWS, names: NAMES, includePeople: false })!;
    expect(director.people).toBeNull();
    expect(director.overall).toEqual(inventory.overall);
  });

  it("karşılaştırılabilen kimse yoksa mevcut değerlerin ortalaması, fark boş", () => {
    const only = buildProgramInventory({
      iterationId: 97,
      rows: [row("p3", 2, "A", 1, null), row("p5", 2, "A", 3, null)],
      names: NAMES,
      includePeople: false,
    })!;
    expect(only.overall).toMatchObject({ baseline: 2, end: null, gap: null, comparedCount: 0 });
  });

  it("satır yoksa null; iterasyonlar en yeni önce", () => {
    expect(buildProgramInventory({ iterationId: 1, rows: ROWS, names: NAMES, includePeople: true })).toBeNull();
    expect(listInventoryIterations(ROWS)).toEqual([97, 90]);
  });
});

describe("filterAndSortInventoryPeople / latestSprintByPerson", () => {
  const people = buildProgramInventory({ iterationId: 97, rows: ROWS, names: NAMES, includePeople: true })!.people!;

  it("arar (Türkçe) ve sıralar; boş değer sonda", () => {
    expect(filterAndSortInventoryPeople(people, "ŞULE", "name").map((p) => p.name)).toEqual(["Şule Dört"]);
    expect(filterAndSortInventoryPeople(people, "ekip iki", "name")).toHaveLength(2);
    expect(filterAndSortInventoryPeople(people, "", "gap").map((p) => p.name)).toEqual([
      "Ada Bir",
      "Şule Dört",
      "Can İki",
      "Ece Üç",
    ]);
    expect(filterAndSortInventoryPeople(people, "", "end").at(-1)?.name).toBe("Ece Üç");
  });

  it("kişinin en son başlayan yayımlanmış sprintini seçer", () => {
    const map = latestSprintByPerson(
      [
        { id: "a", sprint_id: 120, starts_at: "2026-10-01T00:00:00Z" },
        { id: "b", sprint_id: 122, starts_at: "2026-11-01T00:00:00Z" },
        { id: "c", sprint_id: null, starts_at: "2026-12-01T00:00:00Z" },
      ],
      [
        { period_id: "a", participant_id: "p1" },
        { period_id: "b", participant_id: "p1" },
        { period_id: "c", participant_id: "p2" },
        { period_id: "a", participant_id: "p3" },
      ],
    );
    expect([...map.entries()]).toEqual([
      ["p1", 122],
      ["p3", 120],
    ]);
    // Üst barda seçili sprint, kişinin dönemleri arasındaysa tercih edilir.
    const preferred = latestSprintByPerson(
      [
        { id: "a", sprint_id: 120, starts_at: "2026-10-01T00:00:00Z" },
        { id: "b", sprint_id: 122, starts_at: "2026-11-01T00:00:00Z" },
      ],
      [
        { period_id: "b", participant_id: "p1" },
        { period_id: "a", participant_id: "p1" },
      ],
      120,
    );
    expect(preferred.get("p1")).toBe(120);
  });
});

describe("results-mode", () => {
  it("görünüm ve iterasyon parametresi", () => {
    expect(parseResultsMode("envanter")).toBe("envanter");
    expect(parseResultsMode(["envanter", "x"])).toBe("envanter");
    expect(parseResultsMode(undefined)).toBe("sprint");
    expect(parseResultsMode("baska")).toBe("sprint");
    expect(parseInventoryIteration("97")).toBe(97);
    expect(parseInventoryIteration("0")).toBeNull();
    expect(parseInventoryIteration("9a")).toBeNull();
  });

  it("?iterasyon= ve ?sprint= iki görünümde ortak", () => {
    expect(resultsModeHref("envanter", { sprintId: 122, iterationId: 97 })).toBe(
      "/sonuclar/ekipler?gorunum=envanter&iterasyon=97&sprint=122",
    );
    expect(resultsModeHref("envanter", { sprintId: null, iterationId: 97 })).toBe(
      "/sonuclar/ekipler?gorunum=envanter&iterasyon=97",
    );
    expect(resultsModeHref("sprint", { sprintId: 122, iterationId: 97 })).toBe("/sonuclar/ekipler?iterasyon=97&sprint=122");
    expect(resultsModeHref("sprint", { iterationId: 90, extra: [["sekme", "kisiler"]] })).toBe(
      "/sonuclar/ekipler?iterasyon=90&sekme=kisiler",
    );
    expect(resultsModeHref("sprint")).toBe("/sonuclar/ekipler");
  });

  it("dönem, sprint ve ekip çözümü: dönemde olmayan sprint dönemin en son sprintine, sprintte olmayan ekip Tüm ekiplere", () => {
    const sprints = [
      { id: 236, iterationId: 97 },
      { id: 122, iterationId: 97 },
      { id: 80, iterationId: 90 },
    ];
    expect(resolveSprint(sprints, { sprintId: 122, iterationId: null })?.id).toBe(122);
    expect(resolveSprint(sprints, { sprintId: 122, iterationId: 97 })?.id).toBe(122);
    expect(resolveSprint(sprints, { sprintId: 122, iterationId: 90 })?.id).toBe(80);
    expect(resolveSprint(sprints, { sprintId: null, iterationId: null })?.id).toBe(236);
    expect(resolveSprint(sprints, { sprintId: null, iterationId: 50 })).toBeNull();
    expect(resolveTeam([1, 2], 2)).toBe(2);
    expect(resolveTeam([1, 2], 3)).toBeNull();
    expect(resolveTeam([1, 2], null)).toBeNull();
    expect(resultsModeHref("envanter", { iterationId: 97, sprintId: 122, teamId: 2 })).toBe(
      "/sonuclar/ekipler?gorunum=envanter&iterasyon=97&sprint=122&ekip=2",
    );
  });

  it("eski Başlangıç envanteri sonuçları adresi parametreleriyle envanter görünümüne yönlenir", () => {
    expect(legacyInventoryRedirect({})).toBe("/sonuclar/ekipler?gorunum=envanter");
    expect(legacyInventoryRedirect({ iterasyon: "97", squad: "1", katilimci: "abc", sekme: "cevaplar", durum: "eksik", x: "y" })).toBe(
      "/sonuclar/ekipler?gorunum=envanter&iterasyon=97&squad=1&katilimci=abc&sekme=cevaplar&durum=eksik",
    );
  });
});
