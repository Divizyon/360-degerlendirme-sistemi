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
export const FOREIGN_KEY_VIOLATION = "23503";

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
  /**
   * Bank questions (archived too) and period questions that point at this
   * competency. Any of them blocks a delete (foreign keys, ON DELETE NO ACTION);
   * results can block it too, which only the database knows (23503).
   */
  linkedRecordCount: number;
};

/** A row that points at a competency, for the "Bağlı soru" count and the delete check. */
export type CompetencyLink = { competencyId: string; kind: "bank_question" | "archived_bank_question" | "period_question" };

export type CompetencyListPage = {
  filter: CompetencyFilter;
  items: CompetencyListItem[];
  /** All active competencies (the footer note), whatever the filter. */
  activeCount: number;
  /** Shows "+ Yeni yetkinlik" (the action checks again). */
  canCreate: boolean;
  /** Shows "Pasif yap / Aktif yap" (the action checks again). Missing = false. */
  canEdit?: boolean;
  /** Shows "Sil" (the action checks again). Missing = false. */
  canDelete?: boolean;
};

export type CompetencyDetail = {
  competency: CompetencyListItem;
  questions: LinkedQuestionRow[];
  /** Shows "Düzenle" and "Pasif yap / Aktif yap" (the actions check again). */
  canEdit: boolean;
  /** Shows "Sil" (the action checks again). Missing = false. */
  canDelete?: boolean;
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

/** Links → not-archived bank questions and all linked records per competency. */
export function countLinks(links: readonly CompetencyLink[]): {
  questions: Map<string, number>;
  linked: Map<string, number>;
} {
  const questions = new Map<string, number>();
  const linked = new Map<string, number>();
  for (const link of links) {
    linked.set(link.competencyId, (linked.get(link.competencyId) ?? 0) + 1);
    if (link.kind === "bank_question") questions.set(link.competencyId, (questions.get(link.competencyId) ?? 0) + 1);
  }
  return { questions, linked };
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

function toItems(rows: readonly CompetencyRow[], links: readonly CompetencyLink[]): CompetencyListItem[] {
  const codes = deriveCompetencyCodes(rows);
  const { questions, linked } = countLinks(links);
  return [...rows].sort(byCreation).map((row) => ({
    ...row,
    code: codes.get(row.id) ?? "",
    questionCount: questions.get(row.id) ?? 0,
    linkedRecordCount: linked.get(row.id) ?? 0,
  }));
}

// -------------------------------------------------------------------- list

export interface LoadCompetencyListDeps {
  /** Session, program team role and competencies:read. */
  authorize: Authorize;
  /** Only decide which buttons are shown; not gates. */
  canCreate(): Promise<boolean>;
  canEdit?(): Promise<boolean>;
  canDelete?(): Promise<boolean>;
  listCompetencies(): Promise<CompetencyRow[]>;
  /** Bank questions (archived marked) and period questions with their competency. */
  listLinks(): Promise<CompetencyLink[]>;
  logError?(error: unknown): void;
}

export async function loadCompetencyList(
  filter: CompetencyFilter,
  deps: LoadCompetencyListDeps,
): Promise<ActionResult<CompetencyListPage>> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    const [rows, links, canCreate, canEdit, canDelete] = await Promise.all([
      deps.listCompetencies(),
      deps.listLinks(),
      deps.canCreate(),
      deps.canEdit?.() ?? false,
      deps.canDelete?.() ?? false,
    ]);
    const all = toItems(rows, links);
    return {
      ok: true,
      data: {
        filter,
        items: filterCompetencies(all, filter),
        activeCount: all.filter((item) => item.isActive).length,
        canCreate,
        canEdit,
        canDelete,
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
  /** Only decide which buttons are shown; not gates. */
  canEdit(): Promise<boolean>;
  canDelete?(): Promise<boolean>;
  /** Every competency: the code needs the whole order. */
  listCompetencies(): Promise<CompetencyRow[]>;
  /** Not-archived bank questions of this competency, newest first. */
  listLinkedQuestions(competencyId: string): Promise<LinkedQuestionRow[]>;
  /** Links of this competency (the delete check). Missing = none counted. */
  listLinks?(competencyId: string): Promise<CompetencyLink[]>;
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

    const [questions, links, canEdit, canDelete] = await Promise.all([
      deps.listLinkedQuestions(id),
      deps.listLinks?.(id) ?? [],
      deps.canEdit(),
      deps.canDelete?.() ?? false,
    ]);
    // The shown count is the listed questions; the other links only decide the delete check.
    const otherLinks = links.filter((link) => link.kind !== "bank_question");
    const questionLinks = questions.map((): CompetencyLink => ({ competencyId: id, kind: "bank_question" }));
    const competency = toItems(rows, [...questionLinks, ...otherLinks]).find((item) => item.id === id);
    if (!competency) return { ok: false, message: COMPETENCY_MESSAGES.notFound };
    return { ok: true, data: { competency, questions, canEdit, canDelete } };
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

// ------------------------------------------------------ active / delete

const idSchema = z.object({ id: z.guid() });
const activeSchema = z.object({ id: z.guid(), isActive: z.boolean() });

export interface SetCompetencyActiveDeps {
  /** Session, program team role and competencies:update. */
  authorize: Authorize;
  /** Returns false when no row has this id. Throws with `code` on failure. */
  setActive(id: string, isActive: boolean): Promise<boolean>;
  logError?(error: unknown): void;
}

/** "Pasif yap" / "Aktif yap": one click, no confirmation (the edit form has the same box). */
export async function setCompetencyActive(input: unknown, deps: SetCompetencyActiveDeps): Promise<ActionResult> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };
    const parsed = activeSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: COMPETENCY_MESSAGES.notFound };
    try {
      const changed = await deps.setActive(parsed.data.id, parsed.data.isActive);
      return changed ? { ok: true, data: undefined } : { ok: false, message: COMPETENCY_MESSAGES.notFound };
    } catch (error) {
      if (errorCode(error) === INSUFFICIENT_PRIVILEGE) {
        deps.logError?.(error);
        return { ok: false, message: COMPETENCY_MESSAGES.forbidden };
      }
      throw error;
    }
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: COMPETENCY_MESSAGES.statusFailed };
  }
}

