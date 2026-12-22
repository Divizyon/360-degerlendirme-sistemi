"use server";

// Soru havuzu seçicisinin okuması (Efe, 21 Ara). Yalnız okur; hiçbir şey yazmaz.
// Seçici "Değerlendirme oluştur" akışında açılır, bu yüzden yetki o akışınki:
// periods:create (program ekibi). Kontrol ilk iştir, sorgular aynı oturumla çalışır.
// Kurallar question-bank-picker-data.ts'te.
import "server-only";

import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import { STORED_COMMENT_KINDS } from "@/lib/comment-kinds";
import { requirePermission, type ServerClient } from "@/lib/auth/guard";
import { fetchAllPages } from "@/features/team-results/fetch-all-pages";

import type { BankCompetency, BankQuestionRow } from "./question-bank";
import { loadQuestionPicker, type QuestionPickerData } from "./question-bank-picker-data";
import { BANK_QUESTION_TYPES } from "./schemas";

const PICKER_COLUMNS = "id, body, competency_id, question_type, rater_types, options, archived_at, comment_kind";

const pickerRowSchema = z
  .object({
    id: z.string(),
    body: z.string(),
    competency_id: z.string(),
    question_type: z.enum(BANK_QUESTION_TYPES),
    rater_types: z.array(z.string()),
    options: z.unknown(),
    archived_at: z.string().nullable(),
    comment_kind: z.enum(STORED_COMMENT_KINDS).nullable().optional(),
  })
  .transform(
    (row): BankQuestionRow => ({
      id: row.id,
      body: row.body,
      competencyId: row.competency_id,
      questionType: row.question_type,
      raterTypes: row.rater_types,
      options: row.options,
      archivedAt: row.archived_at,
      commentKind: row.comment_kind ?? null,
    }),
  );

const competencyRowSchema = z
  .object({ id: z.string(), name: z.string(), is_active: z.boolean() })
  .transform((row): BankCompetency => ({ id: row.id, name: row.name, isActive: row.is_active }));

/** The active bank questions and competencies for the picker. Takes no input. */
export async function loadQuestionPickerAction(): Promise<ActionResult<QuestionPickerData>> {
  let client: ServerClient | undefined;
  const deg360 = () => {
    if (!client) throw new Error("Question picker query before the permission check");
    return client.schema("deg360");
  };

  return loadQuestionPicker({
    async authorize() {
      const auth = await requirePermission("periods", "create");
      if (!auth.ok) return { ok: false, message: auth.message };
      client = auth.supabase;
      return { ok: true, userId: auth.user.id };
    },

    async listActiveBankQuestions() {
      const rows = await fetchAllPages(async (from, to) => {
        const { data, error } = await deg360()
          .from("question_bank")
          .select(PICKER_COLUMNS)
          .is("archived_at", null)
          .order("created_at", { ascending: false })
          .order("id")
          .range(from, to);
        if (error) throw new Error(`Could not read question bank: ${error.message}`);
        return data ?? [];
      });
      return z.array(pickerRowSchema).parse(rows);
    },

    async listCompetencies() {
      const rows = await fetchAllPages(async (from, to) => {
        const { data, error } = await deg360()
          .from("competencies")
          .select("id, name, is_active")
          .order("id")
          .range(from, to);
        if (error) throw new Error(`Could not read competencies: ${error.message}`);
        return data ?? [];
      });
      return z.array(competencyRowSchema).parse(rows);
    },

    logError: (error) => console.error("[loadQuestionPickerAction]", error),
  });
}
