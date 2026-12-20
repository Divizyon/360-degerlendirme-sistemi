// Competencies page (Efe, 21 Ara): list, detail, create and update rules.
// No database here: Supabase comes in through `deps` (data.ts), so the rules
// are unit tested with fakes. RLS on deg360.competencies guards the writes too.
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import {
  COMPETENCY_MESSAGES,
  competencyFormSchema,
  type CompetencyFilter,
  type CompetencyType,
} from "./schemas";

/** Postgres error codes the rules react to. */
export const UNIQUE_VIOLATION = "23505";
export const INSUFFICIENT_PRIVILEGE = "42501";

export type Authorize = () => Promise<{ ok: true; userId: string } | { ok: false; message: string }>;

/** A row of deg360.competencies. */
export type CompetencyRow = {
  id: string;
  name: string;
  type: CompetencyType;
  description: string | null;
  isActive: boolean;
  createdAt: string;
};

/** A not-archived bank question, as the detail page lists it. */
export type LinkedQuestionRow = { id: string; body: string; questionType: string };

export type CompetencyListItem = CompetencyRow & {
  /**
   * "YT-01": a display code only. deg360.competencies has no code column, so it
   * is derived from the creation order (created_at, then name) and is not
   * permanent: it shifts when an older competency is deleted.
   */
  code: string;
  /** Not-archived bank questions of this competency. */
  questionCount: number;
};

export type CompetencyListPage = {
  filter: CompetencyFilter;
  items: CompetencyListItem[];
  /** All active competencies (the footer note), whatever the filter. */
  activeCount: number;
  /** Shows "+ Yeni yetkinlik" (the action checks again). */
  canCreate: boolean;
};

export type CompetencyDetail = {
  competency: CompetencyListItem;
  questions: LinkedQuestionRow[];
  /** Shows "Düzenle" (the action checks again). */
  canEdit: boolean;
};

const CODE_PREFIX = "YT-";

/** Creation order: created_at, then name (Turkish), then id. */
function byCreation(a: CompetencyRow, b: CompetencyRow): number {
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
  return a.name.localeCompare(b.name, "tr") || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/** id → "YT-01", "YT-02"… in creation order (at least two digits). */
export function deriveCompetencyCodes(rows: readonly CompetencyRow[]): Map<string, string> {
  return new Map(
    [...rows].sort(byCreation).map((row, index) => [row.id, `${CODE_PREFIX}${String(index + 1).padStart(2, "0")}`]),
  );
}

/** Bank question competency ids → count per competency. */
export function countQuestionsByCompetency(competencyIds: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const id of competencyIds) counts.set(id, (counts.get(id) ?? 0) + 1);
  return counts;
}

function normalize(text: string): string {
  return text.trim().toLocaleLowerCase("tr");
}

/** Name or code contains the text (Turkish case-insensitive) and the status matches. */
export function filterCompetencies<T extends Pick<CompetencyListItem, "name" | "code" | "isActive">>(
  items: readonly T[],
  filter: CompetencyFilter,
): T[] {
  const query = normalize(filter.query);
  return items.filter((item) => {
    if (filter.status === "active" && !item.isActive) return false;
    if (filter.status === "inactive" && item.isActive) return false;
    if (!query) return true;
    return normalize(item.name).includes(query) || normalize(item.code).includes(query);
  });
}

function toItems(rows: readonly CompetencyRow[], questionCompetencyIds: readonly string[]): CompetencyListItem[] {
  const codes = deriveCompetencyCodes(rows);
  const counts = countQuestionsByCompetency(questionCompetencyIds);
  return [...rows].sort(byCreation).map((row) => ({
    ...row,
    code: codes.get(row.id) ?? "",
    questionCount: counts.get(row.id) ?? 0,
  }));
}

// -------------------------------------------------------------------- list

export interface LoadCompetencyListDeps {
  /** Session, program team role and competencies:read. */
  authorize: Authorize;
  /** Only decides whether "+ Yeni yetkinlik" is shown; not a gate. */
  canCreate(): Promise<boolean>;
  listCompetencies(): Promise<CompetencyRow[]>;
  /** competency_id of every not-archived bank question. */
  listQuestionCompetencyIds(): Promise<string[]>;
  logError?(error: unknown): void;
}

export async function loadCompetencyList(
  filter: CompetencyFilter,
  deps: LoadCompetencyListDeps,
): Promise<ActionResult<CompetencyListPage>> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    const [rows, questionCompetencyIds, canCreate] = await Promise.all([
      deps.listCompetencies(),
      deps.listQuestionCompetencyIds(),
      deps.canCreate(),
    ]);
    const all = toItems(rows, questionCompetencyIds);
    return {
      ok: true,
      data: {
        filter,
        items: filterCompetencies(all, filter),
        activeCount: all.filter((item) => item.isActive).length,
        canCreate,
      },
    };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: COMPETENCY_MESSAGES.loadFailed };
  }
}

