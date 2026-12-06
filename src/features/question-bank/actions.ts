"use server";

// Server Actions for the question bank. Kept thin: the rules (permission
// first, then validation) live in question-bank.ts.
import "server-only";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/action-result";

import { createEditDeps, createSaveToBankDeps, createSetArchivedDeps } from "./data";
import { saveQuestionToBank, setBankQuestionArchived, updateBankQuestion } from "./question-bank";
import { QUESTION_BANK_PATH } from "./schemas";

export async function updateBankQuestionAction(input: unknown): Promise<ActionResult> {
  const result = await updateBankQuestion(input, createEditDeps("[updateBankQuestionAction]"));
  if (result.ok) revalidatePath(QUESTION_BANK_PATH);
  return result;
}

/** "Havuza kaydet" on a period question (AC1). */
export async function saveQuestionToBankAction(
  periodQuestionId: unknown,
): Promise<ActionResult<{ bankQuestionId: string }>> {
  const result = await saveQuestionToBank(periodQuestionId, createSaveToBankDeps());
  if (result.ok) revalidatePath(QUESTION_BANK_PATH);
  return result;
}

/** "Arşivle" / "Arşivden çıkar" on a bank question (AC4). */
export async function setBankQuestionArchivedAction(input: unknown): Promise<ActionResult> {
  const result = await setBankQuestionArchived(input, createSetArchivedDeps());
  if (result.ok) revalidatePath(QUESTION_BANK_PATH);
  return result;
}
