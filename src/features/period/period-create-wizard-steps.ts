// Steps of the "create a period" wizard (period-create-wizard.tsx).
// Pure: which fields each step holds, the step check (the same Zod schema as the
// form and the server, ADR-0007), and the texts of the review step. Saving still
// goes through createPeriodAction with the whole form; only the screen is split.

import { RATER_TYPE_LABELS } from "@/lib/rater-types";

import { formatIstanbulDateTime, parseIstanbulDateTime } from "./date-time";
import type { SelectOption } from "./load-period-form-options";
import { PERIOD_FORM_FIELDS, type PeriodFormField } from "./period-form-result";
import {
  createPeriodFormSchema,
  isInventorySource,
  PERIOD_RELATION_GROUP_LABELS,
  PERIOD_RELATION_GROUP_TO_RATER_TYPES,
  PERIOD_RELATION_GROUPS,
  PERIOD_SOURCE_LABELS,
  type PeriodFormInput,
  type PeriodFormSource,
  type PeriodFormValues,
  type PeriodRelationGroup,
} from "./schemas";

export const WIZARD_STEPS = [
  { id: "sprint", label: "Sprint" },
  { id: "types", label: "Türler" },
  { id: "assignments", label: "Atamalar" },
  { id: "forms", label: "Formlar" },
  { id: "schedule", label: "Takvim" },
  { id: "review", label: "Kontrol" },
] as const;

/** Info text of the Atamalar step. */
export const ASSIGNMENTS_INFO =
  "Atamalar ekip üyeliğinden oluşur; kişi bazında değişikliği taslakta yaparsın.";

/** Info text of the Formlar step: questions are added after the period exists. */
export const FORMS_INFO =
  "Sorular dönem oluşturulduktan sonra dönemin Sorular sayfasında eklenir.";

export type WizardStepId = (typeof WIZARD_STEPS)[number]["id"];

export const WIZARD_STEP_LABELS: readonly string[] = WIZARD_STEPS.map((step) => step.label);

export const LAST_WIZARD_STEP_INDEX = WIZARD_STEPS.length - 1;

/**
 * Fields checked when leaving a step. Fields the chosen source does not use are
 * left out: a peer import period has a title instead of sprint and team, and
 * only a system period has relations and a peer count (see schemas.ts).
 */
export function wizardStepFields(
  stepId: WizardStepId,
  source: PeriodFormSource,
): PeriodFormField[] {
  const isPeerImport = source === "peer_import";
  const isSystem = source === "system";
  switch (stepId) {
    case "sprint":
      return isPeerImport ? ["source"] : ["source", "sprintId", "teamId"];
    case "types":
      return isSystem ? ["relationGroups"] : [];
    case "assignments":
      return isSystem ? ["peerCount"] : [];
    case "schedule":
      return isPeerImport ? ["title", "startsAt", "endsAt"] : ["startsAt", "endsAt"];
    case "forms":
    case "review":
      return [];
  }
}

/** Index of the step that holds `field` for this source; -1 when no step shows it. */
export function wizardStepIndexOfField(field: string, source: PeriodFormSource): number {
  return WIZARD_STEPS.findIndex((step) =>
    (wizardStepFields(step.id, source) as string[]).includes(field),
  );
}

/**
 * First step that holds one of `fields` (e.g. fields the server rejected), so the
 * wizard can go back to it. Null when none of them is on a step.
 */
export function firstWizardStepWithError(
  fields: Iterable<string>,
  source: PeriodFormSource,
): number | null {
  let first: number | null = null;
  for (const field of fields) {
    const index = wizardStepIndexOfField(field, source);
    if (index >= 0 && (first === null || index < first)) first = index;
  }
  return first;
}

/**
 * The step's errors, one message per field, from the whole-form schema. Errors of
 * fields on later steps (e.g. empty dates while on the sprint step) are ignored.
 * `now` is injectable so tests do not depend on the current date.
 */
