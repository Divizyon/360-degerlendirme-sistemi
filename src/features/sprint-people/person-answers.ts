// Kişi sayfası 3. bölüm "O dönemde aldığı sorular ve cevaplar" (Efe, 22 Aralık 2026). Saf: satırları data.ts okur.
// Kaynak: deg360.get_ratee_responses(p_period_id, p_ratee_id) (taslak: ekip/raporlar/2026-12-22_ratee-yanitlari-rpc.sql).
// GİZLİLİK: fonksiyon değerlendiren kimliğini (rater_id, assignment_id, completed_at) döndürmez; formlar ilişki içinde
// yalnız sıra numarasıyla (form_no) ayrılır. Akran sayı eşiği yok (PO kararı, 22 Aralık 2026): 1–2 akran formu da gelir.
// Süre (Efe, 22 Aralık 2026): duration_ms yanıtın aktif süresi, form_duration_ms formun aktif süre toplamı (formda
// ölçülür, submit_response biriktirir). 0 ya da null "süre yok" sayılır ve gösterilmez. Duvar saati dönmez.
// Tipler üretilene kadar istemci tipsizdir; satırlar burada Zod ile doğrulanır (database.ts'e dokunulmaz).
import { z } from "zod";

const numeric = z.union([z.number(), z.string()]).transform((value) => Number(value));

export const rateeResponseRowsSchema = z.array(
  z.object({
    round: z.number().int().nullable(),
    rater_type: z.string(),
    form_no: z.number().int().nullable(),
    period_question_id: z.string().nullable(),
    question_position: z.number().int().nullable(),
    competency_id: z.string().nullable().default(null),
    option_id: z.string().nullable(),
    option_ids: z.array(z.string()).nullable(),
    score: numeric.nullable(),
    text_answer: z.string().nullable(),
    cannot_evaluate: z.boolean().nullable(),
    duration_ms: numeric.nullable().optional(),
    form_duration_ms: numeric.nullable().optional(),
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
  /** Yanıtın aktif süresi (ms); yoksa (0/null) null. */
  durationMs: number | null;
};
export type ReceivedForm = {
  formNo: number;
  answers: ReceivedAnswer[];
  /** Formun tamamının aktif süresi (yanıt sürelerinin toplamı, ms); yoksa null. */
  durationMs: number | null;
};
export type ReceivedRelation = { raterType: string; forms: ReceivedForm[] };
export type ReceivedPeriod = { periodId: string; title: string; round: number; relations: ReceivedRelation[] };

export const CANNOT_EVALUATE_TEXT = "Değerlendiremiyorum";
const NO_ANSWER = "—";

/** Soru başına gösterilen süre üst sınırı: açık unutulan sekme yanıltmasın (30 dk üstü "30+ dk"). */
export const MAX_SHOWN_QUESTION_MS = 30 * 60 * 1000;

const positiveMs = (value: number | null | undefined): number | null =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.round(value) : null;

/**
 * Kısa süre: "12 sn", "3 dk 5 sn", "1 sa 4 dk"; 1 saniyenin altı "<1 sn". Yoksa null (gösterilmez).
 * capQuestion: soru başına süre; 30 dakika ve üstü "30+ dk".
 */
export function formatDuration(ms: number | null, options: { capQuestion?: boolean } = {}): string | null {
  const value = positiveMs(ms);
  if (value === null) return null;
  if (options.capQuestion && value >= MAX_SHOWN_QUESTION_MS) return "30+ dk";
  const seconds = Math.round(value / 1000);
  if (seconds < 1) return "<1 sn";
  if (seconds < 60) return `${seconds} sn`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return seconds % 60 === 0 ? `${minutes} dk` : `${minutes} dk ${seconds % 60} sn`;
  const hours = Math.floor(minutes / 60);
  return minutes % 60 === 0 ? `${hours} sa` : `${hours} sa ${minutes % 60} dk`;
}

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
    if (row.form_no === null || !row.period_question_id) continue;
    const relation = relations.get(row.rater_type) ?? { raterType: row.rater_type, forms: [] };
    relations.set(row.rater_type, relation);
    let form = relation.forms.find((f) => f.formNo === row.form_no);
    if (!form) {
      form = { formNo: row.form_no, answers: [], durationMs: positiveMs(row.form_duration_ms) };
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
      durationMs: positiveMs(row.duration_ms),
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
    relation.forms.sort((a, b) => a.formNo - b.formNo);
    for (const form of relation.forms) {
      form.answers.sort((a, b) => a.position - b.position);
      // Eski fonksiyon form toplamını vermiyorsa yanıt sürelerinden toplanır.
      if (form.durationMs === null) {
        form.durationMs = positiveMs(form.answers.reduce((sum, answer) => sum + (answer.durationMs ?? 0), 0));
      }
    }
  }
  return { periodId: input.periodId, title: input.title, round: input.round, relations: list };
}
