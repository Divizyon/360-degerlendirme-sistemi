"use server";

// US 1.2.6 – Server Actions of the question upload. Each one checks the
// session and permission first (ADR-0005); hiding a button is not access control.
//
//   1. startQuestionUploadAction  → id + one-time upload address
//   2. the browser uploads the file to Storage with that address
//   3. previewQuestionImportAction → reads the file from Storage and checks it
//
// The file does not pass through a Server Action: their request body is
// limited to 1 MB, files may be 5 MB, and ADR-0012 says "Storage first".
//
// Not done yet: writing deg360.imports and saving the questions. Both need
// the new database types (imports.kind, rater_types) from the types PR.
import "server-only";

import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import { requirePermission } from "@/lib/auth/guard";

import { isDraftPeriod, listActiveCompetencies, listExistingQuestions } from "./data";
import { type QuestionPreviewView, toQuestionPreviewView } from "./preview-view";
import { processQuestionFile } from "./process";
import {
  IMPORT_BUCKET,
  importContentType,
  questionImportPath,
  questionPreviewSchema,
  questionUploadSchema,
} from "./upload";

const FAILED_MESSAGE = "İşlem tamamlanamadı. Biraz sonra yeniden deneyin.";
const PERIOD_NOT_DRAFT_MESSAGE =
  "Seçilen dönem bulunamadı ya da başlamış. Sorular yalnızca taslak döneme eklenebilir.";
const FILE_NOT_FOUND_MESSAGE = "Yüklenen dosya bulunamadı. Dosyayı yeniden yükleyin.";

export type QuestionUploadTicket = {
  importId: string;
  /** One-time address; the browser sends the file here with PUT. */
  uploadUrl: string;
  contentType: string;
};

function invalid(error: z.ZodError): Extract<ActionResult<never>, { ok: false }> {
  return {
    ok: false,
    message: error.issues[0]?.message ?? FAILED_MESSAGE,
    fieldErrors: z.flattenError(error).fieldErrors,
  };
}

export async function startQuestionUploadAction(
  input: unknown,
): Promise<ActionResult<QuestionUploadTicket>> {
  try {
    const auth = await requirePermission("period_questions", "create");
    if (!auth.ok) return auth;

    const parsed = questionUploadSchema.safeParse(input);
    if (!parsed.success) return invalid(parsed.error);
    const { periodId, fileName } = parsed.data;

    if (periodId !== null && !(await isDraftPeriod(auth.supabase, periodId))) {
      return { ok: false, message: PERIOD_NOT_DRAFT_MESSAGE };
    }

    // Made here, not in the browser; the same id will be imports.id (Tech Lead decision).
    const importId = crypto.randomUUID();
    const { data, error } = await auth.supabase.storage
      .from(IMPORT_BUCKET)
      .createSignedUploadUrl(questionImportPath(importId, fileName));
    if (error) throw new Error(`Could not create upload URL: ${error.message}`);

    return {
      ok: true,
      data: { importId, uploadUrl: data.signedUrl, contentType: importContentType(fileName) },
    };
  } catch (error) {
    console.error("[startQuestionUploadAction]", error);
    return { ok: false, message: FAILED_MESSAGE };
  }
}

export async function previewQuestionImportAction(
  input: unknown,
): Promise<ActionResult<QuestionPreviewView>> {
  try {
    const auth = await requirePermission("period_questions", "create");
    if (!auth.ok) return auth;

    const parsed = questionPreviewSchema.safeParse(input);
    if (!parsed.success) return invalid(parsed.error);
    const { importId, periodId, fileName } = parsed.data;

    if (periodId !== null && !(await isDraftPeriod(auth.supabase, periodId))) {
      return { ok: false, message: PERIOD_NOT_DRAFT_MESSAGE };
    }

    // The path is rebuilt from the id; a path sent by the browser is never used.
    const download = await auth.supabase.storage
      .from(IMPORT_BUCKET)
      .download(questionImportPath(importId, fileName));
    if (download.error) {
      console.error("[previewQuestionImportAction] download", download.error);
      return { ok: false, message: FILE_NOT_FOUND_MESSAGE };
    }

    const [competencies, existing] = await Promise.all([
      listActiveCompetencies(auth.supabase),
      listExistingQuestions(auth.supabase, periodId),
    ]);
    const preview = await processQuestionFile(
      { name: fileName, bytes: await download.data.arrayBuffer() },
      { competencies, existing, existingIn: periodId === null ? "bank" : "period" },
    );

    return { ok: true, data: toQuestionPreviewView(preview, competencies) };
  } catch (error) {
    console.error("[previewQuestionImportAction]", error);
    return { ok: false, message: FAILED_MESSAGE };
  }
}
