"use server";

// Server Actions for the question bank. Kept thin: the rules (permission
// first, then validation) live in question-bank.ts.
import "server-only";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/action-result";

import { createDeps } from "./data";
import { updateBankQuestion } from "./question-bank";
import { QUESTION_BANK_PATH } from "./schemas";

export async function updateBankQuestionAction(input: unknown): Promise<ActionResult> {
  const result = await updateBankQuestion(input, createDeps("update", "[updateBankQuestionAction]"));
  if (result.ok) revalidatePath(QUESTION_BANK_PATH);
  return result;
}
