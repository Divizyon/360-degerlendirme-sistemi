// Program ekibi sonuç ekranının verisi (US 3.1.2, T3.1.2-2). Yalnızca kurallar; gerçek `deps` data.ts'dedir.
// Ekran kaydedilmiş sonuçları gösterir; hesaplama compute-results.ts'dedir.
// Program ekibi değerlendirici kimliklerini görebilir (AC4); bu veri katılımcı ekranına gitmez.
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import { COMMENT_KINDS, commentKindSchema, type CommentKind } from "@/lib/comment-kinds";

import { ANSWER_EVALUATION_TYPES } from "./build-period-results";
import type { OverallScoreResult } from "./calculate-overall-score";
import { RELATIONS, type Relation } from "./calculate-results";
import { RESULT_MESSAGES } from "./messages";
import { isIdentifiedRaterType, stripAnonymousRaterId } from "./rater-identity";
import { calculateSelfGap, type SelfGap } from "./self-gap";

export const RELATION_LABELS: Record<Relation, string> = {
  self: "Öz",
  teammate: "Akran",
  mentor: "Mentor",
  program_team: "Program ekibi",
};

export const EVALUATION_TYPE_LABELS: Record<string, string> = {
  self: "Öz değerlendirme",
  teammate: "Akran değerlendirmesi",
  mentor: "Mentor değerlendirmesi",
  baseline_inventory: "Başlangıç envanteri",
  end_inventory: "Bitiş envanteri",
  technical: "Teknik değerlendirme",
};

export type RaterScore = { raterId: string; name: string; score: number | null };

export type RelationCell = {
  relation: Relation;
  /** Birleşik puan; değerlendirme yoksa null (AC5). */
  score: number | null;
  raterCount: number;
  /** Mentor ve program yürütücüsünde her değerlendiricinin puanı, adıyla (AC4). */
  raters: RaterScore[];
};

export type CommentView = {
  relation: Relation;
  raterName: string | null;
  kind: CommentKind;
  texts: string[];
};

export type CompetencyView = {
  id: string;
  name: string;
  relations: RelationCell[];
  comments: CommentView[];
  /** Öz değerlendirme farkı ve etiketi (US 3.1.3); akran sayısından bağımsız. Hesaplanamıyorsa null. */
  selfGap: SelfGap | null;
};

/** Bir değerlendirme türünün puanı ve genel puandaki yeri (US 3.1.1, T3.1.1-1). */
export type TypeScoreView = {
  typeId: string;
  /** Yuvarlanmamış puan; gösterimde formatScore kullanılır (AC5). Değerlendirme yoksa null (AC3). */
  score: number | null;
  /** Tür, dönemin ağırlık listesinde var mı (AC6, T1.2.3-02)? */
  includedInOverall: boolean;
  /** Genel puandaki yüzde ağırlığı; genel puana dahil değilse null (AC6). */
  weight: number | null;
};

export type ParticipantView = {
  id: string;
  name: string;
  overall: OverallScoreResult;
  /** Cevaplardan hesaplanan türler ve ağırlığı tanımlı türler; ağırlığı olmayan tür de gösterilir (AC6). */
  typeScores: TypeScoreView[];
  competencies: CompetencyView[];
  /** Yetkinliği olmayan envanter sorularının açık uçlu cevapları. */
  inventoryTexts: string[];
};

export type AutoComputeState = "needed" | "running" | null;

