// Pure business rules for competency management.
// No database imports here: Supabase access is injected via `deps` (see data.ts).
import type { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import {
  competencyFormSchema,
  normalizeCompetencyName,
  setCompetencyActiveSchema,
  updateCompetencySchema,
  type CompetencyItem,
  type CompetencyType,
} from "./schemas";

export type Authorize = () => Promise<{ ok: true; userId: string } | { ok: false; message: string }>;

export type CompetencyNameRow = { id: string; name: string };

export type CompetencyWriteValues = {
  name: string;
  type: CompetencyType;
  description: string | null;
};

export const COMPETENCY_MESSAGES = {
  loadFailed: "Yetkinlikler yüklenemedi. Lütfen sayfayı yenileyin.",
  invalidForm: "Formda düzeltilmesi gereken alanlar var.",
  duplicateName: "Bu adda bir yetkinlik zaten var.",
  notFound: "Yetkinlik bulunamadı. Silinmiş veya erişiminiz olmayabilir.",
  createFailed: "Yetkinlik eklenemedi. Lütfen tekrar deneyin.",
  updateFailed: "Yetkinlik güncellenemedi. Lütfen tekrar deneyin.",
  toggleFailed: "Yetkinlik durumu güncellenemedi. Lütfen tekrar deneyin.",
} as const;

/** Active competencies first, then alphabetical order in Turkish. */
export function sortCompetencies(items: readonly CompetencyItem[]): CompetencyItem[] {
  return [...items].sort(
    (a, b) => Number(b.isActive) - Number(a.isActive) || a.name.localeCompare(b.name, "tr"),
  );
}

/** Detects Postgres unique constraint violation (23505). */
export function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "23505"
  );
}

function toFieldErrors(error: z.ZodError): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "");
    if (!key) continue;
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return fieldErrors;
}

export interface LoadCompetenciesDeps {
  authorize: Authorize;
  listCompetencies(): Promise<CompetencyItem[]>;
  logError?(error: unknown): void;
}

export async function loadCompetencies(
  deps: LoadCompetenciesDeps,
): Promise<ActionResult<CompetencyItem[]>> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return auth;

    const rows = await deps.listCompetencies();
    return { ok: true, data: sortCompetencies(rows) };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: COMPETENCY_MESSAGES.loadFailed };
  }
}

export interface CreateCompetencyDeps {
  authorize: Authorize;
  listCompetencyNames(): Promise<CompetencyNameRow[]>;
  insertCompetency(values: CompetencyWriteValues): Promise<CompetencyItem>;
  logError?(error: unknown): void;
}

export async function createCompetency(
  input: unknown,
  deps: CreateCompetencyDeps,
): Promise<ActionResult<CompetencyItem>> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return auth;

    const parsed = competencyFormSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        message: COMPETENCY_MESSAGES.invalidForm,
        fieldErrors: toFieldErrors(parsed.error),
      };
    }

    const normalized = normalizeCompetencyName(parsed.data.name);
    const existing = await deps.listCompetencyNames();
    if (existing.some((row) => normalizeCompetencyName(row.name) === normalized)) {
      return {
        ok: false,
        message: COMPETENCY_MESSAGES.duplicateName,
        fieldErrors: { name: [COMPETENCY_MESSAGES.duplicateName] },
      };
    }

    const created = await deps.insertCompetency({
      name: parsed.data.name,
      type: parsed.data.type,
      description: parsed.data.description || null,
    });
    return { ok: true, data: created };
  } catch (error) {
    if (isUniqueViolation(error)) {
      return {
        ok: false,
        message: COMPETENCY_MESSAGES.duplicateName,
        fieldErrors: { name: [COMPETENCY_MESSAGES.duplicateName] },
      };
    }
    deps.logError?.(error);
    return { ok: false, message: COMPETENCY_MESSAGES.createFailed };
  }
}

export interface UpdateCompetencyDeps {
  authorize: Authorize;
  listCompetencyNames(): Promise<CompetencyNameRow[]>;
  updateCompetency(id: string, values: CompetencyWriteValues): Promise<CompetencyItem | null>;
  logError?(error: unknown): void;
}

export async function updateCompetency(
  input: unknown,
  deps: UpdateCompetencyDeps,
): Promise<ActionResult<CompetencyItem>> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return auth;

    const parsed = updateCompetencySchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        message: COMPETENCY_MESSAGES.invalidForm,
        fieldErrors: toFieldErrors(parsed.error),
      };
    }

    const normalized = normalizeCompetencyName(parsed.data.name);
    const existing = await deps.listCompetencyNames();
    if (
      existing.some(
        (row) => row.id !== parsed.data.id && normalizeCompetencyName(row.name) === normalized,
      )
    ) {
      return {
        ok: false,
        message: COMPETENCY_MESSAGES.duplicateName,
        fieldErrors: { name: [COMPETENCY_MESSAGES.duplicateName] },
      };
    }

    const updated = await deps.updateCompetency(parsed.data.id, {
      name: parsed.data.name,
      type: parsed.data.type,
      description: parsed.data.description || null,
    });
    if (!updated) {
      return { ok: false, message: COMPETENCY_MESSAGES.notFound };
    }
    return { ok: true, data: updated };
  } catch (error) {
    if (isUniqueViolation(error)) {
      return {
        ok: false,
        message: COMPETENCY_MESSAGES.duplicateName,
        fieldErrors: { name: [COMPETENCY_MESSAGES.duplicateName] },
      };
    }
    deps.logError?.(error);
    return { ok: false, message: COMPETENCY_MESSAGES.updateFailed };
  }
}

export interface ToggleCompetencyDeps {
  authorize: Authorize;
  setActive(id: string, isActive: boolean): Promise<CompetencyItem | null>;
  logError?(error: unknown): void;
}

export async function setCompetencyActive(
  input: unknown,
  deps: ToggleCompetencyDeps,
): Promise<ActionResult<CompetencyItem>> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return auth;

    const parsed = setCompetencyActiveSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, message: COMPETENCY_MESSAGES.invalidForm };
    }

    const updated = await deps.setActive(parsed.data.id, parsed.data.isActive);
    if (!updated) {
      return { ok: false, message: COMPETENCY_MESSAGES.notFound };
    }
    return { ok: true, data: updated };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: COMPETENCY_MESSAGES.toggleFailed };
  }
}
