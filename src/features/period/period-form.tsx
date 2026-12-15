"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch, type FieldError } from "react-hook-form";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";

import { createPeriodAction, updatePeriodAction } from "./actions";
import { defaultPeriodEndsAt } from "./date-time";
import { selectClassName } from "./form-styles";
import { inventoryImportHref } from "./inventory-answers";
import type {
  SelectOption,
  SprintOption,
  TeamSelectOption,
} from "./load-period-form-options";
import { PERIOD_LIST_PATH, periodListHref } from "./period-list-filters";
import {
  EDIT_MESSAGES,
  formatSmallTeamPeerWarning,
  MESSAGES,
} from "./period-messages";
import {
  DEFAULT_PEER_COUNT,
  isInventorySource,
  MAX_PEER_COUNT,
  MIN_PEER_COUNT,
  needsSmallTeamPeerWarning,
  PERIOD_FORM_SOURCES,
  PERIOD_RELATION_GROUP_LABELS,
  PERIOD_RELATION_GROUPS,
  PERIOD_SOURCE_LABELS,
  PERIOD_TITLE_MAX_LENGTH,
  periodFormSchema,
  type PeriodFormInput,
  type PeriodFormSource,
  type PeriodFormValues,
} from "./schemas";

const PERIOD_FORM_FIELDS: readonly (keyof PeriodFormValues)[] = [
  "source",
  "title",
  "sprintId",
  "teamId",
  "relationGroups",
  "peerCount",
  "startsAt",
  "endsAt",
];

type FeedbackLink = { href: string; label: string };

type FormFeedback =
  | { type: "success"; message: string; links: readonly FeedbackLink[] }
  | { type: "error"; message: string; links?: readonly FeedbackLink[] };

type PeriodFormSprintOption = SelectOption & Partial<Pick<SprintOption, "endsOn">>;

type PeriodFormProps = {
  sprints: PeriodFormSprintOption[];
  teams: TeamSelectOption[];
  /** Given: edit this draft period (US 1.1.3). Left out: create a new one. */
  period?: { id: string; values: PeriodFormValues; activeAssignmentCount?: number };
};

const INVENTORY_HINT =
  "Ekibin envanter cevaplarının aktarılacağı dönem. Sorular iterasyonun envanter sorularından gelir; her sprint ve ekip için bir kez açılır.";

const SOURCE_HINTS: Record<PeriodFormSource, string> = {
  system: "Sprint ve ekip için uygulamada doldurulacak değerlendirme dönemi.",
  baseline_inventory: INVENTORY_HINT,
  end_inventory: INVENTORY_HINT,
  peer_import:
    "Geçmiş akran değerlendirmesi dosyasının aktarılacağı dönem. Değerlendirme görevleri aktarımla açılır.",
};

const EMPTY_VALUES: PeriodFormValues = {
  source: "system",
  title: "",
  sprintId: "",
  teamId: "",
  relationGroups: [...PERIOD_RELATION_GROUPS],
  peerCount: String(DEFAULT_PEER_COUNT),
  startsAt: "",
  endsAt: "",
};

