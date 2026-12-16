// Sonuç hesaplama (US 3.1.2). Saf fonksiyonlar: veritabanına bağlanmaz,
// yalnızca sunucuda çağrılır. Girdide değerlendiren kişinin kimliği yoktur;
// formId yalnızca form saymak için kullanılır ve sonuca yazılmaz.

// Katılımcının değerlendirildiği ilişkiler. Adlar deg360.rater_type değerleriyle aynıdır
// (Tech Lead: kod, ilişki adlarını veritabanına uydurur). teammate = akran,
// program_team = program yürütücüsü (direktörlük).
export const RELATIONS = ["self", "teammate", "mentor", "program_team"] as const;

export type Relation = (typeof RELATIONS)[number];

/**
 * Anonim olmayan ve birden fazla değerlendiricisi olabilen ilişkiler (PO kararı, 6 Aralık 2026):
 * sonuçta her değerlendiricinin puanı ve yorumu ayrı, adıyla gösterilir. Öz değerlendirme de
 * anonim değildir ama tek kişidir (katılımcının kendisi); ayrı satır gerekmez.
 * Akran anonimdir: değerlendirici bazında sonuç üretilmez.
 */
export const IDENTIFIED_RELATIONS: ReadonlySet<Relation> = new Set(["mentor", "program_team"]);

export type FormStatus = "submitted" | "draft" | "notCompleted";

export type Answer =
  | { kind: "score"; value: number } // 1–5; çoktan seçmelide seçeneğin puanı
  | { kind: "cannotEvaluate" }
  | { kind: "text"; text: string }; // açık uçlu

export type AnswerInput = {
  participantId: string; // değerlendirilen kişi
  formId: string; // cevabın geldiği form; kişiyi değil formu gösterir
  formStatus: FormStatus;
  relation: Relation;
  /** Envanter sorusunda null: cevap tür puanına girer, yetkinlik sonucu üretmez. */
  competencyId: string | null;
  questionId: string;
  answer: Answer;
  comment?: string;
  /** Envanter sorusu: seçenek puanı ondalıklı olabilir. */
  decimalScore?: boolean;
  /** Soru (ölçüt) ağırlığı, çarpan olarak; deg360.period_questions.weight. Girilmezse 1. */
  questionWeight?: number;
  /**
   * Değerlendiricinin kimliği; yalnızca IDENTIFIED_RELATIONS'ta kullanılır (get_period_scores.rater_id).
   * Akranda verilse de yok sayılır.
   */
  raterId?: string;
};

export type ResultStatus =
  | "scored" // puan hesaplandı
  | "noEvaluation" // bu ilişkide gönderilmiş form yok
  | "noScore"; // form var ama puanlı cevap yok (ör. hepsi "Değerlendiremiyorum")

export type CompetencyResult = {
  participantId: string;
  competencyId: string;
  relation: Relation;
  score: number | null; // yuvarlanmamış; gösterimde formatScore kullanılır
  status: ResultStatus;
  formCount: number; // puana katkı veren gönderilmiş form sayısı (anonimlik eşiği için)
  /** Doluysa tek değerlendiricinin sonucu (mentor, program_team). Yoksa ilişkinin birleşik sonucu. */
  raterId?: string;
};

export type CommentGroup = {
  participantId: string;
  competencyId: string;
  relation: Relation;
  texts: string[];
  /** Doluysa tek değerlendiricinin yorumları (mentor, program_team). */
  raterId?: string;
};

const MIN_SCORE = 1;
const DEFAULT_QUESTION_WEIGHT = 1;
const MAX_SCORE = 5;