export type ResultsPageData = {
  period: { id: string; title: string | null };
  /** "Sonuçları onayla" butonu: periods.update izni var, dönem kapalı, sonuç onay bekliyor (US 3.1.5 AC1). */
  canApprove: boolean;
  /** Sonuç onaylandıysa kim ve ne zaman onayladı (US 3.1.5 AC3); onaylanmadıysa null. */
  approval: ResultsApproval | null;
  /** "Sonuçları yayımla" butonu: periods.update izni var, dönem kapalı, sonuç onaylı (US 3.1.6 AC1). */
  canPublish: boolean;
  /** "Yayından kaldır" butonu: periods.update izni var, dönem kapalı, sonuç yayımlanmış (US 3.1.7 AC1). */
  canUnpublish: boolean;
  /** Yayın zamanı (US 3.1.6 AC3); yayımlanmadıysa null. */
  publishedAt: string | null;
  /** Hesaplama butonu: yetki var, dönem kapalı, sonuç onaylanmamış. */
  canCompute: boolean;
  /** İlk açılışta otomatik hesaplama durumu (US 1.4.4 AC3). */
  autoCompute: AutoComputeState;
  /** Dönem kapanmadıysa ya da sonuç onaylandıysa butonun yerine yazılan açıklama. */
  computeBlockedReason: string | null;
  computedAt: string | null;
  /** Düzeltme sonrası son güncellenme zamanı (deg360.periods.results_updated_at, US 3.1.4 AC4); yoksa null. */
  resultsUpdatedAt: string | null;
  typeWeights: { typeId: string; weight: number }[];
  participants: ParticipantView[];
  /** Kaydedilen sprint toplamı ve ortalaması (deg360.period_results, AC8); henüz kaydedilmediyse null. */
  sprint: SprintResult | null;
};

export type ResultsApproval = {
  approvedAt: string;
  /** Onaylayanın adı; kayıt silindiyse ya da okunamıyorsa null (yalnızca tarih gösterilir). */
  approverName: string | null;
};

export type SprintResult = {
  /** Geçerli genel puan yoksa null (sıfır değil). */
  total: number | null;
  average: number | null;
  scoredCount: number;
  unscoredCount: number;
};

export interface LoadResultsDeps {
  getUserId(): Promise<string | null>;
  /** ortak.has_permission('degerlendirme', 'participant_results', 'read'). */
  canReadResults(): Promise<boolean>;
  /** ortak.has_permission('degerlendirme', 'participant_results', 'create'). */
  canWriteResults(): Promise<boolean>;
  /** ortak.has_permission('degerlendirme', 'periods', 'update'): sonucu onaylama, yayımlama ve yayından kaldırma izni (US 3.1.5, 3.1.6, 3.1.7). */
  canApproveResults(): Promise<boolean>;
  getPeriod(periodId: string): Promise<unknown>;
  listParticipantResults(periodId: string): Promise<unknown>;
  listTypeScores(periodId: string): Promise<unknown>;
  /** deg360.period_results satırı; yoksa null. */
  getPeriodResult(periodId: string): Promise<unknown>;
  listTypeWeights(periodId: string): Promise<unknown>;
  /** Kaldırılmamış atamaların ratee_id'si (katılımcıyı değerlendiren ilişkiler). */
  listParticipantIds(periodId: string): Promise<unknown>;
  /**
   * ortak.has_permission('degerlendirme', 'responses', 'read'): get_period_comments bu izin yoksa
   * hata fırlatır. İzni olmayan rolde yorumlar okunmaz, sayfa yorum bölümü olmadan açılır.
   */
  canReadComments(): Promise<boolean>;
  /** deg360.get_period_comments satırları. */
  listComments(periodId: string): Promise<unknown>;
  listCompetencies(ids: string[]): Promise<unknown>;
  listUsers(ids: string[]): Promise<unknown>;
  logError?(error: unknown): void;
}

const periodIdSchema = z.guid();

const periodSchema = z.object({
  id: z.string(),
  title: z.string().nullable(),
  status: z.enum(["draft", "active", "closed"]),
  result_status: z.enum(["pending", "approved", "published"]),
  approved_by: z.string().nullish(),
  approved_at: z.string().nullish(),
  published_at: z.string().nullish(),
  results_updated_at: z.string().nullish(),
});

const relationSchema = z.enum(RELATIONS);

