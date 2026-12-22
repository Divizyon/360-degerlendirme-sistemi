// Pure business rules for a signed-in participant's published results ("Sonuçlarım", US 3.2.2).
// Everything touching Supabase is injected via `deps`; real wiring lives in my-results-data.ts.
// Reuses rater-identity.ts (US 3.2.1) and result-rows.ts without redefining shared constants.

import { COMMENT_KINDS, commentKindSchema, type CommentKind } from "@/lib/comment-kinds";
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import { RATER_TYPES } from "@/lib/rater-types";
import type { Database } from "@/types/database";

import { RELATIONS, type Relation } from "./calculate-results";
import { RESULT_MESSAGES } from "./messages";
import { isParticipantRelation } from "./period-scores";
import {
  isIdentifiedRaterType,
  shuffleComments,
  stripAnonymousRaterId,
} from "./rater-identity";
import { ANONYMOUS_RELATIONS, MIN_ANONYMOUS_RATER_COUNT } from "./result-rows";
import { participantSelfGapStatus, type SelfGapLabel } from "./self-gap";
import { labelPeriodRounds, readRound } from "@/features/period/period-round-label";

export type MyResultsAuthorization =
  | { ok: true; userId: string }
  | { ok: false; message: string };

export type MyResultPeriodListItem = {
  id: string;
  title: string;
  /** Yayın zamanı. İsteğe bağlı: bu tipi kuran başka kodlar (ör. başlangıç envanteri) alanı vermeyebilir. */
  publishedAt?: string | null;
};

export type MyRelationStatus = "scored" | "no_evaluation" | "insufficient_responses";

export type MyNamedRaterScore = {
  raterName: string;
  score: number | null;
};

export type MyRelationCell = {
  relation: Relation;
  status: MyRelationStatus;
  /** Stored average from `deg360.get_my_results` (AC1, AC4); null unless `status === "scored"`. */
  score: number | null;
  raterCount: number | null;
  /** Individual named scores only for `mentor` and `program_team`; always empty for `teammate` and `self` (AC1, AC3). */
  raters: MyNamedRaterScore[];
};

export type MyCommentGroup = {
  relation: Relation;
  /** Populated only for `mentor` and `program_team`; always null for `teammate` and `self`. */
  raterName: string | null;
  /** Comment kind of the question (UI 13); "unspecified" when the question has none. */
  kind: CommentKind;
  texts: string[];
};

export type MyCompetencyResultView = {
  id: string;
  name: string;
  relations: MyRelationCell[];
  comments: MyCommentGroup[];
  /**
   * "Kör nokta" / "Gizli güç" etiketi (US 3.1.3 AC4); yalnızca etiket, fark değeri gösterilmez.
   * Akranı 3 kişiden az değerlendirdiyse ya da hesaplanamıyorsa null (AC3). İsteğe bağlı: bu tipi
   * kuran başka kodlar (ör. grafik verisi testleri) alanı vermeyebilir.
   */
  selfGapLabel?: SelfGapLabel | null;
  /** Fark hesaplandı ve eşiğin altında ("Uyumlu"); hesaplanamıyorsa false. */
  selfGapAligned?: boolean;
};

export type MyPeriodResultView = {
  period: {
    id: string;
    title: string;
    /**
     * Sonuç düzeltme sonrası güncellendiyse o zaman (deg360.periods.results_updated_at, US 3.1.4 AC4);
     * yoksa null. Ekranda "Güncellendi" tarihi olarak gösterilir. İsteğe bağlı: bu tipi kuran
     * başka kodlar (ör. grafik verisi testleri) alanı vermeyebilir.
     */
    updatedAt?: string | null;
  };
  competencies: MyCompetencyResultView[];
};

export interface LoadMyResultPeriodsDeps {
  authorize(): Promise<MyResultsAuthorization>;
  /** The signed-in user's result rows from `deg360.get_my_results()` (all published periods), mapped with `toMyResultPeriodRow`. */
  listMyResultPeriodRows(userId: string): Promise<unknown>;
  /** `deg360.periods` rows for `periodIds` where `result_status = 'published'`. */
  listPublishedPeriods(periodIds: string[]): Promise<unknown>;
  listSprints(ids: number[]): Promise<unknown>;
  listTeams(ids: number[]): Promise<unknown>;
  logError?(error: unknown): void;
}

