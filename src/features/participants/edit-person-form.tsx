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
import { selectClassName } from "@/features/period/form-styles";

import { updatePersonAction } from "./actions";
import { personHref, SAVED_PARAM } from "./paths";
import { SQUAD_ROLE_LABELS, SQUAD_ROLES, type Squad } from "./roster";
import {
  PERSON_EDIT_MESSAGES,
  personEditSchema,
  type PersonEditInput,
  type PersonEditValues,
} from "./schemas";

const FIELDS = ["name", "surname", "email", "squadId", "squadRole"] as const;
type FieldName = (typeof FIELDS)[number];

/** "Düzenle": name, surname, email; squad and role only for participants. */
export function EditPersonForm({
  userId,
  initial,
  isParticipant,
  squads,
}: {
  userId: string;
  initial: PersonEditInput;
  isParticipant: boolean;
  /** Main squads to choose from (participants only). */
  squads: Squad[];
}) {
  const router = useRouter();
  const [error, setErrorMessage] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting, isSubmitSuccessful },
  } = useForm<PersonEditInput, unknown, PersonEditValues>({
    resolver: zodResolver(personEditSchema),
    mode: "onTouched",
    defaultValues: initial,
  });

  async function onSubmit(values: PersonEditValues) {
    setErrorMessage(null);
    try {
      const result = await updatePersonAction(userId, values);
      if (result.ok) {
        router.push(`${personHref(userId)}?${SAVED_PARAM}=1`);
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
      setErrorMessage(PERSON_EDIT_MESSAGES.unexpected);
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
        <CardTitle as="h1">Kişiyi düzenle</CardTitle>
        <CardDescription>Değişiklikler veritabanına kaydedilir.</CardDescription>
      </CardHeader>
      <form noValidate onSubmit={handleSubmit(onSubmit, () => setErrorMessage(null))}>
        <CardContent className="flex flex-col gap-4">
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
          {isParticipant ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="squadId" label="Squad" error={errors.squadId}>
                <select className={selectClassName} {...fieldProps("squadId", false)} {...register("squadId")}>
                  <option value="">Değiştirme</option>
                  {squads.map((squad) => (
                    <option key={squad.id} value={String(squad.id)}>
                      {squad.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field id="squadRole" label="Rol" error={errors.squadRole}>
                <select className={selectClassName} {...fieldProps("squadRole", false)} {...register("squadRole")}>
                  <option value="">Değiştirme</option>
                  {SQUAD_ROLES.map((role) => (
                    <option key={role} value={role}>
                      {SQUAD_ROLE_LABELS[role]}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          ) : null}
          {isParticipant ? (
            <p className="text-sm text-[var(--text-secondary)]">
              Squad değişince eski üyelik bugün biter, yeni squad&apos;a bugünden katılır.
            </p>
          ) : null}
        </CardContent>
        <CardFooter className="mt-4 flex flex-col items-start gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" loading={isSubmitting || isSubmitSuccessful} loadingText="Kaydediliyor…">
              Kaydet
            </Button>
            <Link href={personHref(userId)} className="text-sm font-medium underline">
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
