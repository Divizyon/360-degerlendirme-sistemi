// US 1.2.6 AC4 – saving the questions after the preview is approved.
// Business rules only: every database call comes in through `deps`, so the
// flow can be tested with fakes (same pattern as period/create-period.ts).
// The Supabase deps are wired in actions.ts once the types PR lands.
//
// The file is read and checked again here. The preview the browser saw is
// never trusted: the browser could send anything.
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import type { ImportIssue } from "@/lib/import/types";

import { type ExistingQuestion } from "./duplicates";
import { processQuestionFile } from "./process";
import {
  type BankQuestionInsert,
  buildImportRows,
  buildQuestionSavePlan,
  type ExistingBankQuestion,
  type ImportRowInsert,
  type PeriodQuestionInsert,
  type QuestionOptionInsert,
} from "./records";
import type { CompetencyRef } from "./schemas";
import { QUESTION_IMPORT_KIND, questionImportPath, questionPreviewSchema } from "./upload";

/** Postgres error code for a unique constraint violation. */
const UNIQUE_VIOLATION = "23505";

export const SAVE_MESSAGES = {
  periodNotDraft:
    "Seçilen dönem bulunamadı ya da başlamış. Sorular yalnızca taslak döneme eklenebilir.",
  fileNotFound: "Yüklenen dosya bulunamadı. Dosyayı yeniden yükleyin.",
  fileUnreadable: "Dosya okunamadı. Dosyayı düzeltip yeniden yükleyin.",
  nothingToAdd: "Eklenebilecek soru yok. Dosyadaki sorunları düzeltip yeniden yükleyin.",
  alreadySaved: "Bu dosyadaki sorular zaten kaydedildi.",
  partlySaved:
    "Sorular kaydedilirken bir hata oldu; bir kısmı kaydedilmiş olabilir. Soru listesini kontrol edin, sorun sürerse teknik ekibe bildirin.",
  unexpected: "Sorular kaydedilemedi. Biraz sonra yeniden deneyin.",
} as const;

/** The preview request plus the "Soru havuzuna da kaydet" choice. */
export const questionSaveSchema = questionPreviewSchema.extend({
  saveToBank: z.boolean({ error: "Soru havuzu seçimi eksik." }),
});

export type QuestionSaveInput = z.input<typeof questionSaveSchema>;

/** deg360.imports row for this upload (kind "questions", no source). */
export type ImportInsert = {
  id: string;
  kind: typeof QUESTION_IMPORT_KIND;
  source: null;
  period_id: string | null;
  file_name: string;
  storage_path: string;
  row_count: number;
  status: "processing";
  uploaded_by: string;
};

export type QuestionSaveSummary = {
  /** Questions added to the period, or to the bank when there is no period. */
  added: number;
  /** New rows in the question bank. */
  addedToBank: number;
  /** Rows not added because of errors. */
  failedRows: number;
  /** Rows skipped as duplicates. */
  skippedRows: number;
};

export type PeriodQuestionRef = ExistingQuestion & { position: number };

export interface SaveQuestionImportDeps {
  /** Session and permission (period_questions:create); runs before anything else. */
  authorize(): Promise<{ ok: true; userId: string } | { ok: false; message: string }>;
  isDraftPeriod(periodId: string): Promise<boolean>;
  /** The file from the imports bucket; null when it is not there. */
  downloadFile(path: string): Promise<ArrayBuffer | Uint8Array | null>;
  listCompetencies(): Promise<CompetencyRef[]>;
  listPeriodQuestions(periodId: string): Promise<PeriodQuestionRef[]>;
  listBankQuestions(): Promise<ExistingBankQuestion[]>;
  /** Must throw an error carrying `code` ("23505" when this import id was saved before). */
  insertImport(row: ImportInsert): Promise<void>;
  insertBankQuestions(rows: BankQuestionInsert[]): Promise<void>;
  insertPeriodQuestions(rows: PeriodQuestionInsert[]): Promise<void>;
  insertOptions(rows: QuestionOptionInsert[]): Promise<void>;
  insertImportRows(rows: ImportRowInsert[]): Promise<void>;
  setImportStatus(importId: string, status: "done" | "failed"): Promise<void>;
  newId?: () => string;
  /** Server log only; never shown to the user. */
  logError?(error: unknown): void;
}

