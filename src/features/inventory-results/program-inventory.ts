// Sonuçlar → "Envanter sonuçları" (Efe, 22 Aralık 2026): bir iterasyonun başlangıç/bitiş envanterini program,
// ekip ve kişi bazında özetleyen saf kurallar. Veritabanına bağlanmaz; satırlar deg360.get_inventory_section_progress
// RPC'sinden gelir (kişi × bölüm; başlangıç, bitiş ve fark veritabanında hesaplanır, burada yeniden hesaplanmaz).
// Burada yalnız ortalama alınır. Başlangıç, bitiş ve fark aynı kişilerden gelsin diye (bitiş − başlangıç = fark
// görünsün) ortalamaya yalnız iki envanterde de karşılaştırılabilen değerler girer; hiç yoksa mevcut değerlerin
// ortalaması gösterilir ve fark boş kalır.
// - Kişinin genel değeri: kişinin bölüm değerlerinin ortalaması (fark: bölüm farklarının ortalaması; mentor ekranıyla aynı).
// - Bölüm (program ya da ekip): o bölümdeki kişi değerlerinin ortalaması.
// - Genel (program ya da ekip): kişilerin genel değerlerinin ortalaması.
// Fark yalnız iki envanterde de puanlanmış sorulardan gelir; karşılaştırılamayan kişi farka girmez.
import type { MemberStatus } from "@/features/mentor-inventory-progress/inventory-progress";
import type { SectionProgressRow } from "@/features/mentor-inventory-progress/schemas";

export type InventoryTriple = { baseline: number | null; end: number | null; gap: number | null };
export type InventorySection = InventoryTriple & { section: string };

export type InventoryPerson = InventoryTriple & {
  /** Kişi × ekip; aynı iterasyonda iki ekipte olan kişi iki satır olur. */
  key: string;
  participantId: string;
  name: string;
  teamId: number | null;
  teamName: string;
  status: MemberStatus;
  /** Kişi sayfası bağlantısı için kişinin bu iterasyondaki en son yayımlanmış sprinti; yoksa bağlantı yok. */
  sprintId: number | null;
};

export type InventoryTeam = {
  teamId: number | null;
  teamName: string;
  personCount: number;
  overall: InventoryTriple;
  sections: InventorySection[];
};

export type ProgramInventory = {
  overall: InventoryTriple & { personCount: number; comparedCount: number };
  sections: InventorySection[];
  teams: InventoryTeam[];
  /** Yalnız program ekibine; direktöre null (kişi listesi gösterilmez). */
  people: InventoryPerson[] | null;
};

export type InventoryNames = {
  users: ReadonlyMap<string, string>;
  teams: ReadonlyMap<number, string>;
};

function average(values: readonly (number | null)[]): number | null {
  const present = values.filter((value): value is number => value !== null && Number.isFinite(value));
  if (present.length === 0) return null;
  return present.reduce((sum, value) => sum + value, 0) / present.length;
}

function tripleOf(all: readonly InventoryTriple[]): InventoryTriple {
  const compared = all.filter((item) => item.gap !== null);
  const items = compared.length > 0 ? compared : all;
  return {
    baseline: average(items.map((item) => item.baseline)),
    end: average(items.map((item) => item.end)),
    gap: average(items.map((item) => item.gap)),
  };
}

function statusOf(rows: readonly SectionProgressRow[]): MemberStatus {
  if (rows.some((row) => row.inventory_gap !== null)) return "compared";
  if (rows.every((row) => row.end_score === null)) return "no_end";
  if (rows.every((row) => row.baseline_score === null)) return "no_baseline";
  return "not_comparable";
}

/** Satırlardaki iterasyonlar, en yeni (büyük kimlik) önce. */
export function listInventoryIterations(rows: readonly SectionProgressRow[]): number[] {
  return [...new Set(rows.map((row) => row.iteration_id))].sort((a, b) => b - a);
}

function sectionOrder(rows: readonly SectionProgressRow[]): string[] {
  const positions = new Map<string, number>();
  for (const row of rows) {
    const current = positions.get(row.section);
    if (current === undefined || row.section_position < current) positions.set(row.section, row.section_position);
  }
  return [...positions.entries()]
    .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0], "tr"))
    .map(([section]) => section);
}

function sectionsOf(order: readonly string[], rows: readonly SectionProgressRow[]): InventorySection[] {
  return order.map((section) => {
    const cells = rows.filter((row) => row.section === section);
    return {
      section,
      ...tripleOf(cells.map((row) => ({ baseline: row.baseline_score, end: row.end_score, gap: row.inventory_gap }))),
    };
  });
}

const teamLabel = (teamId: number | null, teams: ReadonlyMap<number, string>) =>
  teamId === null ? "Ekipsiz" : (teams.get(teamId) ?? `Ekip ${teamId}`);

/**
 * Seçili iterasyonun envanter özeti. `includePeople` false ise kişi listesi kurulmaz (direktör);
 * ortalamalar yine bütün kişilerden alınır.
 */
