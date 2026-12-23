// Sprint wizard, Kontrol step: how much each scored type counts in the overall score
// (Efe, 21 Ara) and each competency inside a type's score (PO, 23 Ara). Under the Özet
// card. The rules are in sprint-wizard-weights.ts. No hooks: the screen keeps the typed values.

import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { SectionCard } from "@/components/ui-kit/section-card";

import { evaluationTypeOf, type EvaluationTypeKey } from "./evaluation-types";
import {
  competencyWeightsError,
  effectiveCompetencyWeights,
  effectiveTypeWeights,
  typeWeightsError,
  weightedTypeKeys,
  weightTotal,
  type ScoredCompetency,
  type SprintWizardCompetencyWeights as CompetencyWeightValues,
  type SprintWizardTypeWeights as TypeWeightValues,
  type WeightedTypeKey,
} from "./sprint-wizard-weights";

export const TYPE_WEIGHTS_TITLE = "Değerlendirme türlerinin genel puana etkisi";
export const TYPE_WEIGHTS_DESCRIPTION =
  "Yalnız katılımcıya verilen sayısal puanlar. Toplam %100 olmalıdır; her yeni döneme aynı ağırlıklar yazılır.";
export const NO_WEIGHTED_TYPE_TEXT =
  "Seçilen türlerden hiçbiri genel puana girmiyor. Genel puan Öz, Akran ve Mentor değerlendirmesinden hesaplanır.";
export const COMPETENCY_WEIGHTS_TITLE = "Yetkinliklerin puana etkisi";
export const COMPETENCY_WEIGHTS_DESCRIPTION =
  "Her yetkinliğin Öz, Akran ve Mentor puanı içindeki payı. Toplam %100 olmalıdır. Bir türde puanı olmayan yetkinliğin payı, o türdeki diğer yetkinliklere oranlarına göre dağıtılır.";
export const NO_SCORED_COMPETENCY_TEXT = "Seçilen sorular arasında puanlamaya giren yetkinlik yok.";

function formatTotal(total: number): string {
  return String(Math.round(total * 100) / 100).replace(".", ",");
}

/** One percent input per row, the total and the problem below. */
function WeightInputs({
  slot,
  rows,
  error,
  onChange,
}: {
  /** data-slot of the list and the prefix of the total's. */
  slot: string;
  rows: readonly { key: string; inputId: string; label: string; value: string }[];
  error: string | null;
  onChange: (key: string, value: string) => void;
}) {
  const total = weightTotal(Object.fromEntries(rows.map((row) => [row.key, row.value])));
  return (
    <div data-slot={slot} className="flex flex-col gap-3">
      <dl className="flex flex-col">
        {rows.map((row) => (
          <div
            key={row.key}
            className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-[var(--border-card)] py-3"
          >
            <dt>
              <label htmlFor={row.inputId} className="text-sm text-[var(--text-primary)]">
                {row.label}
              </label>
            </dt>
            <dd className="flex items-center gap-2">
              <Input
                id={row.inputId}
                type="number"
                inputMode="decimal"
                min={0.01}
                max={100}
                step="any"
                className="w-24 text-right tabular-nums"
                value={row.value}
                aria-invalid={error !== null || undefined}
                onChange={(event) => onChange(row.key, event.target.value)}
              />
              <span aria-hidden="true" className="text-sm text-[var(--text-secondary)]">
                %
              </span>
            </dd>
          </div>
        ))}
        <div className="flex flex-wrap items-center justify-between gap-x-6 py-3">
          <dt className="text-sm font-semibold text-[var(--text-primary)]">Toplam</dt>
          <dd data-slot={`${slot}-total`} className="font-semibold tabular-nums text-[var(--text-primary)]">
            %{formatTotal(total)}
          </dd>
        </div>
      </dl>
      {error && <StatusMessage variant="error">{error}</StatusMessage>}
    </div>
  );
}

export function SprintWizardTypeWeights({
  types,
  weights,
  onChange,
}: {
  types: readonly EvaluationTypeKey[];
  weights: TypeWeightValues;
  onChange: (key: WeightedTypeKey, value: string) => void;
}) {
  const keys = weightedTypeKeys(types);
  const values = effectiveTypeWeights(types, weights);

  return (
    <SectionCard as="h2" title={TYPE_WEIGHTS_TITLE} description={TYPE_WEIGHTS_DESCRIPTION}>
      {keys.length === 0 ? (
        <p className="text-sm text-[var(--text-secondary)]">{NO_WEIGHTED_TYPE_TEXT}</p>
      ) : (
        <WeightInputs
          slot="type-weights"
          rows={keys.map((key) => ({
            key,
            inputId: `sprint-wizard-type-weight-${key}`,
            label: evaluationTypeOf(key).label,
            value: values[key],
          }))}
          error={typeWeightsError(types, weights)}
          onChange={(key, value) => onChange(key as WeightedTypeKey, value)}
        />
      )}
    </SectionCard>
  );
}

export function SprintWizardCompetencyWeights({
  competencies,
  weights,
  onChange,
}: {
  competencies: readonly ScoredCompetency[];
  weights: CompetencyWeightValues;
  onChange: (competencyId: string, value: string) => void;
}) {
  const values = effectiveCompetencyWeights(competencies, weights);

  return (
    <SectionCard as="h2" title={COMPETENCY_WEIGHTS_TITLE} description={COMPETENCY_WEIGHTS_DESCRIPTION}>
      {competencies.length === 0 ? (
        <p className="text-sm text-[var(--text-secondary)]">{NO_SCORED_COMPETENCY_TEXT}</p>
      ) : (
        <WeightInputs
          slot="competency-weights"
          rows={competencies.map(({ id, name }) => ({
            key: id,
            inputId: `sprint-wizard-competency-weight-${id}`,
            label: name,
            value: values[id],
          }))}
          error={competencyWeightsError(competencies, weights)}
          onChange={onChange}
        />
      )}
    </SectionCard>
  );
}
