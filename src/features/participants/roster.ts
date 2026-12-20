// Pure rules of the "Katılımcılar" page: who is listed, as which kind of person,
// with which squad and role; filters from the address bar; sorting and counts.
// One flat list, no grouping (user, 20 Ara). No database access here.

import { PROGRAM_TEAM_TITLES } from "./program-team-titles";

/** ortak.users.squad_role values (participants only), in the organization chart's order. */
export const SQUAD_ROLES = ["product_owner", "tech_lead", "qa", "devops", "engineering"] as const;

export type SquadRole = (typeof SQUAD_ROLES)[number];

export const SQUAD_ROLE_LABELS: Record<SquadRole, string> = {
  product_owner: "Product Owner",
  tech_lead: "Tech Lead",
  qa: "QA",
  devops: "DevOps",
  engineering: "Engineering",
};

export function isSquadRole(value: unknown): value is SquadRole {
  return typeof value === "string" && (SQUAD_ROLES as readonly string[]).includes(value);
}

/** Kind of person; the same keys as the 360 app's roles (ortak.roles, app degerlendirme). */
export const PERSON_KINDS = ["katilimci", "program_ekibi", "direktor", "mentor"] as const;

export type PersonKind = (typeof PERSON_KINDS)[number];

export const PERSON_KIND_LABELS: Record<PersonKind, string> = {
  katilimci: "Katılımcı",
  program_ekibi: "Program ekibi",
  direktor: "Direktör",
  mentor: "Mentor",
};

/** Plural labels for the filter tabs. */
export const PERSON_KIND_TAB_LABELS: Record<PersonKind, string> = {
  katilimci: "Katılımcılar",
  program_ekibi: "Program ekibi",
  direktor: "Direktörler",
  mentor: "Mentorlar",
};

export function isPersonKind(value: unknown): value is PersonKind {
  return typeof value === "string" && (PERSON_KINDS as readonly string[]).includes(value);
}

export type Person = {
  id: string;
  name: string;
  surname: string;
  email: string;
  isActive: boolean;
  /** null when ortak.users.squad_role is empty or not a known value. */
  squadRole: SquadRole | null;
};

/** An ortak.squads row. Sprint squads (key "sprint-<id>", task 050) hold a sprint's participants. */
export type Squad = { id: number; key: string; name: string };

export const SPRINT_SQUAD_KEY_PREFIX = "sprint-";

/** True for a sprint's squad; false for the organization chart's (main) squads. */
export function isSprintSquad(squad: Pick<Squad, "key">): boolean {
  return squad.key.startsWith(SPRINT_SQUAD_KEY_PREFIX);
}

/** Main squads only (no sprint squads), in id order. */
export function mainSquads(squads: Squad[]): Squad[] {
  return squads.filter((squad) => !isSprintSquad(squad)).sort((a, b) => a.id - b.id);
}

/** An ortak.squad_members row; leftOn is null while the membership is active. */
export type Membership = { squadId: number; userId: string; memberRole: string; leftOn?: string | null };

function isActiveMembership(row: Membership): boolean {
  return row.leftOn === undefined || row.leftOn === null;
}

/** The person's role in the 360 app (ortak.user_roles, not expired). */
export type RoleAssignment = { userId: string; role: PersonKind };

export type RosterData = {
  squads: Squad[];
  memberships: Membership[];
  roles: RoleAssignment[];
  people: Person[];
};

export type RosterEntry = {
  person: Person;
  kind: PersonKind;
  /** Main squad names (participants and squad mentors); empty for others. */
  squads: string[];
  /** Only for participants. */
  squadRole: SquadRole | null;
  /** Job title (program team, fixed mapping); null when unknown. */
  title: string | null;
};

/** squad_members.member_role of a participant. */
export const PARTICIPANT_MEMBER_ROLE = "uye";
export const MENTOR_MEMBER_ROLE = "mentor";

