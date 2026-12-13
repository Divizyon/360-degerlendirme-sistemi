// Ağırlık sayfasının verisi (US 1.2.3, T1.2.3-02). Yalnızca kurallar; gerçek `deps` data.ts'dedir.
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import { checkWeightsEditable } from "./rules";
import { EVALUATION_TYPES, type EvaluationWeightsInput } from "./schemas";
import { WEIGHT_MESSAGES } from "./save-weights";

export type WeightsPageData = {
  period: { id: string; title: string | null };
  /** Kayıtlı ağırlıklar; yeni dönemde boş. */
  saved: EvaluationWeightsInput["weights"];
  /** Yalnızca taslak dönemde ve düzenleme izni varsa (AC6). */
  editable: boolean;
};

export interface LoadWeightsDeps {
  getUserId(): Promise<string | null>;
  /** ortak.has_permission('degerlendirme', 'period_type_weights', 'read'). */
  canReadWeights(): Promise<boolean>;
  /** period_type_weights için create, update ve delete izinlerinin hepsi. */
  canEditWeights(): Promise<boolean>;
  getPeriod(periodId: string): Promise<unknown>;
  listWeights(periodId: string): Promise<unknown>;
  logError?(error: unknown): void;
}

const periodIdSchema = z.guid();
const periodSchema = z.object({ id: z.string(), title: z.string().nullable(), status: z.string() });
const weightRowsSchema = z.array(
  z.object({ evaluation_type: z.enum(EVALUATION_TYPES), weight: z.coerce.number() }),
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

    const [canEdit, weightRows] = await Promise.all([deps.canEditWeights(), deps.listWeights(id.data)]);
    const order = (type: string) => EVALUATION_TYPES.indexOf(type as (typeof EVALUATION_TYPES)[number]);

    return {
      ok: true,
      data: {
        period: { id: period.id, title: period.title },
        saved: weightRowsSchema
          .parse(weightRows)
          .toSorted((a, b) => order(a.evaluation_type) - order(b.evaluation_type))
          .map((row) => ({ evaluationType: row.evaluation_type, weight: row.weight })),
        editable: canEdit && checkWeightsEditable(period.status).ok,
      },
    };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: WEIGHT_MESSAGES.loadFailed };
  }
}
