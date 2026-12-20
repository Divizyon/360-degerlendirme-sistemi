"use server";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/action-result";

import { createCompetency, updateCompetency } from "./competencies";
import { saveCompetencyDeps } from "./data";
import { COMPETENCIES_PATH } from "./paths";

/**
 * The competency list and the pages that offer competencies: the question
 * bank (chips) with its new/edit forms ("layout" covers /soru-havuzu/yeni and
 * /soru-havuzu/<id>/duzenle), so a new active competency shows there at once.
 */
function revalidateCompetencyPages() {
  revalidatePath(COMPETENCIES_PATH, "layout");
  revalidatePath("/soru-havuzu", "layout");
}

/** "+ Yeni yetkinlik": session, role and competencies:create are checked first. */
export async function createCompetencyAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const result = await createCompetency(input, saveCompetencyDeps("create"));
  if (result.ok) revalidateCompetencyPages();
  return result;
}

/** "Düzenle": session, role and competencies:update are checked first. */
export async function updateCompetencyAction(id: unknown, input: unknown): Promise<ActionResult<{ id: string }>> {
  const result = await updateCompetency(id, input, saveCompetencyDeps("update"));
  if (result.ok) revalidateCompetencyPages();
  return result;
}
