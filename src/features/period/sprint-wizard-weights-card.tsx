// Sprint wizard, Kontrol step: how much each scored type counts in the overall score
// (Efe, 21 Ara). Under the Özet card. The rules are in sprint-wizard-weights.ts.

import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { SectionCard } from "@/components/ui-kit/section-card";

import { evaluationTypeOf, type EvaluationTypeKey } from "./evaluation-types";
import {
  effectiveTypeWeights,
  typeWeightsError,
  typeWeightTotal,
  weightedTypeKeys,
  type SprintWizardTypeWeights,
  type WeightedTypeKey,
} from "./sprint-wizard-weights";

export const TYPE_WEIGHTS_TITLE = "Değerlendirme türlerinin genel puana etkisi";
export const TYPE_WEIGHTS_DESCRIPTION =
  "Yalnız katılımcıya verilen sayısal puanlar. Toplam %100 olmalıdır; her yeni döneme aynı ağırlıklar yazılır.";
export const NO_WEIGHTED_TYPE_TEXT =
  "Seçilen türlerden hiçbiri genel puana girmiyor. Genel puan Öz, Akran ve Mentor değerlendirmesinden hesaplanır.";

function formatTotal(total: number): string {
  return String(Math.round(total * 100) / 100).replace(".", ",");
}

/** No hooks: the screen keeps the typed values. */
export function SprintWizardTypeWeights({
  types,
  weights,
  onChange,
}: {
  types: readonly EvaluationTypeKey[];
  weights: SprintWizardTypeWeights;
  onChange: (key: WeightedTypeKey, value: string) => void;
}) {
  const keys = weightedTypeKeys(types);
  const values = effectiveTypeWeights(types, weights);
  const error = typeWeightsError(types, weights);

  return (
    <SectionCard as="h2" title={TYPE_WEIGHTS_TITLE} description={TYPE_WEIGHTS_DESCRIPTION}>
      {keys.length === 0 ? (
        <p className="text-sm text-[var(--text-secondary)]">{NO_WEIGHTED_TYPE_TEXT}</p>
      ) : (
        <div data-slot="type-weights" className="flex flex-col gap-3">
          <dl className="flex flex-col">
            {keys.map((key) => {
              const id = `sprint-wizard-type-weight-${key}`;
              return (
                <div
                  key={key}
                  className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-[var(--border-card)] py-3"
                >
                  <dt>
                    <label htmlFor={id} className="text-sm text-[var(--text-primary)]">
                      {evaluationTypeOf(key).label}
                    </label>
                  </dt>
                  <dd className="flex items-center gap-2">
                    <Input
                      id={id}
                      type="number"
                      inputMode="decimal"
                      min={0.01}
                      max={100}
                      step="any"
                      className="w-24 text-right tabular-nums"
                      value={values[key]}
                      aria-invalid={error !== null || undefined}
                      onChange={(event) => onChange(key, event.target.value)}
                    />
                    <span aria-hidden="true" className="text-sm text-[var(--text-secondary)]">
                      %
                    </span>
                  </dd>
                </div>
              );
            })}
            <div className="flex flex-wrap items-center justify-between gap-x-6 py-3">
              <dt className="text-sm font-semibold text-[var(--text-primary)]">Toplam</dt>
              <dd data-slot="type-weights-total" className="font-semibold tabular-nums text-[var(--text-primary)]">
                %{formatTotal(typeWeightTotal(values))}
              </dd>
            </div>
          </dl>
          {error && <StatusMessage variant="error">{error}</StatusMessage>}
        </div>
      )}
    </SectionCard>
  );
}