export function buildProgramInventory(input: {
  iterationId: number;
  rows: readonly SectionProgressRow[];
  names: InventoryNames;
  includePeople: boolean;
  /** participantId → kişi sayfası için sprint kimliği. */
  personSprints?: ReadonlyMap<string, number>;
}): ProgramInventory | null {
  const rows = input.rows.filter((row) => row.iteration_id === input.iterationId);
  if (rows.length === 0) return null;
  const order = sectionOrder(rows);

  const byPerson = new Map<string, SectionProgressRow[]>();
  for (const row of rows) {
    const key = `${row.participant_id}:${row.team_id ?? 0}`;
    byPerson.set(key, [...(byPerson.get(key) ?? []), row]);
  }
  const people = [...byPerson.entries()].map(([key, cells]): InventoryPerson => {
    const { participant_id: participantId, team_id: teamId } = cells[0];
    return {
      key,
      participantId,
      name: input.names.users.get(participantId) ?? "Ad bilgisi yok",
      teamId,
      teamName: teamLabel(teamId, input.names.teams),
      status: statusOf(cells),
      sprintId: input.personSprints?.get(participantId) ?? null,
      ...tripleOf(cells.map((row) => ({ baseline: row.baseline_score, end: row.end_score, gap: row.inventory_gap }))),
    };
  });
  people.sort((a, b) => a.name.localeCompare(b.name, "tr") || a.teamName.localeCompare(b.teamName, "tr"));

  const teamIds = [...new Set(rows.map((row) => row.team_id))];
  const teams = teamIds
    .map((teamId): InventoryTeam => {
      const teamRows = rows.filter((row) => row.team_id === teamId);
      const teamPeople = [...byPerson.entries()]
        .filter(([, cells]) => cells[0].team_id === teamId)
        .map(([key]) => people.find((person) => person.key === key))
        .filter((person): person is InventoryPerson => person !== undefined);
      return {
        teamId,
        teamName: teamLabel(teamId, input.names.teams),
        personCount: teamPeople.length,
        overall: tripleOf(teamPeople),
        sections: sectionsOf(order, teamRows),
      };
    })
    .sort((a, b) => a.teamName.localeCompare(b.teamName, "tr"));

  return {
    overall: {
      ...tripleOf(people),
      personCount: people.length,
      comparedCount: people.filter((person) => person.status === "compared").length,
    },
    sections: sectionsOf(order, rows),
    teams,
    people: input.includePeople ? people : null,
  };
}

/**
 * Kişinin iterasyondaki en son yayımlanmış sprinti (kişi sayfası /sonuclar/ekipler/kisi/<id>?sprint=<id> bir sprint ister).
 * periods: yayımlanmış sprint dönemleri; participants: o dönemlerin katılımcıları. preferredSprintId (üst barda seçili
 * sprint) kişinin dönemleri arasındaysa o seçilir.
 */
export function latestSprintByPerson(
  periods: readonly { id: string; sprint_id: number | null; starts_at: string }[],
  participants: readonly { period_id: string; participant_id: string }[],
  preferredSprintId: number | null = null,
): Map<string, number> {
  const periodById = new Map(periods.map((period) => [period.id, period]));
  const best = new Map<string, { sprintId: number; startsAt: string }>();
  for (const row of participants) {
    const period = periodById.get(row.period_id);
    if (!period || period.sprint_id === null) continue;
    const current = best.get(row.participant_id);
    if (current && current.sprintId === preferredSprintId) continue;
    if (!current || period.sprint_id === preferredSprintId || period.starts_at > current.startsAt) {
      best.set(row.participant_id, { sprintId: period.sprint_id, startsAt: period.starts_at });
    }
  }
  return new Map([...best.entries()].map(([id, value]) => [id, value.sprintId]));
}

export type InventoryPeopleSort = "name" | "gap" | "end";

const byNullableDesc = (a: number | null, b: number | null) =>
  a === null ? (b === null ? 0 : 1) : b === null ? -1 : b - a;

/** Ad ya da ekip içinde arar (Türkçe büyük/küçük harf duyarsız); seçili ölçüte göre sıralar, boşlar sonda. */
export function filterAndSortInventoryPeople(
  people: readonly InventoryPerson[],
  query: string,
  sort: InventoryPeopleSort,
): InventoryPerson[] {
  const needle = query.trim().toLocaleLowerCase("tr");
  const filtered = needle
    ? people.filter(
        (person) =>
          person.name.toLocaleLowerCase("tr").includes(needle) ||
          person.teamName.toLocaleLowerCase("tr").includes(needle),
      )
    : [...people];
  const byName = (a: InventoryPerson, b: InventoryPerson) => a.name.localeCompare(b.name, "tr");
  if (sort === "gap") return filtered.sort((a, b) => byNullableDesc(a.gap, b.gap) || byName(a, b));
  if (sort === "end") return filtered.sort((a, b) => byNullableDesc(a.end, b.end) || byName(a, b));
  return filtered.sort(byName);
}
