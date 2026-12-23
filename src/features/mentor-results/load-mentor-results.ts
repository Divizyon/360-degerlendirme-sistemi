// Mentorun "Sonuçlarım" ekranı (prototip PAGES.msonuc, CU-z8r3fedk9n): ekibindeki üyelerin mentora yaptığı
// değerlendirmenin (üye → mentor, anonim) özeti. Saf kural: Supabase bağlantısı data.ts'dedir.
//
// Kaynak deg360.get_my_feedback_* fonksiyonlarıdır (yalnız oturumdaki kişinin kendi, yayımlanmış dönemleri;
// değerlendirici kimliği dönmez). Önceki yayımlanmış döneme göre fark gösterilir; iki taraftan biri yoksa fark yok.
import { z } from "zod";

import { competencyDeltas, previousPeriodId, scoreDelta } from "@/features/my-feedback/feedback-deltas";
import { feedbackPeriodRowsSchema, feedbackScoreRowsSchema } from "@/features/my-feedback/schemas";
import type { ActionResult } from "@/lib/action-result";

import type { MentorJourney } from "./mentor-journey";

export const MENTOR_RESULTS_MESSAGES = {
  loadFailed: "Sonuçlar yüklenemedi. Lütfen sayfayı yenileyin.",
  periodNotFound: "Bu dönem için sonucun yok ya da henüz yayımlanmadı.",
} as const;

export const MENTOR_RESULTS_PERIOD_PARAM = "donem";

export type MentorResultsPeriod = { id: string; label: string };

export type MentorCompetencyResult = {
  competencyId: string;
  name: string;
  score: number | null;
  /** Önceki yayımlanmış döneme göre fark (bir ondalık); hesaplanamıyorsa null. */
  delta: number | null;
};

export type MentorResultsData = {
  /** Mentorun üye → mentor değerlendirmesi aldığı yayımlanmış dönemler, yeniden eskiye. */
  periods: MentorResultsPeriod[];
  selectedPeriod: MentorResultsPeriod | null;
  overallScore: number | null;
  overallDelta: number | null;
  /** Seçili dönemde mentoru değerlendiren farklı üye sayısı; okunamıyorsa null. */
  evaluatorCount?: number | null;
  competencies: MentorCompetencyResult[];
  /** Bütün yayımlanmış dönemler, eskiden yeniye: genel ortalama ve yolculuk grafiği. */
  journey: MentorJourney;
};

export type AuthorizeResult = { ok: true } | { ok: false; message: string };

export interface LoadMentorResultsDeps {
  authorize(): Promise<AuthorizeResult>;
  /** deg360.get_my_feedback_periods() */
  listFeedbackPeriods(): Promise<unknown>;
  /** deg360.periods: id, title, published_at */
  listPeriodMeta(periodIds: string[]): Promise<unknown>;
  /** deg360.get_my_feedback_scores(p_period_id) */
  getScores(periodId: string): Promise<unknown>;
  /** deg360.get_my_mentor_evaluator_count(p_period_id) */
  getEvaluatorCount?(periodId: string): Promise<unknown>;
  /** deg360.competencies: id, name */
  listCompetencies(ids: string[]): Promise<unknown>;
  logError?(error: unknown): void;
}

const evaluatorCountSchema = z.preprocess(
  (value) => (value === null || value === undefined ? null : value),
  z.coerce.number().int().nonnegative().nullable(),
);

const periodMetaSchema = z.array(
  z.object({
    id: z.string(),
    title: z.string().nullable(),
    iteration_id: z.number().nullish(),
    starts_at: z.string().nullish(),
    ends_at: z.string().nullish(),
    published_at: z.string().nullable(),
  }),
);
const competencyRowsSchema = z.array(z.object({ id: z.string(), name: z.string() }));

const collator = new Intl.Collator("tr", { sensitivity: "base" });

type ParsedScores = { overall: number | null; byCompetency: { competencyId: string; score: number | null }[] };

function parseScores(raw: unknown): ParsedScores {
  let overall: number | null = null;
  const byCompetency: ParsedScores["byCompetency"] = [];
  for (const row of feedbackScoreRowsSchema.parse(raw ?? [])) {
    if (row.competency_id === null) overall = row.avg_score;
    else byCompetency.push({ competencyId: row.competency_id, score: row.avg_score });
  }
  return { overall, byCompetency };
}

type PeriodMeta = z.infer<typeof periodMetaSchema>[number];

/** Yayın tarihi değil dönemin kendisi: aynı gün yayımlanan sprintler ters sıralanmasın. */
function orderMs(row: PeriodMeta | undefined): number {
  const value = row?.ends_at ?? row?.starts_at ?? row?.published_at;
  const ms = value ? Date.parse(value) : Number.NaN;
  return Number.isNaN(ms) ? Number.NEGATIVE_INFINITY : ms;
}