export async function saveQuestionImport(
  input: unknown,
  deps: SaveQuestionImportDeps,
): Promise<ActionResult<QuestionSaveSummary>> {
  try {
    // 1. Session and permission, before reading the input.
    const auth = await deps.authorize();
    if (!auth.ok) return auth;

    // 2. Same schema as the form.
    const parsed = questionSaveSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? SAVE_MESSAGES.unexpected,
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    }
    const { importId, periodId, fileName } = parsed.data;
    const toBank = periodId === null || parsed.data.saveToBank;

    if (periodId !== null && !(await deps.isDraftPeriod(periodId))) {
      return { ok: false, message: SAVE_MESSAGES.periodNotDraft };
    }

    // 3. Read and check the file again (the path is rebuilt, never sent by the browser).
    const storagePath = questionImportPath(importId, fileName);
    const bytes = await deps.downloadFile(storagePath);
    if (bytes === null) return { ok: false, message: SAVE_MESSAGES.fileNotFound };

    const [competencies, periodQuestions, bankQuestions] = await Promise.all([
      deps.listCompetencies(),
      periodId === null ? Promise.resolve([]) : deps.listPeriodQuestions(periodId),
      toBank ? deps.listBankQuestions() : Promise.resolve([]),
    ]);

    const checked = await processQuestionFile(
      { name: fileName, bytes },
      periodId === null
        ? { competencies, existing: bankQuestions, existingIn: "bank" }
        : { competencies, existing: periodQuestions, existingIn: "period" },
    );
    if (!checked.ok) return { ok: false, message: SAVE_MESSAGES.fileUnreadable };
    if (checked.rows.length === 0) return { ok: false, message: SAVE_MESSAGES.nothingToAdd };

    const plan = buildQuestionSavePlan({
      periodId,
      saveToBank: parsed.data.saveToBank,
      rows: checked.rows,
      existingPositions: periodQuestions.map((question) => question.position),
      existingBank: bankQuestions,
      userId: auth.userId,
      newId: deps.newId,
    });
    const issues: ImportIssue[] = [...checked.errors, ...checked.warnings];

    // 4. The import row goes first: its id is unique, so a second click or a
    //    second tab cannot save the same file twice.
    try {
      await deps.insertImport({
        id: importId,
        kind: QUESTION_IMPORT_KIND,
        source: null,
        period_id: periodId,
        file_name: fileName,
        storage_path: storagePath,
        row_count: checked.totalRows,
        status: "processing",
        uploaded_by: auth.userId,
      });
    } catch (error) {
      if (hasCode(error, UNIQUE_VIOLATION)) return { ok: false, message: SAVE_MESSAGES.alreadySaved };
      throw error;
    }

    // 5. Bank first: period questions point to it. supabase-js has no
    //    transaction, so a failure here can leave part of the rows written.
    try {
      if (plan.bankQuestions.length > 0) await deps.insertBankQuestions(plan.bankQuestions);
      if (plan.periodQuestions.length > 0) await deps.insertPeriodQuestions(plan.periodQuestions);
      if (plan.options.length > 0) await deps.insertOptions(plan.options);
      const importRows = buildImportRows(importId, issues, checked.sourceRows);
      if (importRows.length > 0) await deps.insertImportRows(importRows);
    } catch (error) {
      deps.logError?.(error);
      await setStatusQuietly(deps, importId, "failed");
      return { ok: false, message: SAVE_MESSAGES.partlySaved };
    }

    // 6. The questions are saved; a failed status update is only logged.
    await setStatusQuietly(deps, importId, "done");

    const failedRows = new Set(checked.errors.map((issue) => issue.rowNumber).filter((row) => row !== null));
    return {
      ok: true,
      data: {
        added: periodId === null ? plan.bankQuestions.length : plan.periodQuestions.length,
        addedToBank: plan.bankQuestions.length,
        failedRows: failedRows.size,
        skippedRows: checked.warnings.length,
      },
    };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: SAVE_MESSAGES.unexpected };
  }
}

async function setStatusQuietly(
  deps: SaveQuestionImportDeps,
  importId: string,
  status: "done" | "failed",
): Promise<void> {
  try {
    await deps.setImportStatus(importId, status);
  } catch (error) {
    deps.logError?.(error);
  }
}

function hasCode(error: unknown, code: string): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === code;
}
