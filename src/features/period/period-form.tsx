"use client";

import Link from "next/link";
import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, type FieldError } from "react-hook-form";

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

import { createPeriodAction } from "./actions";
import { selectClassName } from "./form-styles";
import type { SelectOption } from "./load-period-form-options";
import { PERIOD_LIST_PATH, periodListHref } from "./period-list-filters";
import { MESSAGES } from "./period-messages";
import { periodFormSchema, type PeriodFormValues } from "./schemas";

const PERIOD_FORM_FIELDS: readonly (keyof PeriodFormValues)[] = [
  "sprintId",
  "teamId",
  "startsAt",
  "endsAt",
];

type FeedbackLink = { href: string; label: string };

type FormFeedback =
  | { type: "success"; message: string; links: readonly FeedbackLink[] }
  | { type: "error"; message: string; links?: readonly FeedbackLink[] };

type PeriodFormProps = {
  sprints: SelectOption[];
  teams: SelectOption[];
};

export function PeriodForm({ sprints, teams }: PeriodFormProps) {
  const [feedback, setFeedback] = useState<FormFeedback | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    trigger,
    formState: { errors, isValid, isSubmitting, touchedFields },
  } = useForm<PeriodFormValues>({
    resolver: zodResolver(periodFormSchema),
    // Show a field's error after the user leaves it (US 1.1.5 AC1).
    mode: "onTouched",
    defaultValues: { sprintId: "", teamId: "", startsAt: "", endsAt: "" },
  });

  async function onSubmit(values: PeriodFormValues) {
    setFeedback(null);

    try {
      const result = await createPeriodAction(values);

      if (result.ok) {
        reset();
        setFeedback({
          type: "success",
          message: "Dönem taslak olarak oluşturuldu.",
          // Next step after creating a period: adding its questions (US 1.2.1),
          // followed by viewing the period list (US 1.1.2).
          links: [
            {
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
        "existingPeriodId" in result || result.message === MESSAGES.conflict;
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
          : undefined,
      });
    } catch {
      setFeedback({
        type: "error",
        message: "Dönem oluşturulamadı. Lütfen tekrar deneyin.",
      });
    }
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>
          <h1>Yeni değerlendirme dönemi</h1>
        </CardTitle>
        <CardDescription>
          Sprint, ekip ve tarih aralığını seçin. Dönem Taslak olarak oluşur.
        </CardDescription>
      </CardHeader>
      <form
        noValidate
        onSubmit={handleSubmit(onSubmit, () => setFeedback(null))}
      >
        <CardContent className="flex flex-col gap-4">
          <Field id="sprintId" label="Sprint" error={errors.sprintId}>
            <select
              id="sprintId"
              className={selectClassName}
              aria-required="true"
              aria-invalid={errors.sprintId ? true : undefined}
              aria-describedby={errors.sprintId ? "sprintId-error" : undefined}
              {...register("sprintId")}
            >
              <option value="">Sprint seçin</option>
              {sprints.map((sprint) => (
                <option key={sprint.id} value={sprint.id}>
                  {sprint.name}
                </option>
              ))}
            </select>
          </Field>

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
              {...register("endsAt")}
            />
          </Field>
        </CardContent>
        <CardFooter className="mt-4 flex flex-col items-start gap-3">
          {/* Disabled until every field is valid (US 1.1.5 AC1). */}
          <Button type="submit" disabled={!isValid || isSubmitting}>
            {isSubmitting ? "Kaydediliyor…" : "Oluştur"}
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