export interface DeleteCompetencyDeps {
  /** Session, program team role and competencies:delete. */
  authorize: Authorize;
  /** Returns false when no row was deleted. Throws with `code` (e.g. "23503") on failure. */
  deleteCompetency(id: string): Promise<boolean>;
  logError?(error: unknown): void;
}

/**
 * Deletes a competency for good. A competency with linked questions or past
 * evaluations cannot be deleted: the database refuses it (23503), and the
 * message suggests making it passive instead.
 */
export async function deleteCompetency(input: unknown, deps: DeleteCompetencyDeps): Promise<ActionResult> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };
    const parsed = idSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: COMPETENCY_MESSAGES.notFound };
    try {
      const deleted = await deps.deleteCompetency(parsed.data.id);
      return deleted ? { ok: true, data: undefined } : { ok: false, message: COMPETENCY_MESSAGES.notFound };
    } catch (error) {
      const code = errorCode(error);
      if (code === FOREIGN_KEY_VIOLATION) return { ok: false, message: COMPETENCY_MESSAGES.inUse };
      if (code === INSUFFICIENT_PRIVILEGE) {
        deps.logError?.(error);
        return { ok: false, message: COMPETENCY_MESSAGES.forbidden };
      }
      throw error;
    }
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: COMPETENCY_MESSAGES.deleteFailed };
  }
}

function errorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) return undefined;
  const { code } = error as { code: unknown };
  return typeof code === "string" ? code : undefined;
}