export function wizardStepErrors(
  input: PeriodFormInput,
  stepId: WizardStepId,
  now: () => Date = () => new Date(),
): Partial<Record<PeriodFormField, string>> {
  const source = input.source ?? "system";
  const fields = new Set<string>(wizardStepFields(stepId, source));
  const result = createPeriodFormSchema(now).safeParse(input);
  const errors: Partial<Record<PeriodFormField, string>> = {};
  if (result.success) return errors;

  for (const issue of result.error.issues) {
    const field = issue.path[0];
    if (typeof field !== "string" || !fields.has(field)) continue;
    const key = field as PeriodFormField;
    errors[key] ??= issue.message;
  }
  // Same order as the form, so the first error is the first field on screen.
  return Object.fromEntries(
    PERIOD_FORM_FIELDS.filter((field) => errors[field] !== undefined).map((field) => [
      field,
      errors[field],
    ]),
  );
}

/** "Mentor ↔ Üye" → "Mentor → Üye, Üye → Mentor": the relations behind a group. */
export function relationGroupDetail(group: PeriodRelationGroup): string {
  return PERIOD_RELATION_GROUP_TO_RATER_TYPES[group]
    .map((raterType) => RATER_TYPE_LABELS[raterType])
    .join(", ");
}

/**
 * Evaluation types the new period will have. A system period has the chosen
 * relation groups. An inventory has self answers only and a peer import has peer
 * answers only; both come from a file (create-period.ts → assignmentColumns).
 */
export function periodTypeLabels(
  source: PeriodFormSource,
  relationGroups: readonly PeriodRelationGroup[],
): string[] {
  if (isInventorySource(source)) {
    return [`${RATER_TYPE_LABELS.self} (${PERIOD_SOURCE_LABELS[source].toLocaleLowerCase("tr-TR")}, dosyadan aktarılır)`];
  }
  if (source === "peer_import") {
    return [`${RATER_TYPE_LABELS.teammate} (dosyadan aktarılır)`];
  }
  return PERIOD_RELATION_GROUPS.filter((group) => relationGroups.includes(group)).map(
    (group) => PERIOD_RELATION_GROUP_LABELS[group],
  );
}

export type WizardReviewRow = { label: string; value: string };

const NONE = "—";

function optionName(options: readonly SelectOption[], id: string): string {
  return options.find((option) => option.id === id)?.name ?? NONE;
}

function formatDateTimeField(value: string): string {
  const date = parseIstanbulDateTime(value);
  return date ? formatIstanbulDateTime(date) : NONE;
}

/** Rows of the summary table on the review step. */
export function wizardReviewRows(
  values: PeriodFormValues,
  options: { sprints: readonly SelectOption[]; teams: readonly SelectOption[] },
): WizardReviewRow[] {
  const isPeerImport = values.source === "peer_import";
  const isSystem = values.source === "system";
  const types = periodTypeLabels(values.source, values.relationGroups);
  const peerCount = !isSystem
    ? "Aktarımla belirlenir"
    : values.relationGroups.includes("peer")
      ? values.peerCount
      : "Akran değerlendirmesi yok";

  return [
    { label: "Kaynak", value: PERIOD_SOURCE_LABELS[values.source] },
    ...(isPeerImport
      ? [{ label: "Dönem adı", value: values.title || NONE }]
      : [
          { label: "Sprint", value: optionName(options.sprints, values.sprintId) },
          { label: "Ekip", value: optionName(options.teams, values.teamId) },
        ]),
    { label: "Türler", value: types.length > 0 ? types.join(", ") : NONE },
    { label: "Akran sayısı", value: peerCount },
    {
      label: "Tarih aralığı",
      value: `${formatDateTimeField(values.startsAt)} – ${formatDateTimeField(values.endsAt)} (Türkiye saati)`,
    },
  ];
}

/** Address bar parameter that preselects the period source (`/donemler/yeni?kaynak=bagimsiz`). */
export const NEW_PERIOD_SOURCE_PARAM = "kaynak";

/**
 * `?kaynak=` values: "bagimsiz" ("Sprintten bağımsız form gönder", 026 EK 4)
 * opens the wizard on a source without a sprint, the baseline inventory.
 */
const SOURCE_PARAM_VALUES: Readonly<Record<string, PeriodFormSource>> = {
  bagimsiz: "baseline_inventory",
};

/** Source to preselect on the first step; undefined keeps the form's default. */
export function parseInitialPeriodSource(value: unknown): PeriodFormSource | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === "string" && Object.hasOwn(SOURCE_PARAM_VALUES, raw) ? SOURCE_PARAM_VALUES[raw] : undefined;
}