export function PeriodForm({ sprints, teams, period }: PeriodFormProps) {
  const isEdit = period !== undefined;
  const [feedback, setFeedback] = useState<FormFeedback | null>(null);
  const [endsAtManuallyEdited, setEndsAtManuallyEdited] = useState(false);
  const {
    control,
    register,
    handleSubmit,
    reset,
    setError,
    setValue,
    trigger,
    formState: { errors, isValid, isSubmitting, touchedFields },
  } = useForm<PeriodFormInput, unknown, PeriodFormValues>({
    resolver: zodResolver(periodFormSchema),
    // Show a field's error after the user leaves it (US 1.1.5 AC1).
    mode: "onTouched",
    defaultValues: period?.values ?? EMPTY_VALUES,
  });
  const source = useWatch({ control, name: "source" }) ?? "system";
  // US 2.2.1: a peer import period has a title instead of sprint and team.
  const isPeerImport = source === "peer_import";
  // Relations and peers are chosen only when the app opens the assignments.
  const isSystem = source === "system";
  const selectedTeamId = useWatch({ control, name: "teamId" });
  const watchedRelationGroups = useWatch({ control, name: "relationGroups" });
  const selectedRelationGroups = Array.isArray(watchedRelationGroups)
    ? watchedRelationGroups
    : [];
  const peerSelected = selectedRelationGroups.includes("peer");
  const selectedTeam = teams.find((team) => team.id === selectedTeamId);
  const showSmallTeamWarning =
    isSystem &&
    needsSmallTeamPeerWarning(selectedTeam?.memberCount, peerSelected);
  const relationGroupsError =
    errors.relationGroups?.message ?? errors.relationGroups?.root?.message;

  // Edit mode: check the loaded values once, so a draft whose end date has
  // passed or whose sprint/team is empty shows why it cannot be saved yet,
  // instead of a silently disabled button. Create mode starts empty and keeps
  // showing errors only after a field is left.
  useEffect(() => {
    if (isEdit) void trigger();
  }, [isEdit, trigger]);

  async function onSubmit(values: PeriodFormValues) {
    setFeedback(null);

    try {
      const result = isEdit
        ? await updatePeriodAction(period.id, values)
        : await createPeriodAction(values);

      if (result.ok && isEdit) {
        // The saved values stay in the form. Same next steps as after
        // creating: the period's questions (US 1.2.1), then the list.
        setFeedback({
          type: "success",
          message: EDIT_MESSAGES.updated,
          links: [
            { href: `/donemler/${period.id}/sorular`, label: "Soruları gör" },
            { href: PERIOD_LIST_PATH, label: "Dönemleri gör" },
          ],
        });
        return;
      }

      if (result.ok) {
        setEndsAtManuallyEdited(false);
        reset();
        setFeedback({
          type: "success",
          message: "Dönem taslak olarak oluşturuldu.",
          // Next step after creating a period: adding its questions (US 1.2.1),
          // followed by viewing the period list (US 1.1.2).
          // An inventory's questions come from the iteration; its answers are imported.
          links: [
            isInventorySource(values.source)
              ? {
                  href: inventoryImportHref(values.source, result.data.id),
                  label: "Cevapları aktar",
                }
              : {
                  href: `/donemler/${result.data.id}/sorular`,
                  label: "Soruları ekle",
                },
            { href: PERIOD_LIST_PATH, label: "Dönemleri gör" },
          ],
        });
        return;
      }

      if ("fieldErrors" in result && result.fieldErrors) {
        let hasFieldError = false;

        for (const field of PERIOD_FORM_FIELDS) {
          const fieldMessages = result.fieldErrors[field];
          if (fieldMessages && fieldMessages.length > 0) {
            setError(
              field,
              { type: "server", message: fieldMessages.join(" ") },
              { shouldFocus: !hasFieldError },
            );
            hasFieldError = true;
          }
        }

        if (hasFieldError) {
          return;
        }
      }

      // There is no period detail page yet, so a conflict links to the list
      // filtered by the chosen sprint and team (US 1.1.1 AC4, US 1.1.5 AC4).
      const isConflict =
        "existingPeriodId" in result ||
        result.message === MESSAGES.conflict ||
        result.message === MESSAGES.inventoryConflict;
      // Editing a period that was deleted or opened meanwhile: the form can
      // no longer be saved, so offer the way back to the list.
      const isGone =
        isEdit &&
        (result.message === EDIT_MESSAGES.notFoundOrNotDraft ||
          result.message === EDIT_MESSAGES.notFound);
      setFeedback({
        type: "error",
        message: result.message,
        links: isConflict
          ? [
              {
                href: periodListHref({
                  sprintId: values.sprintId,
                  teamId: values.teamId,
                }),
                label: "Mevcut dönemi gör",
              },
            ]
          : isGone
            ? [{ href: PERIOD_LIST_PATH, label: "Dönemlere dön" }]
            : undefined,
      });
    } catch {
      setFeedback({
        type: "error",
        message: isEdit
          ? EDIT_MESSAGES.unexpected
          : "Dönem oluşturulamadı. Lütfen tekrar deneyin.",
      });
    }
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>
          <h1>{isEdit ? "Dönemi düzenle" : "Yeni değerlendirme dönemi"}</h1>
        </CardTitle>
        <CardDescription>
          {isEdit
            ? isSystem
              ? "Taslak dönemin sprint, ekip, atama ayarları ve tarih aralığını değiştirebilirsiniz."
              : `${PERIOD_SOURCE_LABELS[source]} döneminin sprint, ekip ve tarih aralığını değiştirebilirsiniz.`
            : "Dönem kaynağını, sprint ve ekibi (ya da aktarım döneminin adını), atama ayarlarını ve tarih aralığını seçin. Dönem Taslak olarak oluşur."}
        </CardDescription>
      </CardHeader>
      <form
        noValidate
        onSubmit={handleSubmit(onSubmit, () => setFeedback(null))}
      >
        <CardContent className="flex flex-col gap-4">
          {/* The source is chosen only when creating; it does not change afterwards. */}
          {!isEdit && (
            <Field id="source" label="Dönem kaynağı" error={errors.source}>
              <select
                id="source"
                className={selectClassName}
                aria-required="true"
                aria-invalid={errors.source ? true : undefined}
                aria-describedby={errors.source ? "source-error" : "source-hint"}
                {...register("source", {
                  // Fields of the other source are hidden; re-check so their old errors go away.
                  onChange: () => void trigger(),
                })}
              >
                {PERIOD_FORM_SOURCES.map((source) => (
                  <option key={source} value={source}>
                    {PERIOD_SOURCE_LABELS[source]}
                  </option>
                ))}
              </select>
              {!errors.source && (
                <p id="source-hint" className="text-sm text-muted-foreground">
                  {SOURCE_HINTS[source]}
                </p>
              )}
            </Field>
          )}

          {isPeerImport && (
            <Field id="title" label="Dönem adı" error={errors.title}>
              <Input
                id="title"
                maxLength={PERIOD_TITLE_MAX_LENGTH}
                aria-required="true"
                aria-invalid={errors.title ? true : undefined}
                aria-describedby={errors.title ? "title-error" : undefined}
                {...register("title")}
              />
            </Field>
          )}

          {!isPeerImport && (
          <Field id="sprintId" label="Sprint" error={errors.sprintId}>
            <select
              id="sprintId"
              className={selectClassName}
              aria-required="true"
              aria-invalid={errors.sprintId ? true : undefined}
              aria-describedby={errors.sprintId ? "sprintId-error" : undefined}
              {...register("sprintId", {
                onChange: (event) => {
                  if (isEdit || endsAtManuallyEdited) return;
                  const sprintId = event.target.value;
                  const selected = sprints.find((s) => s.id === sprintId);
                  const nextEndsAt = defaultPeriodEndsAt(selected?.endsOn) ?? "";
                  setValue("endsAt", nextEndsAt, {
                    shouldValidate: nextEndsAt !== "" || Boolean(touchedFields.endsAt),
                  });
                },
              })}
            >
              <option value="">Sprint seçin</option>
              {sprints.map((sprint) => (
                <option key={sprint.id} value={sprint.id}>
                  {sprint.name}
                </option>
              ))}
            </select>
          </Field>
          )}

          {!isPeerImport && (
          <Field id="teamId" label="Ekip" error={errors.teamId}>
            <select
              id="teamId"
              className={selectClassName}
              aria-required="true"
              aria-invalid={errors.teamId ? true : undefined}
              aria-describedby={errors.teamId ? "teamId-error" : undefined}
              {...register("teamId")}
            >
              <option value="">Ekip seçin</option>
              {teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </select>
          </Field>
          )}

          {isSystem && isEdit && (period.activeAssignmentCount ?? 0) > 0 && (
            <p
              role="status"
              className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm text-[var(--status-warning-fg)]"
            >
              {EDIT_MESSAGES.existingAssignmentsWarning}
            </p>
          )}

          {isSystem && (
            <fieldset
              className="flex flex-col gap-1.5"
              aria-describedby={
                relationGroupsError ? "relationGroups-error" : undefined
              }
            >
              <legend className="mb-1 text-sm font-medium">
                Değerlendirme ilişkileri
              </legend>
              <div className="flex flex-col gap-2">
                {PERIOD_RELATION_GROUPS.map((group) => (
                  <label
                    key={group}
                    className="flex items-center gap-2 text-sm"
                  >
                    <input
                      type="checkbox"
                      value={group}
                      {...register("relationGroups", {
                        onChange: () => {
                          void trigger(["relationGroups", "peerCount"]);
                        },
                      })}
                    />
                    {PERIOD_RELATION_GROUP_LABELS[group]}
                  </label>
                ))}
              </div>
              {relationGroupsError && (
                <p id="relationGroups-error" className="text-sm text-destructive">
                  {relationGroupsError}
                </p>
              )}
            </fieldset>
          )}

          {isSystem && (
            <Field id="peerCount" label="Akran sayısı" error={errors.peerCount}>
              <Input
                id="peerCount"
                type="number"
                min={MIN_PEER_COUNT}
                max={MAX_PEER_COUNT}
                step={1}
                disabled={!peerSelected}
                aria-invalid={errors.peerCount ? true : undefined}
                aria-describedby={
                  errors.peerCount ? "peerCount-error" : "peerCount-hint"
                }
                {...register("peerCount")}
              />
              {!errors.peerCount && (
                <p id="peerCount-hint" className="text-xs text-muted-foreground">
                  5 veya daha az kişilik ekipte herkes herkesi değerlendirir; daha büyük ekipte en az 3 akran.
                </p>
              )}
            </Field>
          )}

          {showSmallTeamWarning && selectedTeam?.memberCount !== undefined && (
            <p
              role="status"
              className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm text-[var(--status-warning-fg)]"
            >
              {formatSmallTeamPeerWarning(selectedTeam.memberCount)}
            </p>
          )}

          <Field
            id="startsAt"
            label="Başlangıç (Türkiye saati)"
            error={errors.startsAt}
          >
            <Input
              id="startsAt"
              type="datetime-local"
              aria-required="true"
              aria-invalid={errors.startsAt ? true : undefined}
              aria-describedby={errors.startsAt ? "startsAt-error" : undefined}
              {...register("startsAt", {
                // The end date rule depends on the start. Re-check the end only
                // after the user has left it once, so an untouched end field
                // shows no error yet (errors appear on leaving a field).
                onChange: () => {
                  if (touchedFields.endsAt) void trigger("endsAt");
                },
              })}
            />
          </Field>

          <Field id="endsAt" label="Bitiş (Türkiye saati)" error={errors.endsAt}>
            <Input
              id="endsAt"
              type="datetime-local"
              aria-required="true"
              aria-invalid={errors.endsAt ? true : undefined}
              aria-describedby={errors.endsAt ? "endsAt-error" : undefined}
              {...register("endsAt", {
                onChange: () => {
                  setEndsAtManuallyEdited(true);
                },
              })}
            />
          </Field>
        </CardContent>
        <CardFooter className="mt-4 flex flex-col items-start gap-3">
          {/* Disabled until every field is valid (US 1.1.5 AC1). */}
          {/* loading keeps the button width and sets aria-busy (Design Rules, section 5). */}
          <Button
            type="submit"
            disabled={!isValid}
            loading={isSubmitting}
            loadingText="Kaydediliyor…"
          >
            {isEdit ? "Değişiklikleri kaydet" : "Oluştur"}
          </Button>
          {feedback?.type === "success" && (
            <p role="status" className="text-sm text-muted-foreground">
              {feedback.message}
              <FeedbackLinks links={feedback.links} />
            </p>
          )}
          {feedback?.type === "error" && (
            <p role="alert" className="text-sm text-destructive">
              {feedback.message}
              <FeedbackLinks links={feedback.links} />
            </p>
          )}
        </CardFooter>
      </form>
    </Card>
  );
}

function FeedbackLinks({ links }: { links?: readonly FeedbackLink[] }) {
  if (!links || links.length === 0) return null;
  return links.map((link, index) => (
    <span key={link.href}>
      {index === 0 ? " " : " · "}
      <Link
        href={link.href}
        className="font-medium text-foreground underline underline-offset-4"
      >
        {link.label}
      </Link>
    </span>
  ));
}

type FieldProps = {
  id: keyof PeriodFormValues;
  label: string;
  error?: FieldError;
  children: React.ReactNode;
};

function Field({ id, label, error, children }: FieldProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error.message}
        </p>
      )}
    </div>
  );
}