/** Dönemleri yeniden eskiye sıralar (bitiş, yoksa başlangıç, o da yoksa yayın tarihi); başlığı boş dönem "Değerlendirme dönemi" olur. */
export function sortMentorPeriods(
  ids: readonly string[],
  meta: readonly PeriodMeta[],
): MentorResultsPeriod[] {
  const byId = new Map(meta.map((row) => [row.id, row]));
  return [...ids]
    .sort((a, b) => orderMs(byId.get(b)) - orderMs(byId.get(a)) || b.localeCompare(a))
    .map((id) => ({ id, label: byId.get(id)?.title?.trim() || "Değerlendirme dönemi" }));
}

export function parseMentorPeriodParam(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw && raw.trim() ? raw.trim() : null;
}

const EMPTY: MentorResultsData = {
  periods: [],
  selectedPeriod: null,
  overallScore: null,
  overallDelta: null,
  competencies: [],
  journey: { points: [], competencies: [] },
};

export async function loadMentorResults(
  periodParam: string | null,
  deps: LoadMentorResultsDeps,
): Promise<ActionResult<MentorResultsData>> {
  const auth = await deps.authorize();
  if (!auth.ok) return auth;

  try {
    const rows = feedbackPeriodRowsSchema.parse((await deps.listFeedbackPeriods()) ?? []);
    const ids = [...new Set(rows.filter((row) => row.rater_type === "member_to_mentor").map((row) => row.period_id))];
    if (ids.length === 0) return { ok: true, data: EMPTY };

    const meta = periodMetaSchema.parse((await deps.listPeriodMeta(ids)) ?? []);
    const metaById = new Map(meta.map((row) => [row.id, row]));
    const periods = sortMentorPeriods(ids, meta);
    const selectedPeriod = periodParam === null ? periods[0] : periods.find((period) => period.id === periodParam);
    if (!selectedPeriod) return { ok: false, message: MENTOR_RESULTS_MESSAGES.periodNotFound };

    const previousId = previousPeriodId(periods, selectedPeriod.id);
    // The same two reads for every period: the page shows the whole journey (Efe, 23 Ara).
    const all = await Promise.all(
      periods.map(async (period) => {
        const [scores, count] = await Promise.all([
          deps.getScores(period.id).then(parseScores),
          deps.getEvaluatorCount ? deps.getEvaluatorCount(period.id) : undefined,
        ]);
        return { period, scores, evaluatorCount: count === undefined ? undefined : evaluatorCountSchema.parse(count) };
      }),
    );
    const of = (id: string | null) => all.find((item) => item.period.id === id);
    const { scores: current, evaluatorCount } = of(selectedPeriod.id)!;
    const previous = of(previousId)?.scores ?? null;

    const competencyIds = [...new Set(all.flatMap((item) => item.scores.byCompetency.map(({ competencyId }) => competencyId)))];
    const names = new Map(
      competencyIds.length > 0
        ? competencyRowsSchema.parse((await deps.listCompetencies(competencyIds)) ?? []).map((row) => [row.id, row.name])
        : [],
    );
    const nameOf = (id: string) => names.get(id) ?? "Adı bilinmeyen yetkinlik";
    const deltas = competencyDeltas(current.byCompetency, previous ? previous.byCompetency : null);

    const competencies = current.byCompetency
      .map((item) => ({
        competencyId: item.competencyId,
        name: nameOf(item.competencyId),
        score: item.score,
        delta: deltas.get(item.competencyId) ?? null,
      }))
      .sort((a, b) => collator.compare(a.name, b.name));

    return {
      ok: true,
      data: {
        periods,
        selectedPeriod,
        overallScore: current.overall,
        overallDelta: previous ? scoreDelta(current.overall, previous.overall) : null,
        ...(evaluatorCount !== undefined ? { evaluatorCount } : {}),
        competencies,
        journey: {
          points: all.toReversed().map(({ period, scores, evaluatorCount: count }) => ({
            periodId: period.id,
            label: period.label,
            iterationId: metaById.get(period.id)?.iteration_id ?? null,
            startsAt: metaById.get(period.id)?.starts_at ?? null,
            endsAt: metaById.get(period.id)?.ends_at ?? null,
            overall: scores.overall,
            byCompetency: Object.fromEntries(scores.byCompetency.map((item) => [item.competencyId, item.score])),
            evaluatorCount: count ?? null,
          })),
          competencies: competencyIds.map((id) => ({ id, name: nameOf(id) })).sort((a, b) => collator.compare(a.name, b.name)),
        },
      },
    };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: MENTOR_RESULTS_MESSAGES.loadFailed };
  }
}