export interface LoadMyPeriodResultsDeps {
  authorize(): Promise<MyResultsAuthorization>;
  getPeriod(periodId: string): Promise<unknown>;
  listSprints(ids: number[]): Promise<unknown>;
  listTeams(ids: number[]): Promise<unknown>;
  /** The signed-in user's rows from `deg360.get_my_results(periodId)`, mapped with `toMyResultRow`. */
  listMyParticipantResults(periodId: string, userId: string): Promise<unknown>;
  /** `deg360.get_my_comments` rows for `periodId`. */
  listMyComments(periodId: string): Promise<unknown>;
  listCompetencies(ids: string[]): Promise<unknown>;
  /** Looks up `id, name, surname` from `ortak.users` (called only for `mentor` and `program_team`). */
  listUsers(ids: string[]): Promise<unknown>;
  /**
   * `deg360.period_type_weights` rows (`evaluation_type, weight`) for the self-gap label (US 3.1.3 AC1).
   * Empty when the participant cannot read them; then no label is shown. Optional for older fakes.
   */
  listTypeWeights?(periodId: string): Promise<unknown>;
  logError?(error: unknown): void;
}

/** A row of `deg360.get_my_results` (the signed-in user's own rows, published periods only). */
export type MyResultRpcRow = Database["deg360"]["Functions"]["get_my_results"]["Returns"][number];

/**
 * Maps a `get_my_results` row to the period list row the loader reads. The
 * function returns only the caller's own rows, so `participant_id` is the
 * signed-in user; the loader still checks it (defense in depth).
 */
export function toMyResultPeriodRow(
  row: MyResultRpcRow,
  userId: string,
): { period_id: string; participant_id: string } {
  return { period_id: row.period_id, participant_id: userId };
}

/**
 * Maps a `get_my_results` row to the result row the loader reads. The
 * generated types show the columns as not null, but `competency_id`,
 * `rater_id` and `avg_score` can be null (combined rows, no score), so they
 * are kept as null. `rater_id` is still cleaned per relation by
 * `stripAnonymousRaterId` in the loader.
 */
export function toMyResultRow(
  row: MyResultRpcRow,
  userId: string,
): {
  participant_id: string;
  competency_id: string | null;
  rater_type: MyResultRpcRow["rater_type"] | null;
  rater_id: string | null;
  avg_score: number | null;
  rater_count: number;
  hidden_by_threshold: boolean;
} {
  return {
    participant_id: userId,
    competency_id: row.competency_id ?? null,
    rater_type: row.rater_type ?? null,
    rater_id: row.rater_id ?? null,
    avg_score: row.avg_score ?? null,
    rater_count: row.rater_count,
    hidden_by_threshold: row.hidden_by_threshold ?? false,
  };
}

const UNKNOWN_NAME = "Adı bilinmeyen kişi";
const DEFAULT_PERIOD_TITLE = "Değerlendirme dönemi";

const periodIdSchema = z.guid();
const raterTypeSchema = z.enum(RATER_TYPES);

const myPeriodIdRowsSchema = z.array(
  z.object({
    period_id: z.string(),
    participant_id: z.string(),
  }),
);

const publishedPeriodRowsSchema = z.array(
  z.object({
    id: z.string(),
    title: z.string().nullable(),
    sprint_id: z.number().nullable(),
    team_id: z.number().nullable(),
    ends_at: z.string(),
    published_at: z.string().nullish(),
    status: z.enum(["draft", "active", "closed"]),
    result_status: z.enum(["pending", "approved", "published"]),
  }),
);

const periodDetailSchema = z.object({
  id: z.string(),
  title: z.string().nullable(),
  sprint_id: z.number().nullish(),
  team_id: z.number().nullish(),
  status: z.enum(["draft", "active", "closed"]),
  result_status: z.enum(["pending", "approved", "published"]),
  source: z
    .enum(["system", "baseline_inventory", "peer_import", "end_inventory"])
    .optional(),
  results_updated_at: z.string().nullish(),
});