export function fullName(person: Pick<Person, "name" | "surname">): string {
  return `${person.name} ${person.surname}`.trim();
}

/** Two initials for the avatar (first letter of the first name and of the surname). */
export function initials(person: Pick<Person, "name" | "surname">): string {
  return `${person.name.trim().charAt(0)}${person.surname.trim().charAt(0)}`.toLocaleUpperCase("tr-TR");
}

const TITLE_BY_EMAIL = new Map(PROGRAM_TEAM_TITLES.map((row) => [row.email, row.title]));

/**
 * One entry per person. The kind is the person's 360 role; a person without a
 * role who is an active squad member ("uye") is a participant (the Tribe people).
 * A passive person whose roles and memberships were ended ("Sil" → pasif) keeps
 * the kind of their last membership, so they stay on the list as "Pasif".
 * Anyone else is not listed. Sorted by name.
 */
export function buildRosterEntries(data: RosterData): RosterEntry[] {
  const squadName = new Map(mainSquads(data.squads).map((squad) => [squad.id, squad.name]));
  const roleByUser = new Map<string, PersonKind>();
  for (const row of data.roles) {
    if (!roleByUser.has(row.userId)) roleByUser.set(row.userId, row.role);
  }

  const entries: RosterEntry[] = [];
  for (const person of data.people) {
    const all = data.memberships.filter((row) => row.userId === person.id);
    const memberships = all.filter(isActiveMembership);
    const isSquadMember = memberships.some((row) => row.memberRole === PARTICIPANT_MEMBER_ROLE);
    const kind = roleByUser.get(person.id) ?? (isSquadMember ? "katilimci" : null) ?? endedKind(person, all);
    if (kind === null) continue;

    const squadMemberRole =
      kind === "katilimci" ? PARTICIPANT_MEMBER_ROLE : kind === "mentor" ? MENTOR_MEMBER_ROLE : null;
    const squads = memberships
      .filter((row) => row.memberRole === squadMemberRole)
      .map((row) => squadName.get(row.squadId))
      .filter((name): name is string => name !== undefined);

    entries.push({
      person,
      kind,
      squads,
      squadRole: kind === "katilimci" ? person.squadRole : null,
      title: TITLE_BY_EMAIL.get(person.email.toLowerCase()) ?? null,
    });
  }
  return entries.sort(compareByName);
}

/** Kind of a passive person from ended memberships ("uye" → participant, "mentor" → mentor). */
function endedKind(person: Person, memberships: Membership[]): PersonKind | null {
  if (person.isActive) return null;
  if (memberships.some((row) => row.memberRole === PARTICIPANT_MEMBER_ROLE)) return "katilimci";
  if (memberships.some((row) => row.memberRole === MENTOR_MEMBER_ROLE)) return "mentor";
  return null;
}

function compareByName(a: RosterEntry, b: RosterEntry): number {
  return (
    a.person.name.localeCompare(b.person.name, "tr-TR") ||
    a.person.surname.localeCompare(b.person.surname, "tr-TR") ||
    a.person.email.localeCompare(b.person.email, "en")
  );
}

export type RosterFilters = {
  /** null for all kinds. */
  kind: PersonKind | null;
  query: string;
  /** "Pasifleri göster"; off by default. */
  showInactive: boolean;
};

export type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Reads `?tur=`, `?q=` and `?pasif=1`; unknown values mean "all" / off. */
export function parseRosterFilters(params: SearchParams): RosterFilters {
  const kind = first(params.tur);
  return {
    kind: isPersonKind(kind) ? kind : null,
    query: (first(params.q) ?? "").trim().slice(0, 100),
    showInactive: first(params.pasif) === "1",
  };
}

function normalize(text: string): string {
  return text.toLocaleLowerCase("tr-TR");
}

export function matchesQuery(person: Person, query: string): boolean {
  if (query === "") return true;
  return normalize(fullName(person)).includes(normalize(query));
}

