"use server";

// Sprint wizard "Formlar" step: "Önizle" loads the chosen form's questions only
// when clicked (Efe, 21 Ara). Read only; the permission check (periods:create,
// requirePermission) is the first step inside getSprintWizardFormPreview.
import "server-only";

import type { ActionResult } from "@/lib/action-result";

import type { SprintWizardPreviewQuestion } from "./sprint-wizard-forms";
import { getSprintWizardFormPreview, getSprintWizardQuestionIdsToCopy } from "./sprint-wizard-forms-data";

export async function loadSprintWizardFormPreviewAction(
  input: unknown,
): Promise<ActionResult<SprintWizardPreviewQuestion[]>> {
  return getSprintWizardFormPreview(input);
}

/** Bank question ids "Formları gönder" / "Taslak kaydet" copy into each new period (PR #209 review 2). */
export async function sprintWizardQuestionIdsToCopyAction(types: unknown): Promise<ActionResult<string[]>> {
  return getSprintWizardQuestionIdsToCopy(types);
}
