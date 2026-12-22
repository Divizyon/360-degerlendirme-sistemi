// "Sorular ve cevaplar" sekmesinin filtreleri ve görünümleri (Efe, 22 Aralık 2026 ek revize). Saf.
// URL: ?tur= (self|teammate|mentor|program_team), ?yetkinlik= (id), ?q= (soru metni), ?tip= (puanli|acik),
// ?gorunum= (soru varsayılan | form). Gizlilik aynı: değerlendiren adı yok; akran eşiğinin altındaki ilişki
// (hidden) yanıtsız kalır, yalnız not gösterilir.
import { MAX_SHOWN_QUESTION_MS, type AnswerKind, type ReceivedPeriod, type ReceivedRelation } from "./person-answers";

export const ANSWER_FILTER_PARAMS = { type: "tur", competency: "yetkinlik", query: "q", kind: "tip", view: "gorunum" } as const;

/** Tür filtresi: ilişki gruplarının adı ve veritabanındaki ilişkiler. */
export const ANSWER_TYPE_OPTIONS = [
  { id: "self", label: "Öz", raterTypes: ["self"] },
  { id: "teammate", label: "Akran", raterTypes: ["teammate"] },
  { id: "mentor", label: "Mentor", raterTypes: ["mentor", "member_to_mentor"] },
  { id: "program_team", label: "Program ekibi", raterTypes: ["program_team", "member_to_program_team"] },
] as const;
export type AnswerTypeFilter = (typeof ANSWER_TYPE_OPTIONS)[number]["id"];

export const ANSWER_KIND_OPTIONS = [
  { id: "puanli", label: "Puanlı", kind: "scored" },
  { id: "acik", label: "Açık uçlu", kind: "open" },
] as const;
export type AnswerKindFilter = (typeof ANSWER_KIND_OPTIONS)[number]["id"];

export type AnswerView = "soru" | "form";

export type AnswerFilters = {
  type: AnswerTypeFilter | null;
  competency: string | null;
  query: string;
  kind: AnswerKindFilter | null;
  view: AnswerView;
};

export const NO_MATCH_TEXT = "Filtreye uyan soru yok";

type Query = Record<string, string | string[] | undefined>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export function parseAnswerFilters(query: Query): AnswerFilters {
  const type = first(query[ANSWER_FILTER_PARAMS.type]);
  const kind = first(query[ANSWER_FILTER_PARAMS.kind]);
  const competency = first(query[ANSWER_FILTER_PARAMS.competency])?.trim();
  return {
    type: ANSWER_TYPE_OPTIONS.some((o) => o.id === type) ? (type as AnswerTypeFilter) : null,
    competency: competency ? competency : null,
    query: (first(query[ANSWER_FILTER_PARAMS.query]) ?? "").trim().slice(0, 100),
    kind: ANSWER_KIND_OPTIONS.some((o) => o.id === kind) ? (kind as AnswerKindFilter) : null,
    view: first(query[ANSWER_FILTER_PARAMS.view]) === "form" ? "form" : "soru",
  };
}

/** Varsayılandan farklı filtreler, URL parametresi olarak (sıra sabit). */
export function answerFilterParams(filters: AnswerFilters): [string, string][] {
  const params: [string, string][] = [];
  if (filters.type) params.push([ANSWER_FILTER_PARAMS.type, filters.type]);
  if (filters.competency) params.push([ANSWER_FILTER_PARAMS.competency, filters.competency]);
  if (filters.query) params.push([ANSWER_FILTER_PARAMS.query, filters.query]);
  if (filters.kind) params.push([ANSWER_FILTER_PARAMS.kind, filters.kind]);
  if (filters.view !== "soru") params.push([ANSWER_FILTER_PARAMS.view, filters.view]);
  return params;
}

function matchesType(relation: ReceivedRelation, type: AnswerTypeFilter | null): boolean {
  if (type === null) return true;
  const option = ANSWER_TYPE_OPTIONS.find((o) => o.id === type);
  return (option?.raterTypes as readonly string[] | undefined)?.includes(relation.raterType) ?? false;
}

/** Filtrelenmiş dönem: türe uymayan ilişki, filtrelere uymayan yanıt ve boş kalan form çıkar. */
export function filterReceived(period: ReceivedPeriod, filters: AnswerFilters): ReceivedPeriod {
  const needle = filters.query.toLocaleLowerCase("tr");
  const kind: AnswerKind | null = ANSWER_KIND_OPTIONS.find((o) => o.id === filters.kind)?.kind ?? null;
  const relations = period.relations
    .filter((relation) => matchesType(relation, filters.type))
    .map((relation) => ({
      ...relation,
      forms: relation.forms
        .map((form) => ({
          ...form,
          answers: form.answers.filter(
            (answer) =>
              (filters.competency === null || answer.competencyId === filters.competency) &&
              (kind === null || answer.kind === kind) &&
              (needle === "" || answer.question.toLocaleLowerCase("tr").includes(needle)),
          ),
        }))
        .filter((form) => form.answers.length > 0),
    }))
    .filter((relation) => relation.forms.length > 0);
  return { ...period, relations };
}

export type QuestionAnswers = {
  questionId: string;
  position: number;
  question: string;
  competencyId: string | null;
  kind: AnswerKind;
  /** İlişki başına verilen yanıtlar, form sırasıyla (değerlendiren adı yok); süre yoksa null. */
  byRelation: { raterType: string; answers: { text: string; durationMs: number | null }[] }[];
  /** Puanlı soruda bütün puanlı yanıtların ortalaması; puan yoksa null. */
  average: number | null;
  /** Süresi olan yanıtların ortalama süresi (her biri 30 dk ile sınırlı); süre yoksa null. */
  averageDurationMs: number | null;
};

/** "Soru bazında": her soru bir kez, altında ilişkilere göre yanıtlar ve puanlıda ortalama. */
export function questionView(period: ReceivedPeriod): QuestionAnswers[] {
  const byQuestion = new Map<string, QuestionAnswers & { scores: number[]; durations: number[] }>();
  for (const relation of period.relations) {
    for (const form of relation.forms) {
      for (const answer of form.answers) {
        const entry =
          byQuestion.get(answer.questionId) ??
          ({
            questionId: answer.questionId,
            position: answer.position,
            question: answer.question,
            competencyId: answer.competencyId,
            kind: answer.kind,
            byRelation: [],
            average: null,
            averageDurationMs: null,
            scores: [],
            durations: [],
          } satisfies QuestionAnswers & { scores: number[]; durations: number[] });
        byQuestion.set(answer.questionId, entry);
        let group = entry.byRelation.find((r) => r.raterType === relation.raterType);
        if (!group) {
          group = { raterType: relation.raterType, answers: [] };
          entry.byRelation.push(group);
        }
        group.answers.push({ text: answer.answer, durationMs: answer.durationMs });
        if (answer.score !== null) entry.scores.push(answer.score);
        if (answer.durationMs !== null) entry.durations.push(Math.min(answer.durationMs, MAX_SHOWN_QUESTION_MS));
      }
    }
  }
  return [...byQuestion.values()]
    .sort((a, b) => a.position - b.position)
    .map(({ scores, durations, ...entry }) => ({
      ...entry,
      average: entry.kind === "scored" && scores.length > 0 ? scores.reduce((sum, n) => sum + n, 0) / scores.length : null,
      averageDurationMs: durations.length > 0 ? durations.reduce((sum, n) => sum + n, 0) / durations.length : null,
    }));
}
