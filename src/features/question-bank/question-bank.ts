// Question bank rules (US 1.2.4, T1.2.4-01): listing with filters (AC2) and
// editing (AC4, edit part). No database access here: Supabase comes in
// through `deps` (see data.ts), so the rules can be unit tested with fakes.
//
// A period keeps its own copy of a question (period_questions), so editing a
// bank question never changes past periods.
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import {
  buildStoredOptions,
  isEditableQuestionType,
  parseStoredOptions,
  QUESTION_TYPE_LABELS,
  updateBankQuestionSchema,
  type BankFilter,
  type BankQuestionType,
  type EditableQuestionType,
  type StoredOption,
} from "./schemas";

export type BankCompetency = { id: string; name: string; isActive: boolean };

/** A row of deg360.question_bank, as the data layer returns it. */
export type BankQuestionRow = {
  id: string;
  body: string;
  competencyId: string;
  questionType: BankQuestionType;
  /** The raw jsonb value; read with parseStoredOptions. */
  options: unknown;
};

/** One line of the bank list. */
export type BankQuestionView = {
  id: string;
  body: string;
  competencyName: string;
  questionType: BankQuestionType;
  questionTypeLabel: string;
  optionLabels: string[];
};

export type QuestionBankPage = {
  filter: BankFilter;
  /** Every competency, for the filter. Questions may use inactive ones. */
  competencies: BankCompetency[];
  questions: BankQuestionView[];
};

export type BankQuestionEdit = {
  question: {
    id: string;
    body: string;
    competencyId: string;
    /** "" when the saved type is not offered in the form (true_false). */
    questionType: EditableQuestionType | "";
    optionLabels: string[];
  };
  /** Active competencies, plus the question's own one if it is inactive. */
  competencies: BankCompetency[];
};

/** Session and permission check: ok, or the Turkish message to show. */
export type Authorize = () => Promise<{ ok: true } | { ok: false; message: string }>;

export const QUESTION_BANK_MESSAGES = {
  loadFailed: "Soru havuzu yüklenemedi. Lütfen sayfayı yenileyin.",
  notFound: "Soru bulunamadı. Silinmiş ya da bağlantı hatalı olabilir.",
  competencyInactive: "Seçilen yetkinlik artık kullanılmıyor. Başka bir yetkinlik seçin.",
  invalidForm: "Formda düzeltilmesi gereken alanlar var.",
  updateFailed: "Soru kaydedilemedi. Lütfen tekrar deneyin.",
} as const;

// ---------------------------------------------------------------------------
// List (AC2)

export interface LoadQuestionBankDeps {
  /** Session and read permission. */
  authorize: Authorize;
  listCompetencies(): Promise<BankCompetency[]>;
  /** Bank questions matching the filter, newest first. */
  listBankQuestions(filter: BankFilter): Promise<BankQuestionRow[]>;
  logError?(error: unknown): void;
}

export async function loadQuestionBank(
  filter: BankFilter,
  deps: LoadQuestionBankDeps,
): Promise<ActionResult<QuestionBankPage>> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return auth;

    const [competencies, rows] = await Promise.all([
      deps.listCompetencies(),
      deps.listBankQuestions(filter),
    ]);

    const names = new Map(competencies.map((competency) => [competency.id, competency.name]));

    return {
      ok: true,
      data: {
        filter,
        competencies: [...competencies].sort(byName),
        questions: rows.map((row) => toView(row, names.get(row.competencyId) ?? "—")),
      },
    };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: QUESTION_BANK_MESSAGES.loadFailed };
  }
}

function toView(row: BankQuestionRow, competencyName: string): BankQuestionView {
  return {
    id: row.id,
    body: row.body,
    competencyName,
    questionType: row.questionType,
    questionTypeLabel: QUESTION_TYPE_LABELS[row.questionType],
    optionLabels:
      row.questionType === "multiple_choice"
        ? parseStoredOptions(row.options).map((option) => option.label)
        : [],
  };
}

function byName(a: BankCompetency, b: BankCompetency): number {
  return a.name.localeCompare(b.name, "tr");
}

// ---------------------------------------------------------------------------
// Edit (AC4, edit part)

export interface BankQuestionEditDeps {
  /** Session and update permission. */
  authorize: Authorize;
  getBankQuestion(id: string): Promise<BankQuestionRow | null>;
  listCompetencies(): Promise<BankCompetency[]>;
  logError?(error: unknown): void;
}

export async function loadBankQuestionForEdit(
  id: string,
  deps: BankQuestionEditDeps,
): Promise<ActionResult<BankQuestionEdit>> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return auth;

    // A broken link is "not found", not a database error.
    if (!z.guid().safeParse(id).success) {
      return { ok: false, message: QUESTION_BANK_MESSAGES.notFound };
    }

    const [row, competencies] = await Promise.all([
      deps.getBankQuestion(id),
      deps.listCompetencies(),
    ]);
    if (!row) return { ok: false, message: QUESTION_BANK_MESSAGES.notFound };

    return {
      ok: true,
      data: {
        question: {
          id: row.id,
          body: row.body,
          competencyId: row.competencyId,
          questionType: isEditableQuestionType(row.questionType) ? row.questionType : "",
          optionLabels:
            row.questionType === "multiple_choice"
              ? parseStoredOptions(row.options).map((option) => option.label)
              : [],
        },
        competencies: competencies
          .filter((competency) => competency.isActive || competency.id === row.competencyId)
          .sort(byName),
      },
    };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: QUESTION_BANK_MESSAGES.loadFailed };
  }
}

/** Columns written when a bank question is edited. */
export type BankQuestionUpdate = {
  body: string;
  competency_id: string;
  question_type: EditableQuestionType;
  options: StoredOption[];
};

export interface UpdateBankQuestionDeps extends BankQuestionEditDeps {
  /** Returns false when no row was changed (deleted meanwhile, or RLS). */
  updateBankQuestion(id: string, values: BankQuestionUpdate): Promise<boolean>;
}

export async function updateBankQuestion(
  input: unknown,
  deps: UpdateBankQuestionDeps,
): Promise<ActionResult> {
  try {
    // 1. Session and permission, before anything else.
    const auth = await deps.authorize();
    if (!auth.ok) return auth;

    // 2. The same schema as the form.
    const parsed = updateBankQuestionSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        message: QUESTION_BANK_MESSAGES.invalidForm,
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    }
    const { id, ...values } = parsed.data;

    // 3. The question must exist; its old options give the scores to keep.
    const [row, competencies] = await Promise.all([
      deps.getBankQuestion(id),
      deps.listCompetencies(),
    ]);
    if (!row) return { ok: false, message: QUESTION_BANK_MESSAGES.notFound };

    // 4. A question may keep an inactive competency, but not move to one.
    const competency = competencies.find((item) => item.id === values.competencyId);
    if (!competency || (!competency.isActive && competency.id !== row.competencyId)) {
      return {
        ok: false,
        message: QUESTION_BANK_MESSAGES.competencyInactive,
        fieldErrors: { competencyId: [QUESTION_BANK_MESSAGES.competencyInactive] },
      };
    }

    // 5. Save.
    const changed = await deps.updateBankQuestion(id, {
      body: values.body,
      competency_id: values.competencyId,
      question_type: values.questionType,
      options: buildStoredOptions(
        values.questionType,
        values.options,
        parseStoredOptions(row.options),
      ),
    });
    if (!changed) return { ok: false, message: QUESTION_BANK_MESSAGES.notFound };

    return { ok: true, data: undefined };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: QUESTION_BANK_MESSAGES.updateFailed };
  }
}