const namedIdRowsSchema = z.array(
  z.object({
    id: z.number(),
    name: z.string(),
  }),
);

const resultRowsSchema = z.array(
  z.object({
    participant_id: z.string(),
    competency_id: z.string().nullable(),
    rater_type: raterTypeSchema.nullable(),
    rater_id: z.string().nullish(),
    avg_score: z.coerce.number().nullable(),
    rater_count: z.number(),
    hidden_by_threshold: z.boolean().optional().default(false),
  }),
);

const commentRowsSchema = z.array(
  z.object({
    competency_id: z.string().nullable(),
    // get_my_comments_v3 (CU-z8r3fedk9n): competency name alongside competency_id.
    competency_name: z.string().nullable().optional(),
    rater_type: raterTypeSchema,
    // get_my_comments_v3: kind of the question; missing/unknown reads as "unspecified".
    comment_kind: commentKindSchema.optional().default("unspecified"),
    texts: z.array(z.string()),
    // `get_my_comments` returns null for anonymous types and `self`, even though
    // generated Supabase types declare `rater_id: string`.
    rater_id: z.string().nullish(),
  }),
);

const typeWeightRowsSchema = z.array(
  z.object({ evaluation_type: z.string(), weight: z.coerce.number() }),
);

const competencyRowsSchema = z.array(
  z.object({
    id: z.string(),
    name: z.string(),
  }),
);

const userRowsSchema = z.array(
  z.object({
    id: z.string(),
    name: z.string(),
    surname: z.string(),
  }),
);

function formatPeriodTitle(
  title: string | null,
  sprintName: string | undefined,
  teamName: string | undefined,
): string {
  const explicit = title?.trim();
  if (explicit) return explicit;

  const parts = [sprintName?.trim(), teamName?.trim()].filter(
    (part): part is string => Boolean(part),
  );
  return parts.length > 0 ? parts.join(" – ") : DEFAULT_PERIOD_TITLE;
}

function formatUserName(user: { name: string; surname: string } | undefined): string {
  if (!user) return UNKNOWN_NAME;
  const fullName = `${user.name} ${user.surname}`.trim();
  return fullName || UNKNOWN_NAME;
}

export async function loadMyResultPeriods(
  deps: LoadMyResultPeriodsDeps,
): Promise<ActionResult<MyResultPeriodListItem[]>> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    const myRows = myPeriodIdRowsSchema
      .parse(await deps.listMyResultPeriodRows(auth.userId))
      .filter((row) => row.participant_id === auth.userId);

    const periodIds = [...new Set(myRows.map((row) => row.period_id))];
    if (periodIds.length === 0) {
      return { ok: true, data: [] };
    }

    const rawPublished = await deps.listPublishedPeriods(periodIds);
    const publishedPeriods = publishedPeriodRowsSchema
      .parse(rawPublished)
      .filter((period) => period.result_status === "published");
    // Several evaluations per sprint and squad (Efe, 21 Ara): round from the raw rows.
    const roundById = new Map(
      (Array.isArray(rawPublished) ? (rawPublished as unknown[]) : []).flatMap((row) =>
        typeof row === "object" && row !== null && "id" in row && typeof row.id === "string" ? [[row.id, readRound(row)] as const] : [],
      ),
    );

    if (publishedPeriods.length === 0) {
      return { ok: true, data: [] };
    }

    const sprintIds = [
      ...new Set(
        publishedPeriods.flatMap((p) => (p.sprint_id !== null ? [p.sprint_id] : [])),
      ),
    ];
    const teamIds = [
      ...new Set(
        publishedPeriods.flatMap((p) => (p.team_id !== null ? [p.team_id] : [])),
      ),
    ];

    const [rawSprints, rawTeams] = await Promise.all([
      sprintIds.length > 0 ? deps.listSprints(sprintIds) : [],
      teamIds.length > 0 ? deps.listTeams(teamIds) : [],
    ]);

    const sprintNames = new Map(
      namedIdRowsSchema.parse(rawSprints).map((s) => [s.id, s.name]),
    );
    const teamNames = new Map(
      namedIdRowsSchema.parse(rawTeams).map((t) => [t.id, t.name]),
    );

    const titles = labelPeriodRounds(
      publishedPeriods.map((period) => ({
        ...period,
        sprintId: period.sprint_id,
        teamId: period.team_id,
        round: roundById.get(period.id) ?? 1,
      })),
      (period) =>
        formatPeriodTitle(
          period.title,
          period.sprint_id !== null ? sprintNames.get(period.sprint_id) : undefined,
          period.team_id !== null ? teamNames.get(period.team_id) : undefined,
        ),
    );
    const titleById = new Map([...titles].map(([period, title]) => [period.id, title]));

    const items: MyResultPeriodListItem[] = publishedPeriods
      .toSorted((a, b) =>
        (b.published_at ?? b.ends_at).localeCompare(a.published_at ?? a.ends_at),
      )
      .map((period) => ({
        id: period.id,
        title: titleById.get(period.id) ?? DEFAULT_PERIOD_TITLE,
        publishedAt: period.published_at ?? null,
      }));

    return { ok: true, data: items };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: RESULT_MESSAGES.loadFailed };
  }
}