const resultRowsSchema = z.array(
  z.object({
    participant_id: z.string(),
    competency_id: z.string().nullable(),
    rater_type: z.string().nullable(),
    rater_id: z.string().nullish(),
    avg_score: z.coerce.number().nullable(),
    rater_count: z.number(),
    computed_at: z.string(),
  }),
);

const typeScoreRowsSchema = z.array(
  z.object({
    participant_id: z.string(),
    evaluation_type: z.string().nullable(),
    score: z.coerce.number(),
    computed_at: z.string(),
  }),
);

const periodResultSchema = z
  .object({
    total_score: z.coerce.number().nullable(),
    average_score: z.coerce.number().nullable(),
    scored_count: z.number(),
    unscored_count: z.number(),
    computed_at: z.string(),
  })
  .nullable();

const typeWeightRowsSchema = z.array(z.object({ evaluation_type: z.string(), weight: z.coerce.number() }));
const participantRowsSchema = z.array(z.object({ ratee_id: z.string() }));
const commentRowsSchema = z.array(
  z.object({
    participant_id: z.string(),
    competency_id: z.string().nullable(),
    competency_name: z.string().nullable().optional(),
    rater_type: z.string(),
    comment_kind: commentKindSchema.optional().default("unspecified"),
    texts: z.array(z.string()),
    rater_id: z.string().nullish(),
  }),
);
const competencyRowsSchema = z.array(z.object({ id: z.string(), name: z.string() }));
const userRowsSchema = z.array(z.object({ id: z.string(), name: z.string(), surname: z.string() }));

const UNKNOWN_NAME = "Adı bilinmeyen kişi";

function latest(values: string[]): string | null {
  return values.length === 0 ? null : values.reduce((a, b) => (a > b ? a : b));
}