function average(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/**
 * Puan 1–5 arası tam sayıdır. `allowDecimal` yalnız envanter sorularında: seçenek puanları eşit
 * aralıklıdır (PO kararı; ör. 4 seçenekte 1 / 2,33 / 3,67 / 5).
 */
export function assertValidScore(value: number, allowDecimal = false): void {
  const valid = allowDecimal ? Number.isFinite(value) : Number.isInteger(value);
  if (!valid || value < MIN_SCORE || value > MAX_SCORE) {
    throw new RangeError(
      `Geçersiz puan: ${value}. Puan ${MIN_SCORE} ile ${MAX_SCORE} arasında${allowDecimal ? "" : " tam sayı"} olmalıdır.`
    );
  }
}

function uniqueInOrder(values: string[]): string[] {
  return [...new Set(values)];
}

function identifiedRaterId(a: AnswerInput): string | undefined {
  return IDENTIFIED_RELATIONS.has(a.relation) ? a.raterId : undefined;
}

type GroupScore = Pick<CompetencyResult, "score" | "status" | "formCount">;

/** Bir cevap grubunun puanı: soru ortalamalarının soru ağırlıklı ortalaması. */
function scoreGroup(group: AnswerInput[]): GroupScore {
  if (group.length === 0) return { score: null, status: "noEvaluation", formCount: 0 };

  const questions = new Map<string, { scores: number[]; weight: number }>();
  const scoredFormIds = new Set<string>();
  for (const a of group) {
    if (a.answer.kind !== "score") continue;
    const weight = questionWeightOf(a);
    const question = questions.get(a.questionId) ?? { scores: [], weight };
    if (question.weight !== weight) {
      throw new RangeError(
        `Aynı soruya farklı ağırlıklar verildi (${a.questionId}): ${question.weight} ve ${weight}.`
      );
    }
    question.scores.push(a.answer.value);
    questions.set(a.questionId, question);
    scoredFormIds.add(a.formId);
  }

  if (questions.size === 0) return { score: null, status: "noScore", formCount: 0 };

  let weightedSum = 0;
  let totalWeight = 0;
  for (const { scores, weight } of questions.values()) {
    weightedSum += average(scores) * weight;
    totalWeight += weight;
  }
  return { score: weightedSum / totalWeight, status: "scored", formCount: scoredFormIds.size };
}

function questionWeightOf(a: AnswerInput): number {
  const weight = a.questionWeight ?? DEFAULT_QUESTION_WEIGHT;
  if (!Number.isFinite(weight) || weight <= 0) {
    throw new RangeError(
      `Geçersiz soru ağırlığı (${a.questionId}): ${weight}. Ağırlık sıfırdan büyük olmalıdır.`
    );
  }
  return weight;
}

/**
 * Her katılımcı, yetkinlik ve ilişki için puanı hesaplar.
 * Önce her sorunun (ölçütün) ortalaması, sonra bu ortalamaların soru ağırlıklı
 * ortalaması alınır (PO kararı, 6 Aralık 2026). Yetkinliklere ayrıca ağırlık verilmez.
 * Yalnızca gönderilmiş formlar ve puanlı cevaplar hesaba girer.
 * Yetkinliği olmayan cevap (envanter sorusu) atlanır: participant_results'ta yetkinliği boş satır
 * genel sonuç demektir, onunla karışmamalıdır.
 * Genel dönem puanı burada değil, calculateOverallScore'da hesaplanır.
 */
export function calculateCompetencyResults(
  answers: AnswerInput[]
): CompetencyResult[] {
  const submitted = answers.filter((a) => a.formStatus === "submitted");

  for (const a of submitted) {
    if (a.answer.kind === "score") assertValidScore(a.answer.value, a.decimalScore);
  }

  const results: CompetencyResult[] = [];
  const participantIds = uniqueInOrder(answers.map((a) => a.participantId));

  for (const participantId of participantIds) {
    const competencyIds = uniqueInOrder(
      answers
        .filter((a) => a.participantId === participantId)
        .map((a) => a.competencyId)
        .filter((id): id is string => id !== null)
    );

    for (const competencyId of competencyIds) {
      for (const relation of RELATIONS) {
        const group = submitted.filter(
          (a) =>
            a.participantId === participantId &&
            a.competencyId === competencyId &&
            a.relation === relation
        );
        const base = { participantId, competencyId, relation };
        results.push({ ...base, ...scoreGroup(group) });

        // Anonim olmayan ilişkide her değerlendiriciye ayrıca bir sonuç (birden fazla mentor).
        const raterIds = uniqueInOrder(
          group.map(identifiedRaterId).filter((id): id is string => id !== undefined)
        );
        for (const raterId of raterIds) {
          const own = group.filter((a) => identifiedRaterId(a) === raterId);
          results.push({ ...base, raterId, ...scoreGroup(own) });
        }
      }
    }
  }

  return results;
}

/** Puanı bir ondalıkla, Türkçe biçimde gösterir: 3.66 → "3,7". */
export function formatScore(score: number): string {
  const rounded = Math.round((score + Number.EPSILON) * 10) / 10;
  return rounded.toFixed(1).replace(".", ",");
}

/**
 * Açık uçlu cevapları ve yorumları katılımcı, yetkinlik ve ilişkiye göre gruplar.
 * Mentor ve program yürütücüsü yorumları değerlendirici bazında ayrı gruptadır (anonim değil).
 * Yalnızca gönderilmiş formlar alınır; boş metinler atlanır.
 */
export function groupComments(answers: AnswerInput[]): CommentGroup[] {
  const groups = new Map<string, CommentGroup>();

  for (const a of answers) {
    if (a.formStatus !== "submitted") continue;

    const texts = [
      a.answer.kind === "text" ? a.answer.text : undefined,
      a.comment,
    ]
      .map((t) => t?.trim())
      .filter((t): t is string => Boolean(t));

    if (texts.length === 0 || a.competencyId === null) continue;

    const raterId = identifiedRaterId(a);
    const key = [a.participantId, a.competencyId, a.relation, raterId ?? ""].join("\u0000");
    const group = groups.get(key) ?? {
      participantId: a.participantId,
      competencyId: a.competencyId,
      relation: a.relation,
      texts: [],
      ...(raterId !== undefined && { raterId }),
    };
    group.texts.push(...texts);
    groups.set(key, group);
  }

  return [...groups.values()];
}