export async function loadMyPeriodResults(
  periodId: unknown,
  deps: LoadMyPeriodResultsDeps,
): Promise<ActionResult<MyPeriodResultView>> {
  try {
    // 1. Session and role check first (ADR-0005, ADR-0013).
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    // 2. Validate period ID before touching the database.
    const parsedId = periodIdSchema.safeParse(periodId);
    if (!parsedId.success) {
      return { ok: false, message: RESULT_MESSAGES.periodNotFound };
    }

    // 3. Period must exist and have published results.
    const rawPeriod = await deps.getPeriod(parsedId.data);
    if (rawPeriod === null) {
      return { ok: false, message: RESULT_MESSAGES.periodNotFound };
    }
    const period = periodDetailSchema.parse(rawPeriod);
    if (period.result_status !== "published") {
      return { ok: false, message: RESULT_MESSAGES.notPublished };
    }

    // 4. Load the signed-in user's own stored results, comments, and sprint/team labels.
    const sprintIds = period.sprint_id != null ? [period.sprint_id] : [];
    const teamIds = period.team_id != null ? [period.team_id] : [];

    const [rawResultRows, rawCommentRows, rawSprints, rawTeams, rawTypeWeights] =
      await Promise.all([
        deps.listMyParticipantResults(period.id, auth.userId),
        deps.listMyComments(period.id),
        sprintIds.length > 0 ? deps.listSprints(sprintIds) : [],
        teamIds.length > 0 ? deps.listTeams(teamIds) : [],
        deps.listTypeWeights ? deps.listTypeWeights(period.id) : [],
      ]);
    const typeWeights = typeWeightRowsSchema
      .parse(rawTypeWeights ?? [])
      .map((w) => ({ typeId: w.evaluation_type, weight: w.weight }));

    // Defense in depth: strictly keep only the signed-in participant's rows and the 4 participant relations.
    // `member_to_*` evaluations are excluded from both scores and comments so neither appears inconsistently.
    const ownResults = resultRowsSchema
      .parse(rawResultRows)
      .filter(
        (row) =>
          row.participant_id === auth.userId &&
          row.rater_type !== null &&
          isParticipantRelation(row.rater_type),
      );

    const ownComments = commentRowsSchema
      .parse(rawCommentRows)
      .filter((row) => isParticipantRelation(row.rater_type))
      // Inventory questions have no competency: the participant's own answers, not shown per competency.
      .flatMap((row) => (row.competency_id === null ? [] : [{ ...row, competency_id: row.competency_id }]));

    const sprintNames = new Map(
      namedIdRowsSchema.parse(rawSprints).map((s) => [s.id, s.name]),
    );
    const teamNames = new Map(
      namedIdRowsSchema.parse(rawTeams).map((t) => [t.id, t.name]),
    );

    const competencyIds = [
      ...new Set([
        ...ownResults.flatMap((row) => (row.competency_id ? [row.competency_id] : [])),
        ...ownComments.map((row) => row.competency_id),
      ]),
    ];

    // Collect evaluator user IDs strictly for `mentor` and `program_team` (AC2, AC3).
    const identifiedRaterIds = [
      ...new Set([
        ...ownResults.flatMap((row) => {
          const safeId = stripAnonymousRaterId(row.rater_type, row.rater_id);
          return safeId ? [safeId] : [];
        }),
        ...ownComments.flatMap((row) => {
          const safeId = stripAnonymousRaterId(row.rater_type, row.rater_id);
          return safeId ? [safeId] : [];
        }),
      ]),
    ];

    const [rawCompetencies, rawUsers] = await Promise.all([
      competencyIds.length > 0 ? deps.listCompetencies(competencyIds) : [],
      identifiedRaterIds.length > 0 ? deps.listUsers(identifiedRaterIds) : [],
    ]);

    const competencyNames = new Map(
      competencyRowsSchema.parse(rawCompetencies).map((c) => [c.id, c.name]),
    );
    const competencyNamesFromComments = new Map(
      ownComments.flatMap((row) =>
        row.competency_name?.trim() ? [[row.competency_id, row.competency_name.trim()] as const] : [],
      ),
    );
    const usersById = new Map(
      userRowsSchema
        .parse(rawUsers)
        .map((u) => [u.id, { name: u.name, surname: u.surname }]),
    );
    const nameOf = (userId: string) => formatUserName(usersById.get(userId));

    const competencies: MyCompetencyResultView[] = competencyIds
      .map((competencyId): MyCompetencyResultView => {
        const competencyResults = ownResults.filter(
          (row) => row.competency_id === competencyId,
        );

        // Group raw comments by `(relation, safeRaterId)` before building cells so an
        // open-ended-only competency with < 3 peer comments is also treated as below threshold.
        const commentBuckets = new Map<
          string,
          { relation: Relation; safeRaterId: string | null; kind: CommentKind; rawTexts: string[] }
        >();

        for (const row of ownComments) {
          if (row.competency_id !== competencyId) continue;
          if (!isParticipantRelation(row.rater_type)) continue;
          const safeRaterId = stripAnonymousRaterId(row.rater_type, row.rater_id);
          const key = `${row.rater_type}\u0000${safeRaterId ?? ""}\u0000${row.comment_kind}`;
          const existing = commentBuckets.get(key) ?? {
            relation: row.rater_type,
            safeRaterId,
            kind: row.comment_kind,
            rawTexts: [],
          };
          existing.rawTexts.push(...row.texts);
          commentBuckets.set(key, existing);
        }

        // Every kind counts toward the peer threshold (the kind only splits the same comments).
        const peerCommentCount = [...commentBuckets.values()]
          .filter((bucket) => bucket.relation === "teammate" && bucket.safeRaterId === null)
          .reduce((sum, bucket) => sum + bucket.rawTexts.filter((t) => t.trim().length > 0).length, 0);

        const relations: MyRelationCell[] = RELATIONS.map((relation): MyRelationCell => {
          const combined = competencyResults.find(
            (row) => row.rater_type === relation && !row.rater_id?.trim(),
          );

          // AC2: Threshold (< 3 evaluators) applies ONLY to `ANONYMOUS_RELATIONS` (`teammate`).
          // Never hides `self`, `mentor`, or `program_team`.
          const belowThreshold =
            ANONYMOUS_RELATIONS.has(relation) &&
            (combined?.hidden_by_threshold === true ||
              (combined?.avg_score != null &&
                combined.rater_count < MIN_ANONYMOUS_RATER_COUNT) ||
              (peerCommentCount > 0 &&
                (combined?.rater_count ?? 0) < MIN_ANONYMOUS_RATER_COUNT &&
                peerCommentCount < MIN_ANONYMOUS_RATER_COUNT));

          if (belowThreshold) {
            return {
              relation,
              status: "insufficient_responses",
              score: null,
              raterCount: null,
              raters: [],
            };
          }

          if (!combined || combined.avg_score === null) {
            return {
              relation,
              status: "no_evaluation",
              score: null,
              raterCount: null,
              raters: [],
            };
          }

          const raters: MyNamedRaterScore[] = isIdentifiedRaterType(relation)
            ? competencyResults
                .flatMap((row) => {
                  if (row.rater_type !== relation) return [];
                  const safeRaterId = stripAnonymousRaterId(relation, row.rater_id);
                  if (!safeRaterId) return [];
                  return [{ raterName: nameOf(safeRaterId), score: row.avg_score }];
                })
                .toSorted((a, b) => a.raterName.localeCompare(b.raterName, "tr"))
            : [];

          return {
            relation,
            status: "scored",
            // AC4: Use the exact stored average from `deg360.get_my_results` without recalculation.
            score: combined.avg_score,
            raterCount: combined.rater_count,
            raters,
          };
        });

        const peerCell = relations.find((r) => r.relation === "teammate")!;
        const combinedPeer = competencyResults.find(
          (row) => row.rater_type === "teammate" && !row.rater_id?.trim(),
        );
        // AC2 + Review Finding 1: Hide `teammate` comments whenever the competency's peer result
        // is below the 3-evaluator threshold.
        const hidePeerComments =
          peerCell.status === "insufficient_responses" ||
          (combinedPeer !== undefined &&
            combinedPeer.rater_count < MIN_ANONYMOUS_RATER_COUNT);

        const comments: MyCommentGroup[] = [...commentBuckets.values()]
          .flatMap((bucket): MyCommentGroup[] => {
            if (ANONYMOUS_RELATIONS.has(bucket.relation) && hidePeerComments) {
              return [];
            }

            const seed = [
              period.id,
              auth.userId,
              competencyId,
              bucket.relation,
              bucket.safeRaterId ?? "",
              // Typed comments get their own order; untyped keep the old seed (same order as before).
              ...(bucket.kind === "unspecified" ? [] : [bucket.kind]),
            ].join("\u0000");
            const shuffled = shuffleComments(bucket.rawTexts, seed);
            if (shuffled.length === 0) return [];

            return [
              {
                relation: bucket.relation,
                raterName: bucket.safeRaterId ? nameOf(bucket.safeRaterId) : null,
                kind: bucket.kind,
                texts: shuffled,
              },
            ];
          })
          .toSorted(
            (a, b) =>
              RELATIONS.indexOf(a.relation) - RELATIONS.indexOf(b.relation) ||
              (a.raterName ?? "").localeCompare(b.raterName ?? "", "tr") ||
              COMMENT_KINDS.indexOf(a.kind) - COMMENT_KINDS.indexOf(b.kind),
          );

        const cellOf = (relation: Relation) => relations.find((r) => r.relation === relation)!;
        const scoredOf = (relation: Relation) => {
          const cell = cellOf(relation);
          return cell.status === "scored" ? cell.score : null;
        };

        // US 3.1.3 AC3: akran 3 kişiden azsa etiket yok; mentorla ayrıca hesaplanmaz.
        const selfGapStatus = participantSelfGapStatus({
          selfScore: scoredOf("self"),
          peerScore: scoredOf("teammate"),
          mentorScore: scoredOf("mentor"),
          typeWeights,
          peerRaterCount: peerCell.raterCount ?? 0,
          peerHidden: peerCell.status === "insufficient_responses",
        });
        return {
          id: competencyId,
          name:
            competencyNames.get(competencyId) ??
            competencyNamesFromComments.get(competencyId) ??
            "Adı bilinmeyen yetkinlik",
          relations,
          comments,
          selfGapLabel: selfGapStatus === "aligned" ? null : selfGapStatus,
          selfGapAligned: selfGapStatus === "aligned",
        };
      })
      .toSorted((a, b) => a.name.localeCompare(b.name, "tr"));

    return {
      ok: true,
      data: {
        period: {
          id: period.id,
          title: formatPeriodTitle(
            period.title,
            period.sprint_id != null ? sprintNames.get(period.sprint_id) : undefined,
            period.team_id != null ? teamNames.get(period.team_id) : undefined,
          ),
          updatedAt: period.results_updated_at ?? null,
        },
        competencies,
      },
    };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: RESULT_MESSAGES.loadFailed };
  }
}