export async function loadResults(
  periodId: unknown,
  deps: LoadResultsDeps,
): Promise<ActionResult<ResultsPageData>> {
  try {
    if (!(await deps.getUserId())) return { ok: false, message: RESULT_MESSAGES.notSignedIn };
    if (!(await deps.canReadResults())) {
      return { ok: false, message: RESULT_MESSAGES.forbidden };
    }

    const id = periodIdSchema.safeParse(periodId);
    if (!id.success) return { ok: false, message: RESULT_MESSAGES.periodNotFound };

    const periodRow = await deps.getPeriod(id.data);
    if (periodRow === null) return { ok: false, message: RESULT_MESSAGES.periodNotFound };
    const period = periodSchema.parse(periodRow);

    const [canWrite, canApprove, resultRows, typeScoreRows, periodResultRow, typeWeightRows, participantRows, commentRows] =
      await Promise.all([
      deps.canWriteResults(),
      deps.canApproveResults(),
      deps.listParticipantResults(id.data),
      deps.listTypeScores(id.data),
      deps.getPeriodResult(id.data),
      deps.listTypeWeights(id.data),
      deps.listParticipantIds(id.data),
      // Yorum okuma izni yoksa RPC hata verir; yorumsuz devam edilir (bölüm görünmez).
      deps.canReadComments().then((canRead) => (canRead ? deps.listComments(id.data) : [])),
    ]);

    const results = resultRowsSchema.parse(resultRows);
    const typeScores = typeScoreRowsSchema.parse(typeScoreRows);
    const periodResult = periodResultSchema.parse(periodResultRow ?? null);
    const typeWeights = typeWeightRowsSchema
      .parse(typeWeightRows)
      .map((w) => ({ typeId: w.evaluation_type, weight: w.weight }));
    const comments = commentRowsSchema.parse(commentRows);
    // Gösterilecek türler: cevaplardan hesaplananlar, sonra ağırlığı olan diğer türler (envanter, teknik).
    const typeIds = [...new Set<string>([...ANSWER_EVALUATION_TYPES, ...typeWeights.map((w) => w.typeId)])];
    const weightOf = new Map(typeWeights.map((w) => [w.typeId, w.weight]));

    const participantIds = [
      ...new Set([
        ...participantRowsSchema.parse(participantRows).map((r) => r.ratee_id),
        ...results.map((r) => r.participant_id),
      ]),
    ];
    const competencyIds = [
      ...new Set([
        ...results.flatMap((r) => (r.competency_id ? [r.competency_id] : [])),
        ...comments.flatMap((c) => (c.competency_id ? [c.competency_id] : [])),
      ]),
    ];
    const userIds = [
      ...new Set([
        ...participantIds,
        ...results.flatMap((r) => {
          const raterId = stripAnonymousRaterId(r.rater_type, r.rater_id);
          return raterId ? [raterId] : [];
        }),
        ...comments.flatMap((c) => {
          const raterId = stripAnonymousRaterId(c.rater_type, c.rater_id);
          return raterId ? [raterId] : [];
        }),
        ...(period.approved_by ? [period.approved_by] : []),
      ]),
    ];

    const [competencyRows, userRows] = await Promise.all([
      competencyIds.length > 0 ? deps.listCompetencies(competencyIds) : [],
      userIds.length > 0 ? deps.listUsers(userIds) : [],
    ]);
    const competencyNames = new Map(competencyRowsSchema.parse(competencyRows).map((c) => [c.id, c.name]));
    const competencyNamesFromComments = new Map(
      comments.flatMap((c) =>
        c.competency_id && c.competency_name?.trim() ? [[c.competency_id, c.competency_name.trim()] as const] : [],
      ),
    );
    const userNames = new Map(userRowsSchema.parse(userRows).map((u) => [u.id, `${u.name} ${u.surname}`.trim()]));
    const nameOf = (userId: string) => userNames.get(userId) || UNKNOWN_NAME;

    const participants = participantIds
      .map((participantId): ParticipantView => {
        const ownResults = results.filter((r) => r.participant_id === participantId);
        const ownTypeScores = typeScores.filter((t) => t.participant_id === participantId);
        const overallRow = ownTypeScores.find((t) => t.evaluation_type === null);
        const scoreOf = (typeId: string) =>
          ownTypeScores.find((t) => t.evaluation_type === typeId)?.score ?? null;

        // Genel puan satırı yoksa eksik türler ağırlık listesinden bulunur (AC8).
        const overall: OverallScoreResult = overallRow
          ? { status: "scored", score: overallRow.score }
          : {
              status: "missingData",
              missingTypeIds: typeWeights.map((w) => w.typeId).filter((typeId) => scoreOf(typeId) === null),
            };

        const ownCompetencyIds = competencyIds.filter(
          (cid) =>
            ownResults.some((r) => r.competency_id === cid) ||
            comments.some((c) => c.participant_id === participantId && c.competency_id === cid),
        );

        const competencies = ownCompetencyIds
          .map((competencyId): CompetencyView => {
            const rows = ownResults.filter((r) => r.competency_id === competencyId);
            const relations = RELATIONS.map((relation): RelationCell => {
              const combined = rows.find((r) => r.rater_type === relation && !r.rater_id);
              const raters = isIdentifiedRaterType(relation)
                ? rows
                    .flatMap((r) => {
                      if (r.rater_type !== relation) return [];
                      const raterId = stripAnonymousRaterId(relation, r.rater_id);
                      return raterId ? [{ raterId, name: nameOf(raterId), score: r.avg_score }] : [];
                    })
                    .toSorted((a, b) => a.name.localeCompare(b.name, "tr"))
                : [];
              return {
                relation,
                score: combined?.avg_score ?? null,
                raterCount: combined?.rater_count ?? 0,
                raters,
              };
            });

            const commentGroups = new Map<string, CommentView>();
            for (const c of comments) {
              if (c.participant_id !== participantId || c.competency_id !== competencyId) continue;
              const relation = relationSchema.safeParse(c.rater_type);
              if (!relation.success) continue; // member_to_* katılımcıyı değerlendirmez
              const identifiedId = stripAnonymousRaterId(relation.data, c.rater_id);
              const groupKey = `${relation.data}\u0000${identifiedId ?? ""}\u0000${c.comment_kind}`;
              const existing = commentGroups.get(groupKey);
              if (existing) {
                existing.texts.push(...c.texts);
              } else {
                commentGroups.set(groupKey, {
                  relation: relation.data,
                  raterName: identifiedId ? nameOf(identifiedId) : null,
                  kind: c.comment_kind,
                  texts: [...c.texts],
                });
              }
            }
            const competencyComments = [...commentGroups.values()].toSorted(
              (a, b) =>
                RELATIONS.indexOf(a.relation) - RELATIONS.indexOf(b.relation) ||
                (a.raterName ?? "").localeCompare(b.raterName ?? "", "tr") ||
                COMMENT_KINDS.indexOf(a.kind) - COMMENT_KINDS.indexOf(b.kind),
            );

            const relationScore = (relation: Relation) => relations.find((r) => r.relation === relation)?.score ?? null;

            return {
              id: competencyId,
              name:
                competencyNames.get(competencyId) ??
                competencyNamesFromComments.get(competencyId) ??
                "Adı bilinmeyen yetkinlik",
              relations,
              comments: competencyComments,
              // US 3.1.3 AC3: program ekibi farkı akran sayısından bağımsız görür.
              selfGap: calculateSelfGap({
                selfScore: relationScore("self"),
                peerScore: relationScore("teammate"),
                mentorScore: relationScore("mentor"),
                typeWeights,
              }),
            };
          })
          .toSorted((a, b) => a.name.localeCompare(b.name, "tr"));

        return {
          id: participantId,
          name: nameOf(participantId),
          overall,
          typeScores: typeIds.map((typeId) => {
            const weight = weightOf.get(typeId);
            return {
              typeId,
              score: scoreOf(typeId),
              includedInOverall: weight !== undefined,
              weight: weight ?? null,
            };
          }),
          competencies,
          inventoryTexts: comments
            .filter((c) => c.participant_id === participantId && c.competency_id === null && c.rater_type === "self")
            .flatMap((c) => c.texts),
        };
      })
      .toSorted((a, b) => a.name.localeCompare(b.name, "tr"));

    const computeBlockedReason =
      period.status !== "closed"
        ? RESULT_MESSAGES.periodNotClosed
        : // Onaylı dönem yayımlanana kadar yeniden hesaplanır, onay korunur (karar #93, #316).
          period.result_status === "published"
          ? RESULT_MESSAGES.resultsLocked
          : null;

    const computedAt = latest([
      ...results.map((r) => r.computed_at),
      ...typeScores.map((t) => t.computed_at),
      ...(periodResult ? [periodResult.computed_at] : []),
    ]);

    const autoCompute: AutoComputeState =
      canWrite && period.status === "closed" && period.result_status === "pending" && computedAt === null
        ? "needed"
        : null;

    return {
      ok: true,
      data: {
        period: { id: period.id, title: period.title },
        canCompute: canWrite && computeBlockedReason === null,
        autoCompute,
        canApprove: canApprove && period.status === "closed" && period.result_status === "pending",
        canPublish: canApprove && period.status === "closed" && period.result_status === "approved",
        canUnpublish: canApprove && period.status === "closed" && period.result_status === "published",
        publishedAt: period.result_status === "published" ? (period.published_at ?? null) : null,
        approval:
          period.result_status !== "pending" && period.approved_at
            ? {
                approvedAt: period.approved_at,
                approverName: period.approved_by ? userNames.get(period.approved_by) || null : null,
              }
            : null,
        computeBlockedReason: canWrite ? computeBlockedReason : null,
        computedAt,
        resultsUpdatedAt: period.results_updated_at ?? null,
        typeWeights,
        participants,
        sprint: periodResult && {
          total: periodResult.total_score,
          average: periodResult.average_score,
          scoredCount: periodResult.scored_count,
          unscoredCount: periodResult.unscored_count,
        },
      },
    };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: RESULT_MESSAGES.loadFailed };
  }
}