// ------------------------------------------------------------------ detail

export interface LoadCompetencyDetailDeps {
  authorize: Authorize;
  /** Only decides whether "Düzenle" is shown; not a gate. */
  canEdit(): Promise<boolean>;
  /** Every competency: the code needs the whole order. */
  listCompetencies(): Promise<CompetencyRow[]>;
  /** Not-archived bank questions of this competency, newest first. */
  listLinkedQuestions(competencyId: string): Promise<LinkedQuestionRow[]>;
  logError?(error: unknown): void;
}

export async function loadCompetencyDetail(
  id: string,
  deps: LoadCompetencyDetailDeps,
): Promise<ActionResult<CompetencyDetail>> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };
    if (!z.guid().safeParse(id).success) return { ok: false, message: COMPETENCY_MESSAGES.notFound };

    const rows = await deps.listCompetencies();
    const row = rows.find((item) => item.id === id);
    if (!row) return { ok: false, message: COMPETENCY_MESSAGES.notFound };

    const [questions, canEdit] = await Promise.all([deps.listLinkedQuestions(id), deps.canEdit()]);
    const competency = toItems(rows, questions.map(() => id)).find((item) => item.id === id);
    if (!competency) return { ok: false, message: COMPETENCY_MESSAGES.notFound };
    return { ok: true, data: { competency, questions, canEdit } };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: COMPETENCY_MESSAGES.loadFailed };
  }
}

// ----------------------------------------------------------- create/update

export type CompetencyWrite = {
  name: string;
  type: CompetencyType;
  description: string | null;
  is_active: boolean;
};

export interface SaveCompetencyDeps {
  /** Session, program team role and competencies:create (or :update). */
  authorize: Authorize;
  /** Throws an error carrying `code` (e.g. "23505") on failure. */
  insertCompetency(row: CompetencyWrite): Promise<{ id: string }>;
  /** Returns false when no row has this id. Throws with `code` on failure. */
  updateCompetency(id: string, row: CompetencyWrite): Promise<boolean>;
  logError?(error: unknown): void;
}

export async function createCompetency(
  input: unknown,
  deps: Pick<SaveCompetencyDeps, "authorize" | "insertCompetency" | "logError">,
): Promise<ActionResult<{ id: string }>> {
  return save(input, deps, async (row) => deps.insertCompetency(row));
}

export async function updateCompetency(
  id: unknown,
  input: unknown,
  deps: Pick<SaveCompetencyDeps, "authorize" | "updateCompetency" | "logError">,
): Promise<ActionResult<{ id: string }>> {
  return save(input, deps, async (row) => {
    const parsedId = z.guid().safeParse(id);
    if (!parsedId.success) return null;
    return (await deps.updateCompetency(parsedId.data, row)) ? { id: parsedId.data } : null;
  });
}

async function save(
  input: unknown,
  deps: { authorize: Authorize; logError?(error: unknown): void },
  write: (row: CompetencyWrite) => Promise<{ id: string } | null>,
): Promise<ActionResult<{ id: string }>> {
  try {
    // 1. Session, role and permission first (ADR-0005).
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    // 2. Same schema as the form.
    const parsed = competencyFormSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        message: COMPETENCY_MESSAGES.invalidForm,
        fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]>,
      };
    }
    const { name, type, description, isActive } = parsed.data;

    // 3. The write. A name taken meanwhile is a field error, not a crash.
    try {
      const result = await write({ name, type, description: description || null, is_active: isActive });
      if (!result) return { ok: false, message: COMPETENCY_MESSAGES.notFound };
      return { ok: true, data: result };
    } catch (error) {
      const code = errorCode(error);
      if (code === UNIQUE_VIOLATION) {
        return {
          ok: false,
          message: COMPETENCY_MESSAGES.duplicateName,
          fieldErrors: { name: [COMPETENCY_MESSAGES.duplicateName] },
        };
      }
      if (code === INSUFFICIENT_PRIVILEGE) {
        deps.logError?.(error);
        return { ok: false, message: COMPETENCY_MESSAGES.forbidden };
      }
      throw error;
    }
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: COMPETENCY_MESSAGES.saveFailed };
  }
}

function errorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) return undefined;
  const { code } = error as { code: unknown };
  return typeof code === "string" ? code : undefined;
}
