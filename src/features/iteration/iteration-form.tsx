"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, type FieldError } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";

import { createIterationAction } from "./actions";
import { ITERATION_LIST_PATH, iterationListHref } from "./paths";
import {
  ITERATION_MESSAGES,
  iterationFormSchema,
  type IterationFormInput,
  type IterationFormValues,
} from "./schemas";

const EMPTY_VALUES: IterationFormInput = { name: "", startsOn: "", endsOn: "", sprints: [] };
const TOP_FIELDS = ["name", "startsOn", "endsOn"] as const;

/** "Yeni dönem" form: semester name and dates. User (20 Ara): the sprint rows were removed. */
export function IterationForm() {
  const router = useRouter();
  const [error, setErrorMessage] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    trigger,
    formState: { errors, isSubmitting, isSubmitSuccessful },
  } = useForm<IterationFormInput, unknown, IterationFormValues>({
    resolver: zodResolver(iterationFormSchema),
    mode: "onTouched",
    defaultValues: EMPTY_VALUES,
  });

  async function onSubmit(values: IterationFormValues) {
    setErrorMessage(null);
    try {
      const result = await createIterationAction(values);
      if (result.ok) {
        router.push(iterationListHref(result.data.id));
        return;
      }
      let focused = false;
      for (const field of TOP_FIELDS) {
        const messages = result.fieldErrors?.[field];
        if (messages && messages.length > 0) {
          setError(field, { type: "server", message: messages.join(" ") }, { shouldFocus: !focused });
          focused = true;
        }
      }
      if (!focused) setErrorMessage(result.message);
    } catch {
      setErrorMessage(ITERATION_MESSAGES.unexpected);
    }
  }

  return (
    <Card className="mx-auto w-full max-w-3xl">
      <CardHeader>
        <CardTitle as="h1">Yeni dönem</CardTitle>
        <CardDescription>
          Yarıyıl dönemini (ör. &quot;Güz 2026 Dönemi&quot;) ve isterseniz sprintlerini oluşturun.
        </CardDescription>
      </CardHeader>
      <form noValidate onSubmit={handleSubmit(onSubmit, () => setErrorMessage(null))}>
        <CardContent className="flex flex-col gap-4">
          <Field id="name" label="Dönem adı" error={errors.name}>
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
              Oluştur
            </Button>
            <Link href={ITERATION_LIST_PATH} className="text-sm font-medium underline">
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
