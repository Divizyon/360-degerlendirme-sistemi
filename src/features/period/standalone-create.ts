// "Sprintten bağımsız değerlendirme" create screen (045): /donemler/yeni?tur=bagimsiz.
// Pure rules only (form options, audience count, summary, suggested name, what can
// be saved). The database comes in through `deps` (standalone-create-data.ts).
//
// Saving is honest about the schema: only "Ana Envanter + Kendisi" maps onto an
// existing period kind (a baseline inventory period, created as a draft by
// createPeriodAction, which needs one sprint and one squad). Every other
// combination is a preview only.

import type { ActionResult } from "@/lib/action-result";
import type { AllRaterType } from "@/lib/rater-types";

import { pickSelectedIteration, type IterationRow } from "./load-period-list";
import type { PeriodAuthorization } from "./period-access";
import { periodListHref, type SearchParams } from "./period-list-filters";
import { DEFAULT_PEER_COUNT, type PeriodFormInput } from "./schemas";
import { sprintDisplayName, sprintOrdinals } from "./sprint-ordinal";

/**
 * True for `/donemler/yeni?tur=bagimsiz`. The older `?kaynak=…` links keep
 * opening the wizard with that source preselected.
 */
export function isStandaloneCreateRequest(params: SearchParams): boolean {
  const tur = Array.isArray(params.tur) ? params.tur[0] : params.tur;
  return tur === "bagimsiz";
}

// ---------------------------------------------------------------------------
// Data shapes

/** Rater types offered as ready forms, in screen order (prototype types included). */
export const STANDALONE_TYPE_FORMS = [
  { raterType: "progress_survey", name: "İlerleme anketi", description: "Sprint ilerlemesini sorar" },
  { raterType: "self", name: "Öz değerlendirme", description: "Kişi kendini değerlendirir" },
  { raterType: "teammate", name: "Akran değerlendirmesi", description: "Squad arkadaşları birbirini değerlendirir" },
  { raterType: "lead", name: "Lead değerlendirmesi", description: "Lead üyeyi değerlendirir" },
  { raterType: "technical_lead", name: "Teknik değerlendirme", description: "Teknik liderlik üyeyi değerlendirir" },
  { raterType: "mentor", name: "Mentor değerlendirmesi", description: "Mentor üyeyi değerlendirir" },
] as const satisfies readonly { raterType: AllRaterType; name: string; description: string }[];

export const INVENTORY_FORM_ID = "inventory";

export type StandaloneForm = {
  /** "inventory" or the rater type of a type form. */
  id: string;
  name: string;
  description: string;
  questionCount: number;
};

export type StandaloneSprint = { id: number; label: string; startsOn: string | null; endsOn: string | null };
export type StandaloneSquad = { id: number; name: string; memberIds: string[] };
export type StandalonePerson = { id: string; name: string; squadName: string | null };

export type StandaloneCreateData = {
  iteration: { id: number; name: string } | null;
  forms: StandaloneForm[];
  sprints: StandaloneSprint[];
  squads: StandaloneSquad[];
  /** Sprint id → squads with a period in that sprint. */
  sprintSquadIds: Record<number, number[]>;
  /** Participants of the iteration's squads, by name. */
  people: StandalonePerson[];
  mentors: StandalonePerson[];
};

// ---------------------------------------------------------------------------
// Form state

export const AUDIENCE_MODES = ["all", "sprint", "squad", "person", "mentors"] as const;
export type AudienceMode = (typeof AUDIENCE_MODES)[number];

export const AUDIENCE_MODE_LABELS: Record<AudienceMode, string> = {
  all: "Bütün katılımcılar",
  sprint: "Sprint seç",
  squad: "Squad seç",
  person: "Kişi seç",
  mentors: "Mentorlar",
};

export const SUBJECTS = ["self", "each_other", "person", "program"] as const;
export type Subject = (typeof SUBJECTS)[number];

export const SUBJECT_OPTIONS: Record<Subject, { title: string; description: string }> = {
  self: { title: "Kendisi", description: "Herkes kendini değerlendirir" },
  each_other: {
    title: "Birbirleri",
    description: `Herkes aynı squad'dan en fazla ${DEFAULT_PEER_COUNT} kişiyi değerlendirir`,
  },
  person: { title: "Belirli bir kişi", description: "Seçtiğin kişi hakkında yanıt toplanır" },
  program: { title: "Program ya da etkinlik", description: "Bir kişi değil, deneyim değerlendirilir" },
};

