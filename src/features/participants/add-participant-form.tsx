"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch, type FieldError } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { selectClassName } from "@/features/period/form-styles";
import { SEGMENTED_RAIL_CLASS, segmentedButtonClass } from "@/lib/ui-kit/segmented";

import { addParticipantAction } from "./actions";
import { participantsKindHref, PARTICIPANTS_PATH } from "./paths";
import {
  isPersonKind,
  PERSON_KIND_LABELS,
  PERSON_KINDS,
  SQUAD_ROLE_LABELS,
  SQUAD_ROLES,
  type PersonKind,
  type Squad,
} from "./roster";
import {
  addButtonLabel,
  fieldsForKind,
  PARTICIPANT_MESSAGES,
  participantFormSchema,
  type ParticipantFormInput,
  type ParticipantFormValues,
} from "./schemas";

const FIELDS = ["kind", "name", "surname", "email", "squadId", "squadRole", "joinedOn"] as const;
type FieldName = (typeof FIELDS)[number];

/** "Kişi ekle": kind first, then the fields that kind uses. */
export function AddParticipantForm({
  squads,
  today,
  initialKind = "katilimci",
}: {
  squads: Squad[];
  today: string;
  initialKind?: PersonKind;
}) {
  const router = useRouter();
  const [error, setErrorMessage] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors, isSubmitting, isSubmitSuccessful },
  } = useForm<ParticipantFormInput, unknown, ParticipantFormValues>({
    resolver: zodResolver(participantFormSchema),
    mode: "onTouched",
    defaultValues: {
      kind: initialKind,
      name: "",
      surname: "",
      email: "",
      squadId: "",
      squadRole: "",
      joinedOn: today,
    },
  });
  const watchedKind = useWatch({ control, name: "kind" });
  const kind: PersonKind = isPersonKind(watchedKind) ? watchedKind : "katilimci";
  const fields = fieldsForKind(kind);

  async function onSubmit(values: ParticipantFormValues) {
    setErrorMessage(null);
    try {
      const result = await addParticipantAction(values);
      if (result.ok) {
        // Back to the list, on the new person's kind tab.
        router.push(participantsKindHref(result.data.kind));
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
      setErrorMessage(PARTICIPANT_MESSAGES.unexpected);
    }
  }

  function fieldProps(id: FieldName, required = true) {
    return {
      id,
      "aria-required": required ? (true as const) : undefined,
      "aria-invalid": errors[id] ? (true as const) : undefined,
      "aria-describedby": errors[id] ? `${id}-error` : undefined,
    };
  }

  return (
    <Card className="w-full max-w-3xl">
      <CardHeader>
        <CardTitle as="h1">Kişi ekle</CardTitle>
        <CardDescription>
          Katılımcı, program ekibi, direktör ya da mentor ekleyin. Kayıt veritabanına yazılır.
        </CardDescription>
      </CardHeader>
      <form noValidate onSubmit={handleSubmit(onSubmit, () => setErrorMessage(null))}>
        <CardContent className="flex flex-col gap-4">
          <fieldset className="flex flex-col gap-1.5" aria-describedby={errors.kind ? "kind-error" : undefined}>
            <legend className="mb-1.5 text-sm font-semibold">Tür</legend>
            <div className={`${SEGMENTED_RAIL_CLASS} flex-wrap`}>
              {PERSON_KINDS.map((option) => (
                <label
                  key={option}
                  className={segmentedButtonClass(
                    option === kind,
                    "relative min-h-11 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--accent-default)]",
                  )}
                >
                  <input type="radio" value={option} className="sr-only" {...register("kind")} />
                  {PERSON_KIND_LABELS[option]}
                </label>
              ))}
            </div>
            {errors.kind && (
              <StatusMessage variant="error" id="kind-error">
                {errors.kind.message}
              </StatusMessage>
            )}
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="name" label="Ad" error={errors.name}>
              <Input autoComplete="off" {...fieldProps("name")} {...register("name")} />
            </Field>
            <Field id="surname" label="Soyad" error={errors.surname}>
              <Input autoComplete="off" {...fieldProps("surname")} {...register("surname")} />
            </Field>
          </div>
          <Field id="email" label="E-posta" error={errors.email}>
            <Input type="email" autoComplete="off" {...fieldProps("email")} {...register("email")} />
          </Field>

          {fields.squad !== null && (
            <Field
              id="squadId"
              label={fields.squad === "optional" ? "Squad (isteğe bağlı, squad mentoru)" : "Squad"}
              error={errors.squadId}
            >
              <select
                className={selectClassName}
                {...fieldProps("squadId", fields.squad === "required")}
                {...register("squadId")}
              >
                <option value="">{fields.squad === "optional" ? "Squad yok" : "Squad seçin"}</option>
                {squads.map((squad) => (
                  <option key={squad.id} value={String(squad.id)}>
                    {squad.name}
                  </option>
                ))}
              </select>
            </Field>
          )}

          {fields.roleAndDate && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="squadRole" label="Rol" error={errors.squadRole}>
                <select className={selectClassName} {...fieldProps("squadRole")} {...register("squadRole")}>
                  <option value="">Rol seçin</option>
                  {SQUAD_ROLES.map((role) => (
                    <option key={role} value={role}>
                      {SQUAD_ROLE_LABELS[role]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field id="joinedOn" label="Katılım tarihi" error={errors.joinedOn}>
                <Input type="date" {...fieldProps("joinedOn")} {...register("joinedOn")} />
              </Field>
            </div>
          )}
        </CardContent>
        <CardFooter className="mt-4 flex flex-col items-start gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" loading={isSubmitting || isSubmitSuccessful} loadingText="Kaydediliyor…">
              {addButtonLabel(kind)}
            </Button>
            <Link href={PARTICIPANTS_PATH} className="text-sm font-medium underline">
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
      <label htmlFor={id} className="text-sm font-semibold">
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
