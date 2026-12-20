"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, type FieldError } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { formatDayRange } from "@/features/period/period-overview";

import { createSprintAction, updateSprintAction } from "./actions";
import { sprintListHref } from "./paths";
import {
  SPRINT_MESSAGES,
  sprintFormSchemaFor,
  type ExistingSprint,
  type SprintFormInput,
  type SprintFormValues,
} from "./schemas";

const FIELDS = ["name", "startsOn", "endsOn"] as const;

export type SprintFormProps = {
  iteration: { id: number; name: string; startsOn: string; endsOn: string };
  /**
   * Other sprints of the program period (overlap and name checks in the browser;
   * the action checks again). When editing, without the sprint itself.
   */
  sprints: readonly ExistingSprint[];
  /** 050 EK 1: the sprint being edited; without it the form creates a new one. */
  sprint?: { id: number; name: string; startsOn: string; endsOn: string };
};

/** "Sprint oluştur" / "Sprint düzenle" (050): name and dates of one sprint inside the program period. */
export function SprintForm({ iteration, sprints, sprint }: SprintFormProps) {
  const router = useRouter();
  const [error, setErrorMessage] = useState<string | null>(null);
  const schema = useMemo(() => sprintFormSchemaFor({ iteration, sprints }), [iteration, sprints]);
  const {
    register,
    handleSubmit,
    setError,
    trigger,
    formState: { errors, isSubmitting, isSubmitSuccessful },
  } = useForm<SprintFormInput, unknown, SprintFormValues>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: {
      iterationId: iteration.id,
      name: sprint?.name ?? "",
      startsOn: sprint?.startsOn ?? "",
      endsOn: sprint?.endsOn ?? "",
    },
  });
  const listHref = sprintListHref(iteration.id);

  async function onSubmit(values: SprintFormValues) {
    setErrorMessage(null);
    try {
      const result = sprint ? await updateSprintAction(sprint.id, values) : await createSprintAction(values);
      if (result.ok) {
        router.push(sprintListHref(result.data.iterationId));
        return;
      }
      let focused = false;
      for (const field of FIELDS) {
        const messages = result.fieldErrors?.[field];
        if (messages && messages.length > 0) {
          setError(field, { type: "server", message: messages.join(" ") }, { shouldFocus: !focused });
          focused = true;
        }
      }
      if (!focused) setErrorMessage(result.message);
    } catch {
      setErrorMessage(SPRINT_MESSAGES.unexpected);
    }
  }

  return (
    <Card className="w-full max-w-3xl">
      <CardHeader>
        <CardTitle as="h1">{sprint ? "Sprint düzenle" : "Sprint oluştur"}</CardTitle>
        <CardDescription>
          {sprint
            ? `${iteration.name} (${formatDayRange(iteration.startsOn, iteration.endsOn)}) içindeki sprintin adını ve tarihlerini değiştirin. Ad değişirse katılımcı grubunun adı da değişir.`
            : `${iteration.name} (${formatDayRange(iteration.startsOn, iteration.endsOn)}) içine yeni sprint ekleyin.`}{" "}
          Tarihler dönemin içinde olmalı ve başka bir sprintle çakışmamalı.
        </CardDescription>
      </CardHeader>
      <form noValidate onSubmit={handleSubmit(onSubmit, () => setErrorMessage(null))}>
        <CardContent className="flex flex-col gap-4">
          <Field id="name" label="Sprint adı" error={errors.name}>
            <Input
              id="name"
              autoComplete="off"
              aria-required="true"
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={errors.name ? "name-error" : undefined}
              {...register("name")}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="startsOn" label="Başlangıç" error={errors.startsOn}>
              <Input
                id="startsOn"
                type="date"
                min={iteration.startsOn}
                max={iteration.endsOn}
                aria-required="true"
                aria-invalid={errors.startsOn ? true : undefined}
                aria-describedby={errors.startsOn ? "startsOn-error" : undefined}
                {...register("startsOn", { onChange: () => void trigger("endsOn") })}
              />
            </Field>
            <Field id="endsOn" label="Bitiş" error={errors.endsOn}>
              <Input
                id="endsOn"
                type="date"
                min={iteration.startsOn}
                max={iteration.endsOn}
                aria-required="true"
                aria-invalid={errors.endsOn ? true : undefined}
                aria-describedby={errors.endsOn ? "endsOn-error" : undefined}
                {...register("endsOn")}
              />
            </Field>
          </div>
        </CardContent>
        <CardFooter className="mt-4 flex flex-col items-start gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" loading={isSubmitting || isSubmitSuccessful} loadingText="Kaydediliyor…">
              Kaydet
            </Button>
            <Link href={listHref} className="text-sm font-medium underline">
              Vazgeç
            </Link>
          </div>
          {error && <StatusMessage variant="error">{error}</StatusMessage>}
        </CardFooter>
      </form>
    </Card>
  );
}

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: FieldError;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {error && (
        <StatusMessage variant="error" id={`${id}-error`}>
          {error.message}
        </StatusMessage>
      )}
    </div>
  );
}