export type StandaloneState = {
  formId: string | null;
  audienceMode: AudienceMode;
  sprintIds: number[];
  squadIds: number[];
  personIds: string[];
  subject: Subject | null;
  subjectPersonId: string | null;
  name: string;
  /** False until the user edits the name; then the suggestion stops following the form. */
  nameEdited: boolean;
  /** "YYYY-MM-DD" or "". */
  startsOn: string;
  endsOn: string;
};

export const INITIAL_STANDALONE_STATE: StandaloneState = {
  formId: null,
  audienceMode: "all",
  sprintIds: [],
  squadIds: [],
  personIds: [],
  subject: null,
  subjectPersonId: null,
  name: "",
  nameEdited: false,
  startsOn: "",
  endsOn: "",
};

// ---------------------------------------------------------------------------
// Rules

/** "Güz 2026 Dönemi" → "Güz 2026". */
export function iterationShortName(name: string): string {
  const trimmed = name.trim();
  const short = trimmed.replace(/\s+dönemi$/iu, "").trim();
  return short === "" ? trimmed : short;
}

/** "<Form adı> · <iterasyon kısa adı>", or "" until a form is chosen. */
export function suggestedEvaluationName(form: Pick<StandaloneForm, "name"> | null, iterationName: string | null): string {
  if (form === null) return "";
  const short = iterationName ? iterationShortName(iterationName) : "";
  return short === "" ? form.name : `${form.name} · ${short}`;
}

/** "53 soru" or "soru yok". */
export function questionCountLabel(count: number): string {
  return count > 0 ? `${count} soru` : "soru yok";
}

/** The people who would fill the form in, de-duplicated. */
export function audienceIds(state: StandaloneState, data: StandaloneCreateData): string[] {
  const squadsById = new Map(data.squads.map((squad) => [squad.id, squad]));
  const membersOf = (squadIds: readonly number[]) =>
    squadIds.flatMap((id) => squadsById.get(id)?.memberIds ?? []);

  switch (state.audienceMode) {
    case "all":
      return unique(data.people.map((person) => person.id));
    case "sprint":
      return unique(membersOf(state.sprintIds.flatMap((id) => data.sprintSquadIds[id] ?? [])));
    case "squad":
      return unique(membersOf(state.squadIds));
    case "person": {
      const known = new Set(data.people.map((person) => person.id));
      return unique(state.personIds.filter((id) => known.has(id)));
    }
    case "mentors":
      return unique(data.mentors.map((mentor) => mentor.id));
  }
}

export function audienceCount(state: StandaloneState, data: StandaloneCreateData): number {
  return audienceIds(state, data).length;
}

