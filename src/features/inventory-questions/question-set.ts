// Loading and saving an iteration's inventory question set (CU-z8r3fece71 AC7–AC9).
// Rules only: the real `deps` are in data.ts and actions.ts.
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import {
  iterationIdSchema,
  type QuestionInput,
  type QuestionPayload,
  questionSetSchema,
  toQuestionInput,
} from "./schemas";

export const QUESTION_SET_MESSAGES = {
  iterationNotFound: "İterasyon bulunamadı. Sayfayı yenileyip yeniden seçin.",
  invalidForm: "Formdaki hataları düzeltin.",
  loadFailed: "Envanter soruları yüklenemedi. Lütfen sayfayı yenileyin.",
  saveFailed: "Envanter soruları kaydedilemedi. Lütfen tekrar deneyin.",
  locked:
    "Bu iterasyonda envanter cevabı aktarılmış ya da bir envanter dönemi başlamış. Sorular artık değiştirilemez.",
} as const;

export const QUESTION_SET_PATH = "/envanter-sorulari";

export type Iteration = { id: number; name: string; startsOn: string; endsOn: string };

export type QuestionSetPageData = {
  iterations: Iteration[];
  /** Null only when there is no iteration. */
  selectedId: number | null;
  isLocked: boolean;
  /** Empty when the iteration has no set yet. */
  questions: QuestionInput[];
};

type Authorization = { ok: true } | { ok: false; message: string };

export interface LoadQuestionSetDeps {
  authorize(): Promise<Authorization>;
  listIterations(): Promise<Iteration[]>;
  /** The set with its questions as a raw row; null when there is none. */
  getSet(iterationId: number): Promise<unknown>;
  /** Turkey date, YYYY-MM-DD. */
  today(): string;
  logError(error: unknown): void;
}

// The tables are not in src/types/database.ts yet, so the row is checked here.
const setRowSchema = z.object({
  locked_at: z.string().nullable(),
  inventory_set_questions: z.array(
    z.object({
      position: z.number(),
      section: z.string(),
      body: z.string(),
      question_type: z.enum(["multiple_choice", "open_ended"]),
      allow_multiple: z.boolean(),
      is_scored: z.boolean(),
      options: z.array(z.object({ label: z.string(), score: z.number().nullable() })),
    }),
  ),
});

export async function loadQuestionSet(
  requestedId: unknown,
  deps: LoadQuestionSetDeps,
): Promise<ActionResult<QuestionSetPageData>> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    const iterations = (await deps.listIterations()).toSorted((a, b) =>
      b.startsOn.localeCompare(a.startsOn),
    );
    const selectedId = pickIteration(iterations, requestedId, deps.today());
    const row = selectedId === null ? null : await deps.getSet(selectedId);
    const set = row === null ? null : setRowSchema.parse(row);

    return {
      ok: true,
      data: {
        iterations,
        selectedId,
        isLocked: set !== null && set.locked_at !== null,
        questions: (set?.inventory_set_questions ?? [])
          .toSorted((a, b) => a.position - b.position)
          .map(toQuestionInput),
      },
    };
  } catch (error) {
    deps.logError(error);
    return { ok: false, message: QUESTION_SET_MESSAGES.loadFailed };
  }
}

/** The iteration of the address, else the one running today, else the newest. */
function pickIteration(
  iterations: readonly Iteration[],
  requestedId: unknown,
  today: string,
): number | null {
  const requested = iterationIdSchema.safeParse(requestedId);
  const selected =
    iterations.find((item) => requested.success && item.id === requested.data) ??
    iterations.find((item) => item.startsOn <= today && today <= item.endsOn) ??
    iterations[0];
  return selected?.id ?? null;
}

export interface SaveQuestionSetDeps {
  authorize(): Promise<Authorization>;
  /** deg360.save_inventory_question_set: replaces the whole set and refreshes draft periods. */
  saveSet(iterationId: number, questions: QuestionPayload[]): Promise<void>;
  logError(error: unknown): void;
}

/** Raised by the save function with a Turkish message for the user (locked set, a manual question…). */
const RAISE_EXCEPTION = "P0001";

export async function saveQuestionSet(
  iterationId: unknown,
  input: unknown,
  deps: SaveQuestionSetDeps,
): Promise<ActionResult> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    const id = iterationIdSchema.safeParse(iterationId);
    if (!id.success) return { ok: false, message: QUESTION_SET_MESSAGES.iterationNotFound };
    const parsed = questionSetSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: QUESTION_SET_MESSAGES.invalidForm };

    await deps.saveSet(id.data, parsed.data);
    return { ok: true, data: undefined };
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === RAISE_EXCEPTION) {
      return { ok: false, message: error.message };
    }
    deps.logError(error);
    return { ok: false, message: QUESTION_SET_MESSAGES.saveFailed };
  }
}
