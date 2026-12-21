"use server";

// Server Actions for the question bank. Kept thin: the rules (permission
// first, then validation) live in question-bank.ts.
import "server-only";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/action-result";

import { addBankQuestionsToPeriod } from "./add-to-period";
import {
  createAddToPeriodDeps,
  createEditDeps,
  createNewBankQuestionDeps,
  createDeleteDeps,
  createSaveToBankDeps,
  createSetArchivedDeps,
} from "./data";
import {
  createBankQuestion,
  deleteBankQuestion,
  saveQuestionToBank,
  setBankQuestionArchived,
  updateBankQuestion,
} from "./question-bank";
import { QUESTION_BANK_PATH } from "./schemas";

export async function updateBankQuestionAction(input: unknown): Promise<ActionResult> {
  const result = await updateBankQuestion(input, createEditDeps("[updateBankQuestionAction]"));
  if (result.ok) revalidatePath(QUESTION_BANK_PATH);
  return result;
}

/** "+ Yeni soru" on the bank list: one new bank question. */
export async function createBankQuestionAction(
  input: unknown,
): Promise<ActionResult<{ bankQuestionId: string }>> {
  const result = await createBankQuestion(input, createNewBankQuestionDeps("[createBankQuestionAction]"));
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

/** "Sil" on a bank question; the list is refreshed so the row disappears. */
export async function deleteBankQuestionAction(input: unknown): Promise<ActionResult> {
  const result = await deleteBankQuestion(input, createDeleteDeps());
  if (result.ok) revalidatePath(QUESTION_BANK_PATH);
  return result;
}

/** "Seçilenleri döneme ekle" on the period questions page (T1.2.4-02). */
export async function addBankQuestionsToPeriodAction(
  input: unknown,
): Promise<ActionResult<{ addedCount: number }>> {
  const result = await addBankQuestionsToPeriod(input, createAddToPeriodDeps());
  // The id was checked by the rule, so it is safe to put in the path.
  if (result.ok && isPeriodInput(input)) revalidatePath(`/donemler/${input.periodId}/sorular`);
  return result;
}

function isPeriodInput(input: unknown): input is { periodId: string } {
  return typeof input === "object" && input !== null && "periodId" in input && typeof input.periodId === "string";
}