const MONTHS = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** "2026-12-23" → "23 Ara"; anything else → null. */
export function shortDateLabel(value: string): string | null {
  const match = DATE_ONLY.exec(value);
  if (!match) return null;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${day} ${MONTHS[month - 1]}`;
}

/** "23 Ara – 25 Ara", or "Seçilmedi". */
export function durationLabel(startsOn: string, endsOn: string): string {
  const start = shortDateLabel(startsOn);
  const end = shortDateLabel(endsOn);
  if (start && end) return `${start} – ${end}`;
  if (start) return `${start} – ?`;
  return "Seçilmedi";
}

export const RESULT_VIEWERS_LABEL = "Yalnız program ekibi";

export type StandaloneSummary = {
  form: string;
  audience: string;
  subject: string;
  duration: string;
  viewers: string;
};

export function standaloneSummary(state: StandaloneState, data: StandaloneCreateData): StandaloneSummary {
  const form = findForm(state.formId, data);
  const subjectPerson =
    state.subject === "person" && state.subjectPersonId
      ? findPerson(state.subjectPersonId, data)?.name ?? null
      : null;
  return {
    form: form?.name ?? "Seçilmedi",
    audience: `${audienceCount(state, data)} kişi`,
    subject:
      state.subject === null
        ? "Seçilmedi"
        : subjectPerson
          ? `${SUBJECT_OPTIONS.person.title}: ${subjectPerson}`
          : SUBJECT_OPTIONS[state.subject].title,
    duration: durationLabel(state.startsOn, state.endsOn),
    viewers: RESULT_VIEWERS_LABEL,
  };
}

/** Required fields still empty or wrong, in screen order (Turkish, shown under the summary). */
export function missingFields(state: StandaloneState, data: StandaloneCreateData): string[] {
  const missing: string[] = [];
  if (findForm(state.formId, data) === null) missing.push("Form seçin.");

  if (state.audienceMode === "sprint" && state.sprintIds.length === 0) missing.push("En az bir sprint seçin.");
  else if (state.audienceMode === "squad" && state.squadIds.length === 0) missing.push("En az bir squad seçin.");
  else if (state.audienceMode === "person" && state.personIds.length === 0) missing.push("En az bir kişi seçin.");
  else if (audienceCount(state, data) === 0) missing.push("Dolduracak kimse yok.");

  if (state.subject === null) missing.push("Değerlendirme konusunu seçin.");
  else if (state.subject === "person" && (state.subjectPersonId === null || !findPerson(state.subjectPersonId, data))) {
    missing.push("Değerlendirilecek kişiyi seçin.");
  }

  if (state.name.trim() === "") missing.push("Değerlendirme adını yazın.");

  const start = shortDateLabel(state.startsOn);
  const end = shortDateLabel(state.endsOn);
  if (!start) missing.push("Açılış tarihini seçin.");
  if (!end) missing.push("Bitiş tarihini seçin.");
  if (start && end && state.endsOn <= state.startsOn) missing.push("Bitiş, açılıştan sonra olmalı.");
  return missing;
}

export const PREVIEW_ONLY_NOTE = "Bu form türü için kayıt sonraki sürümde.";
export const PREVIEW_ONLY_HINT = "Yalnız önizleme";
export const SEND_UNAVAILABLE_NOTE =
  "Envanter dönemi taslak olarak kaydedilir; cevaplar aktarılınca dönem sayfasından başlatılır.";

export type Saveability =
  | { kind: "incomplete"; missing: string[] }
  | { kind: "preview"; reason: string }
  | { kind: "inventory"; sprintId: number; squadId: number; sprintLabel: string; squadName: string };

/**
 * What "Taslak kaydet" can do. Only Ana Envanter + Kendisi maps onto the schema: an
 * inventory period belongs to one sprint and one squad, so exactly one squad must be
 * chosen and the opening date must fall inside one of the iteration's sprints.
 */
export function standaloneSaveability(state: StandaloneState, data: StandaloneCreateData): Saveability {
  const missing = missingFields(state, data);
  if (missing.length > 0) return { kind: "incomplete", missing };

  if (state.formId !== INVENTORY_FORM_ID || state.subject !== "self") {
    return { kind: "preview", reason: PREVIEW_ONLY_NOTE };
  }
  if (state.audienceMode !== "squad" || state.squadIds.length !== 1) {
    return {
      kind: "preview",
      reason: "Envanter dönemi tek bir squad için kaydedilir: “Squad seç” ile bir squad seçin.",
    };
  }
  const sprint = data.sprints.find(
    (item) =>
      item.startsOn !== null &&
      item.endsOn !== null &&
      item.startsOn <= state.startsOn &&
      state.startsOn <= item.endsOn,
  );
  if (!sprint) {
    return { kind: "preview", reason: "Envanter dönemi bir sprinte bağlanır: açılış tarihi bir sprintin içinde olmalı." };
  }
  const squad = data.squads.find((item) => item.id === state.squadIds[0]);
  if (!squad) return { kind: "preview", reason: PREVIEW_ONLY_NOTE };
  return { kind: "inventory", sprintId: sprint.id, squadId: squad.id, sprintLabel: sprint.label, squadName: squad.name };
}

/** Input for createPeriodAction (Turkey time; opens 09:00, closes 23:59). */
export function toCreatePeriodInput(
  state: Pick<StandaloneState, "startsOn" | "endsOn">,
  target: Extract<Saveability, { kind: "inventory" }>,
): PeriodFormInput {
  return {
    source: "baseline_inventory",
    sprintId: String(target.sprintId),
    teamId: String(target.squadId),
    startsAt: `${state.startsOn}T09:00`,
    endsAt: `${state.endsOn}T23:59`,
  };
}

/** Back link: "← Güz 2026 Dönemi" → its period list. */
export function standaloneBackLink(iteration: { id: number; name: string } | null): { href: string; label: string } {
  if (iteration === null) return { href: periodListHref({}), label: "Değerlendirme dönemleri" };
  return {
    href: periodListHref({ iterationId: iteration.id }),
    label: iteration.name.trim() || "Değerlendirme dönemleri",
  };
}

/** Case- and Turkish-insensitive name filter for the person list. */
export function filterPeople(people: readonly StandalonePerson[], query: string): StandalonePerson[] {
  const needle = query.trim().toLocaleLowerCase("tr");
  if (needle === "") return [...people];
  return people.filter(
    (person) =>
      person.name.toLocaleLowerCase("tr").includes(needle) ||
      (person.squadName?.toLocaleLowerCase("tr").includes(needle) ?? false),
  );
}

function findForm(id: string | null, data: StandaloneCreateData): StandaloneForm | null {
  return id === null ? null : data.forms.find((form) => form.id === id) ?? null;
}

function findPerson(id: string, data: StandaloneCreateData): StandalonePerson | null {
  return data.people.find((person) => person.id === id) ?? data.mentors.find((mentor) => mentor.id === id) ?? null;
}

function unique<T>(values: readonly T[]): T[] {
  return [...new Set(values)];
}

// ---------------------------------------------------------------------------
// Loading

/** Raw rows the loader turns into StandaloneCreateData. */
export type StandaloneSprintRow = { id: number; name: string; startsOn: string | null; endsOn: string | null };
export type StandalonePeriodRow = { sprintId: number; teamId: number };
export type StandaloneSquadRow = { id: number; name: string };
export type StandaloneMemberRow = { squadId: number; userId: string };
export type StandaloneUserRow = { id: string; name: string; surname: string };

export interface LoadStandaloneCreateDeps {
  /** Session, role and `periods:create` permission (program team). */
  authorize(): Promise<PeriodAuthorization>;
  listIterations(): Promise<IterationRow[]>;
  listSprints(iterationId: number): Promise<StandaloneSprintRow[]>;
  /** Sprint periods (source = system) of the given sprints. */
  listSprintPeriods(sprintIds: readonly number[]): Promise<StandalonePeriodRow[]>;
  listSquads(squadIds: readonly number[]): Promise<StandaloneSquadRow[]>;
  /** Active `uye` members of the squads. */
  listSquadMembers(squadIds: readonly number[]): Promise<StandaloneMemberRow[]>;
  /** User ids with an active mentor role in this app. */
  listMentorIds(now: Date): Promise<string[]>;
  listUsers(ids: readonly string[]): Promise<StandaloneUserRow[]>;
  /** Questions in the iteration's inventory question set (0 without a set). */
  countInventoryQuestions(iterationId: number): Promise<number>;
  /** Distinct question texts per rater type in the given sprint periods. */
  countSprintQuestionsByType(sprintIds: readonly number[]): Promise<Partial<Record<string, number>>>;
  logError?(error: unknown): void;
}

export const STANDALONE_MESSAGES = {
  unexpected: "Değerlendirme bilgileri yüklenemedi. Lütfen sayfayı yenileyin.",
} as const;

export async function loadStandaloneCreate(
  deps: LoadStandaloneCreateDeps,
  requestedIterationId: number | undefined,
  now: Date = new Date(),
): Promise<ActionResult<StandaloneCreateData>> {
  try {
    // 1. Permission before any data.
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    // 2. The iteration: requested, else the one covering today, else the newest.
    const iterationRow = pickSelectedIteration(await deps.listIterations(), requestedIterationId, now);
    if (iterationRow === null) {
      return {
        ok: true,
        data: { iteration: null, forms: [], sprints: [], squads: [], sprintSquadIds: {}, people: [], mentors: [] },
      };
    }

    // 3. Its sprints, their periods (→ squads), the squads' members, mentors.
    const sprintRows = await deps.listSprints(iterationRow.id);
    const sprintIds = sprintRows.map((row) => row.id);
    const [periodRows, mentorIds, inventoryCount, typeCounts] = await Promise.all([
      deps.listSprintPeriods(sprintIds),
      deps.listMentorIds(now),
      deps.countInventoryQuestions(iterationRow.id),
      deps.countSprintQuestionsByType(sprintIds),
    ]);

    const sprintSquadIds: Record<number, number[]> = {};
    for (const row of periodRows) {
      const list = (sprintSquadIds[row.sprintId] ??= []);
      if (!list.includes(row.teamId)) list.push(row.teamId);
    }
    const squadIds = unique(periodRows.map((row) => row.teamId));
    const [squadRows, memberRows] = await Promise.all([
      deps.listSquads(squadIds),
      deps.listSquadMembers(squadIds),
    ]);
    const userRows = await deps.listUsers(unique([...memberRows.map((row) => row.userId), ...mentorIds]));

    return {
      ok: true,
      data: buildStandaloneCreateData({
        iteration: iterationRow,
        sprintRows,
        sprintSquadIds,
        squadRows,
        memberRows,
        mentorIds,
        userRows,
        inventoryCount,
        typeCounts,
      }),
    };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: STANDALONE_MESSAGES.unexpected };
  }
}

export function buildStandaloneCreateData(input: {
  iteration: Pick<IterationRow, "id" | "name">;
  sprintRows: readonly StandaloneSprintRow[];
  sprintSquadIds: Record<number, number[]>;
  squadRows: readonly StandaloneSquadRow[];
  memberRows: readonly StandaloneMemberRow[];
  mentorIds: readonly string[];
  userRows: readonly StandaloneUserRow[];
  inventoryCount: number;
  typeCounts: Partial<Record<string, number>>;
}): StandaloneCreateData {
  const userNames = new Map(
    input.userRows.map((row) => [row.id, `${row.name} ${row.surname}`.trim() || "—"]),
  );
  const squads: StandaloneSquad[] = [...input.squadRows]
    .sort((a, b) => a.name.localeCompare(b.name, "tr"))
    .map((row) => ({
      id: row.id,
      name: row.name,
      // Only active people (listUsers skips inactive ones) fill a form in.
      memberIds: unique(
        input.memberRows
          .filter((member) => member.squadId === row.id && userNames.has(member.userId))
          .map((member) => member.userId),
      ),
    }));
  const squadNameOf = new Map<string, string>();
  for (const squad of squads) for (const id of squad.memberIds) if (!squadNameOf.has(id)) squadNameOf.set(id, squad.name);

  const byName = (a: StandalonePerson, b: StandalonePerson) => a.name.localeCompare(b.name, "tr");
  const people = [...squadNameOf.keys()]
    .map((id) => ({ id, name: userNames.get(id) ?? "—", squadName: squadNameOf.get(id) ?? null }))
    .sort(byName);
  const mentors = unique(input.mentorIds)
    .filter((id) => userNames.has(id))
    .map((id) => ({ id, name: userNames.get(id) ?? "—", squadName: null }))
    .sort(byName);

  const ordinals = sprintOrdinals(input.sprintRows);
  const sprints = [...input.sprintRows]
    .sort((a, b) => (ordinals.get(a.id) ?? 0) - (ordinals.get(b.id) ?? 0))
    .map((row) => ({
      id: row.id,
      label: sprintDisplayName(ordinals.get(row.id) ?? null, row.name),
      startsOn: row.startsOn,
      endsOn: row.endsOn,
    }));

  const forms: StandaloneForm[] = [
    {
      id: INVENTORY_FORM_ID,
      name: "Ana Envanter",
      description: "Dönemin envanter soru seti",
      questionCount: input.inventoryCount,
    },
    ...STANDALONE_TYPE_FORMS.map((form) => ({
      id: form.raterType,
      name: form.name,
      description: form.description,
      questionCount: input.typeCounts[form.raterType] ?? 0,
    })),
  ];

  return {
    iteration: { id: input.iteration.id, name: input.iteration.name },
    forms,
    sprints,
    squads,
    sprintSquadIds: input.sprintSquadIds,
    people,
    mentors,
  };
}
