// The participant's form as a whole (US 1.5.1): opening it, getting back the saved answers,
// and sending it. One answer is saved by submit-response.ts; this file is the rest.
// Business rules only; the real `deps` are in `assignment-actions.ts`.
//
// The participant has no write access to the assignment table. The three database
// functions below are the only way: open_assignment (first opening, status Taslak),
// get_my_responses (own saved answers, to continue where the person stopped) and
// submit_assignment (status Gönderildi; refused after the end time or a second time).

import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import type { Database } from "@/types/database";

export type SavedAnswer = Database["deg360"]["Functions"]["get_my_responses"]["Returns"][number];

export const ASSIGNMENT_FORM_MESSAGES = {
  invalid: "Görev bilgisi geçersiz.",
  forbidden: "Bu formu görme ya da gönderme yetkiniz yok.",
  openFailed: "Form açılamadı. Lütfen tekrar deneyin.",
  loadFailed: "Kayıtlı cevaplarınız yüklenemedi. Lütfen tekrar deneyin.",
  submitFailed: "Form gönderilemedi. Lütfen tekrar deneyin.",
} as const;

/** Postgres error codes the form functions raise on purpose. */
const INSUFFICIENT_PRIVILEGE = "42501";
/** "Dönem kapandı." and "Bu form zaten gönderildi.": the database message is written for the person. */
const RULE_REFUSED = "P0001";

const assignmentIdSchema = z.guid({ error: ASSIGNMENT_FORM_MESSAGES.invalid });

export interface AssignmentFormDeps {
  /** Session and role check (ADR-0005), the first step. Every role can be a rater. */
  authorize(): Promise<{ ok: true } | { ok: false; message: string }>;
  /** Calls deg360.open_assignment. Must throw an error carrying `code` and `message` on failure. */
  open(assignmentId: string): Promise<void>;
  /** Calls deg360.get_my_responses. */
  getMyResponses(assignmentId: string): Promise<SavedAnswer[]>;
  /** Calls deg360.submit_assignment. Must throw an error carrying `code` and `message` on failure. */
  submit(assignmentId: string): Promise<void>;
  logError?(error: unknown): void;
}

export function openAssignment(input: unknown, deps: AssignmentFormDeps): Promise<ActionResult> {
  return run(input, deps, ASSIGNMENT_FORM_MESSAGES.openFailed, async (id) => {
    await deps.open(id);
  });
}

export function submitAssignment(input: unknown, deps: AssignmentFormDeps): Promise<ActionResult> {
  return run(input, deps, ASSIGNMENT_FORM_MESSAGES.submitFailed, async (id) => {
    await deps.submit(id);
  });
}

export function loadMyResponses(
  input: unknown,
  deps: AssignmentFormDeps,
): Promise<ActionResult<SavedAnswer[]>> {
  return run(input, deps, ASSIGNMENT_FORM_MESSAGES.loadFailed, (id) => deps.getMyResponses(id));
}

async function run<T>(
  input: unknown,
  deps: AssignmentFormDeps,
  failedMessage: string,
  call: (assignmentId: string) => Promise<T>,
): Promise<ActionResult<T>> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return auth;

    const id = assignmentIdSchema.safeParse(input);
    if (!id.success) return { ok: false, message: ASSIGNMENT_FORM_MESSAGES.invalid };

    try {
      return { ok: true, data: await call(id.data) };
    } catch (error) {
      if (hasCode(error, INSUFFICIENT_PRIVILEGE)) {
        return { ok: false, message: ASSIGNMENT_FORM_MESSAGES.forbidden };
      }
      if (hasCode(error, RULE_REFUSED) && error instanceof Error && error.message) {
        return { ok: false, message: error.message };
      }
      throw error;
    }
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: failedMessage };
  }
}

function hasCode(error: unknown, code: string): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === code;
}
