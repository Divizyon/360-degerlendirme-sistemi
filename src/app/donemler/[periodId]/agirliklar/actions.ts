"use server";

// Ağırlık Server Action'ı (US 1.2.3). İki özelliği birleştirir: ağırlık kaydı (evaluation-weights) ve kapalı,
// hesaplanmış dönemde sonuçların yeniden hesabı (results, rev25b). Özellikler birbirinin veritabanı kodunu
// import etmesin diye birleştirme sayfa katmanında yapılır (360#205 madde 4). Yetki: kaydetme izni
// save-weights-server'da, hesaplama izni computeResults'ta kendi içinde denetlenir.
import "server-only";

import { saveWeightsWithRecalculation } from "@/features/evaluation-weights/save-weights-server";
import type { WeightsSaveSummary } from "@/features/evaluation-weights/save-weights";
import { recomputeAfterWeightChange } from "@/features/results/compute-results";
import { computeResultsDeps } from "@/features/results/compute-results-deps";
import type { ActionResult } from "@/lib/action-result";

export async function saveWeightsAction(periodId: string, input: unknown): Promise<ActionResult<WeightsSaveSummary>> {
  return saveWeightsWithRecalculation(periodId, input, (id) => recomputeAfterWeightChange(id, computeResultsDeps(id)));
}