export function filterEntries(entries: RosterEntry[], filters: RosterFilters): RosterEntry[] {
  return entries.filter(
    (entry) =>
      (filters.kind === null || entry.kind === filters.kind) && matchesQuery(entry.person, filters.query),
  );
}

export type KindCounts = Record<PersonKind, number> & { all: number };

/** Count per kind (for the tabs). */
export function countByKind(entries: RosterEntry[]): KindCounts {
  const counts: KindCounts = { all: entries.length, katilimci: 0, program_ekibi: 0, direktor: 0, mentor: 0 };
  for (const entry of entries) counts[entry.kind] += 1;
  return counts;
}

/** Hides passive people unless "Pasifleri göster" is on (before kind tabs and search). */
export function visibleEntries(entries: RosterEntry[], showInactive: boolean): RosterEntry[] {
  return showInactive ? entries : entries.filter((entry) => entry.person.isActive);
}

/** List address for the given filters (tabs, toggle and "Temizle" keep the others). */
export function rosterHref(path: string, filters: RosterFilters): string {
  const params = new URLSearchParams();
  if (filters.kind) params.set("tur", filters.kind);
  if (filters.query) params.set("q", filters.query);
  if (filters.showInactive) params.set("pasif", "1");
  const text = params.toString();
  return text ? `${path}?${text}` : path;
}

export type SquadMembershipDetail = {
  squad: Squad;
  memberRole: string;
  joinedOn: string;
  leftOn: string | null;
};

export type PersonDetailData = {
  person: Person;
  /** 360 role, if any. */
  role: PersonKind | null;
  memberships: SquadMembershipDetail[];
  /** deg360.assignments counts (not removed); null when they could not be read. */
  assignmentCounts: { asRater: number; asRatee: number } | null;
};

export type PersonDetail = {
  person: Person;
  kind: PersonKind | null;
  title: string | null;
  /** Active main squads (participant "uye" / squad mentor "mentor"). */
  squads: { name: string; joinedOn: string }[];
  /** Only for participants. */
  squadRole: SquadRole | null;
  /** Active sprint squads (sprint participants). */
  sprints: string[];
  assignmentCounts: { asRater: number; asRatee: number } | null;
};

/** Same kind rule as the list; a person with neither role nor active membership has no kind. */
export function buildPersonDetail(data: PersonDetailData): PersonDetail {
  const active = data.memberships.filter((row) => row.leftOn === null);
  const isMember = active.some((row) => row.memberRole === PARTICIPANT_MEMBER_ROLE);
  const kind: PersonKind | null = data.role ?? (isMember ? "katilimci" : null);
  const mainRole =
    kind === "mentor" ? MENTOR_MEMBER_ROLE : kind === "katilimci" ? PARTICIPANT_MEMBER_ROLE : null;
  return {
    person: data.person,
    kind,
    title: TITLE_BY_EMAIL.get(data.person.email.toLowerCase()) ?? null,
    squads: active
      .filter((row) => !isSprintSquad(row.squad) && row.memberRole === mainRole)
      .sort((a, b) => a.squad.id - b.squad.id)
      .map((row) => ({ name: row.squad.name, joinedOn: row.joinedOn })),
    squadRole: kind === "katilimci" ? data.person.squadRole : null,
    sprints: active
      .filter((row) => isSprintSquad(row.squad) && row.memberRole === PARTICIPANT_MEMBER_ROLE)
      .map((row) => row.squad.name)
      .sort((a, b) => a.localeCompare(b, "tr-TR", { numeric: true })),
    assignmentCounts: data.assignmentCounts,
  };
}

/** The current main squad id of a participant (edit form default); null when none. */
export function currentMainSquadId(memberships: SquadMembershipDetail[]): number | null {
  const row = memberships.find(
    (item) => item.leftOn === null && item.memberRole === PARTICIPANT_MEMBER_ROLE && !isSprintSquad(item.squad),
  );
  return row ? row.squad.id : null;
}
