// Kişi sayfası 3. bölüm "O dönemde aldığı sorular ve cevaplar" (Efe, 22 Aralık 2026). Saf: satırları data.ts okur.
// Kaynak: deg360.get_ratee_responses(p_period_id, p_ratee_id) (taslak: ekip/raporlar/2026-12-22_ratee-yanitlari-rpc.sql).
// GİZLİLİK: fonksiyon değerlendiren kimliğini (rater_id, assignment_id, completed_at) döndürmez; formlar ilişki içinde
// yalnız sıra numarasıyla (form_no) ayrılır. Akran eşiğinin (3) altındaysa yanıt yerine relation_hidden satırı gelir.
// Tipler üretilene kadar istemci tipsizdir; satırlar burada Zod ile doğrulanır (database.ts'e dokunulmaz).
import { z } from "zod";

import { MIN_ANONYMOUS_RATER_COUNT } from "@/features/results/result-rows";

const numeric = z.union([z.number(), z.string()]).transform((value) => Number(value));

export const rateeResponseRowsSchema = z.array(
  z.object({
    round: z.number().int().nullable(),
    rater_type: z.string(),
    form_no: z.number().int().nullable(),
    relation_hidden: z.boolean(),
    period_question_id: z.string().nullable(),
    question_position: z.number().int().nullable(),
    competency_id: z.string().nullable().default(null),
    option_id: z.string().nullable(),
    option_ids: z.array(z.string()).nullable(),
    score: numeric.nullable(),
    text_answer: z.string().nullable(),
    cannot_evaluate: z.boolean().nullable(),
  }),
);
export type RateeResponseRow = z.infer<typeof rateeResponseRowsSchema>[number];

export type QuestionRow = {
  id: string;
  body: string;
  position: number;
  /** deg360.question_type: open_ended açık uçlu, diğerleri puanlı/seçenekli. */
  question_type?: string | null;
  competency_id?: string | null;
};
export type OptionRow = { id: string; label: string; score: number | null };

export type AnswerKind = "scored" | "open";
export type ReceivedAnswer = {
  questionId: string;
  position: number;
  question: string;
  answer: string;
  competencyId: string | null;
  kind: AnswerKind;
  /** Puanlı yanıtın puanı (seçenek puanı dahil); değerlendiremiyorum ya da açık uçluda null. */
  score: number | null;
};
export type ReceivedForm = { formNo: number; answers: ReceivedAnswer[] };
export type ReceivedRelation = {
  raterType: string;
  /** Akran anonimlik eşiğinin altında: yanıtlar gösterilmez. */
  hidden: boolean;
  forms: ReceivedForm[];
};
export type ReceivedPeriod = { periodId: string; title: string; round: number; relations: ReceivedRelation[] };

export const CANNOT_EVALUATE_TEXT = "Değerlendiremiyorum";
export const HIDDEN_RELATION_TEXT = `En az ${MIN_ANONYMOUS_RATER_COUNT} akran değerlendirmesi tamamlanmadığı için akran yanıtları gösterilmez.`;
const NO_ANSWER = "—";

/** İlişkilerin sırası: öz, akran, mentor, program ekibi; bilinmeyenler sonda (ada göre). */
const RELATION_ORDER = ["self", "teammate", "mentor", "program_team", "member_to_mentor", "member_to_program_team"];

function formatNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(".", ",");
}

/** Yanıtın ekranda yazılışı: açık uçlu metin, seçenek(ler) etiketi (+puan) ya da yalnız puan. */
export function answerText(row: RateeResponseRow, options: ReadonlyMap<string, OptionRow>): string {
  if (row.cannot_evaluate) return CANNOT_EVALUATE_TEXT;
  if (row.text_answer && row.text_answer.trim()) return row.text_answer.trim();
  if (row.option_ids && row.option_ids.length > 0) {
    const labels = row.option_ids.map((id) => options.get(id)?.label).filter((label): label is string => !!label);
    return labels.length > 0 ? labels.join(", ") : NO_ANSWER;
  }
  const option = row.option_id ? options.get(row.option_id) : undefined;
  if (option) {
    const score = row.score ?? option.score;
    return score === null || option.label === String(score) ? option.label : `${option.label} (${formatNumber(score)})`;
  }
  if (row.score !== null) return formatNumber(row.score);
  return NO_ANSWER;
}

/** Bir dönemin satırları: ilişki → form → soru sırası. */
export function groupReceivedAnswers(input: {
  periodId: string;
  title: string;
  round: number;
  rows: readonly RateeResponseRow[];
  questions: readonly QuestionRow[];
  options: readonly OptionRow[];
}): ReceivedPeriod {
  const questions = new Map(input.questions.map((q) => [q.id, q]));
  const options = new Map(input.options.map((o) => [o.id, o]));
  const relations = new Map<string, ReceivedRelation>();
  for (const row of input.rows) {
    const relation = relations.get(row.rater_type) ?? { raterType: row.rater_type, hidden: false, forms: [] };
    relations.set(row.rater_type, relation);
    if (row.relation_hidden) {
      relation.hidden = true;
      continue;
    }
    if (row.form_no === null || !row.period_question_id) continue;
    let form = relation.forms.find((f) => f.formNo === row.form_no);
    if (!form) {
      form = { formNo: row.form_no, answers: [] };
      relation.forms.push(form);
    }
    const question = questions.get(row.period_question_id);
    const kind: AnswerKind = question?.question_type === "open_ended" ? "open" : "scored";
    const optionScore = row.option_id ? (options.get(row.option_id)?.score ?? null) : null;
    form.answers.push({
      questionId: row.period_question_id,
      position: question?.position ?? row.question_position ?? 0,
      question: question?.body ?? "Soru metni okunamadı",
      answer: answerText(row, options),
      competencyId: question?.competency_id ?? row.competency_id ?? null,
      kind,
      score: kind === "open" || row.cannot_evaluate ? null : (row.score ?? optionScore),
    });
  }
  const rank = (type: string) => {
    const i = RELATION_ORDER.indexOf(type);
    return i === -1 ? RELATION_ORDER.length : i;
  };
  const list = [...relations.values()].sort(
    (a, b) => rank(a.raterType) - rank(b.raterType) || a.raterType.localeCompare(b.raterType),
  );
  for (const relation of list) {
    if (relation.hidden) relation.forms = [];
    relation.forms.sort((a, b) => a.formNo - b.formNo);
    for (const form of relation.forms) form.answers.sort((a, b) => a.position - b.position);
  }
  return { periodId: input.periodId, title: input.title, round: input.round, relations: list };
}
