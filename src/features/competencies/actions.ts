"use server";

// Server Actions for competency management (permission + validation live in competencies.ts).
import "server-only";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/action-result";

import { createCompetency, setCompetencyActive, updateCompetency } from "./competencies";
import {
  createCreateCompetencyDeps,
  createToggleCompetencyDeps,
  createUpdateCompetencyDeps,
} from "./data";
import type { CompetencyItem } from "./schemas";

function revalidateCompetencyPaths() {
  revalidatePath("/soru-havuzu");
  revalidatePath("/soru-havuzu/yeni");
}

export async function createCompetencyAction(
  input: unknown,
): Promise<ActionResult<CompetencyItem>> {
  const result = await createCompetency(input, createCreateCompetencyDeps());
  if (result.ok) revalidateCompetencyPaths();
  return result;
}

export async function updateCompetencyAction(
  input: unknown,
): Promise<ActionResult<CompetencyItem>> {
  const result = await updateCompetency(input, createUpdateCompetencyDeps());
  if (result.ok) revalidateCompetencyPaths();
  return result;
}

export async function setCompetencyActiveAction(
  input: unknown,
): Promise<ActionResult<CompetencyItem>> {
  const result = await setCompetencyActive(input, createToggleCompetencyDeps());
  if (result.ok) revalidateCompetencyPaths();
  return result;
}
