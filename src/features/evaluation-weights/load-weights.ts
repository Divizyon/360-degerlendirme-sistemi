// Ağırlık sayfasının verisi (US 1.2.3, T1.2.3-02). Yalnızca kurallar; gerçek `deps` data.ts'dedir.
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import { type InventoryOptions, inventoryPeriodRowsSchema, toInventoryOptions } from "./inventory-sources";
import { checkWeightsEditable, WEIGHT_RULE_MESSAGES, weightsSaveRecalculates } from "./rules";
import { EVALUATION_TYPES, type EvaluationWeightsInput } from "./schemas";
import { WEIGHT_MESSAGES } from "./save-weights";

export type WeightsPageData = {
  period: { id: string; title: string | null };
  /** Kayıtlı ağırlıklar; yeni dönemde boş. */
  saved: EvaluationWeightsInput["weights"];
  /** Sonuçlar yayımlanmadıysa ve düzenleme izni varsa. */
  editable: boolean;
  /** Neden düzenlenemiyor (sonuçlar yayımlandı); düzenlenebilir ya da yalnız izin yoksa null. */
  lockedMessage: string | null;
  /** Açık/kapalı dönemde kayıt puanları yeniden hesaplatır; kaydet düğmesinin yanında söylenir. */
  saveRecalculates: boolean;
  /** The team's inventory periods per inventory type (karar #94); empty when the period has no team. */
  inventoryOptions: InventoryOptions;
};

export interface LoadWeightsDeps {
  getUserId(): Promise<string | null>;
  /** ortak.has_permission('degerlendirme', 'period_type_weights', 'read'). */
  canReadWeights(): Promise<boolean>;
  /** period_type_weights için create, update ve delete izinlerinin hepsi. */
  canEditWeights(): Promise<boolean>;
  getPeriod(periodId: string): Promise<unknown>;
  listWeights(periodId: string): Promise<unknown>;
  /** deg360.periods of the team with source baseline_inventory / end_inventory. */
  listInventoryPeriods(teamId: number): Promise<unknown>;
  logError?(error: unknown): void;
}

const periodIdSchema = z.guid();
const periodSchema = z.object({
  id: z.string(),
  title: z.string().nullable(),
  status: z.string(),
  result_status: z.string().nullable(),
  team_id: z.number().nullish(),
});
const weightRowsSchema = z.array(
  z.object({
    evaluation_type: z.enum(EVALUATION_TYPES),
    weight: z.coerce.number(),
    source_period_id: z.string().nullish(),
  }),
);

export async function loadWeights(
  periodId: unknown,
  deps: LoadWeightsDeps,
): Promise<ActionResult<WeightsPageData>> {
  try {
    if (!(await deps.getUserId())) return { ok: false, message: WEIGHT_MESSAGES.notSignedIn };
    if (!(await deps.canReadWeights())) return { ok: false, message: WEIGHT_MESSAGES.forbidden };

    const id = periodIdSchema.safeParse(periodId);
    if (!id.success) return { ok: false, message: WEIGHT_MESSAGES.periodNotFound };

    const periodRow = await deps.getPeriod(id.data);
    if (periodRow === null) return { ok: false, message: WEIGHT_MESSAGES.periodNotFound };
    const period = periodSchema.parse(periodRow);

    const teamId = period.team_id ?? null;
    const [canEdit, weightRows, inventoryRows] = await Promise.all([
      deps.canEditWeights(),
      deps.listWeights(id.data),
      teamId === null ? Promise.resolve([]) : deps.listInventoryPeriods(teamId),
    ]);
    const order = (type: string) => EVALUATION_TYPES.indexOf(type as (typeof EVALUATION_TYPES)[number]);

    return {
      ok: true,
      data: {
        period: { id: period.id, title: period.title },
        saved: weightRowsSchema
          .parse(weightRows)
          .toSorted((a, b) => order(a.evaluation_type) - order(b.evaluation_type))
          .map((row) => ({
            evaluationType: row.evaluation_type,
            weight: row.weight,
            sourcePeriodId: row.source_period_id ?? null,
          })),
        editable: canEdit && checkWeightsEditable(period.result_status).ok,
        lockedMessage: checkWeightsEditable(period.result_status).ok ? null : WEIGHT_RULE_MESSAGES.locked,
        saveRecalculates: weightsSaveRecalculates(period.status),
        inventoryOptions: toInventoryOptions(inventoryPeriodRowsSchema.parse(inventoryRows)),
      },
    };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: WEIGHT_MESSAGES.loadFailed };
  }
}
