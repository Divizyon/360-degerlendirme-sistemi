"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { Textarea } from "@/components/ui/textarea";
import { selectClassName } from "@/features/period/form-styles";

import { createCompetencyAction, updateCompetencyAction } from "./actions";
import {
  COMPETENCY_DESCRIPTION_MAX_LENGTH,
  COMPETENCY_NAME_MAX_LENGTH,
  COMPETENCY_TYPE_LABELS,
  COMPETENCY_TYPES,
  competencyFormSchema,
  type CompetencyFormInput,
  type CompetencyFormOutput,
  type CompetencyItem,
} from "./schemas";

const FORM_FIELDS = ["name", "type", "description"] as const;

type CompetencyFormProps = {
  competency: CompetencyItem | null;
  onSaved: (item: CompetencyItem) => void;
  onCancel: () => void;
};

export function CompetencyForm({ competency, onSaved, onCancel }: CompetencyFormProps) {
  const isNew = competency === null;
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CompetencyFormInput, unknown, CompetencyFormOutput>({
    resolver: zodResolver(competencyFormSchema),
    mode: "onTouched",
    defaultValues: {
      name: competency?.name ?? "",
      type: competency?.type ?? "common",
      description: competency?.description ?? "",
    },
  });

  async function onSubmit(values: CompetencyFormOutput) {
    setFormError(null);
    try {
      const result = isNew
        ? await createCompetencyAction(values)
        : await updateCompetencyAction({ id: competency.id, ...values });

      if (result.ok) {
        onSaved(result.data);
        return;
      }

      let hasFieldError = false;
      if (result.fieldErrors) {
        for (const field of FORM_FIELDS) {
          const message = result.fieldErrors[field]?.[0];
          if (message) {
            setError(field, { message });
            hasFieldError = true;
          }
        }
      }
      if (!hasFieldError) {
        setFormError(result.message);
      }
    } catch {
      setFormError(
        isNew
          ? "Yetkinlik eklenemedi. Lütfen tekrar deneyin."
          : "Yetkinlik güncellenemedi. Lütfen tekrar deneyin.",
      );
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
      {formError && (
        <StatusMessage variant="error" appearance="box">
          {formError}
        </StatusMessage>
      )}

      <Field>
        <FieldLabel htmlFor="competency-name">Yetkinlik adı</FieldLabel>
        <Input
          id="competency-name"
          maxLength={COMPETENCY_NAME_MAX_LENGTH}
          placeholder="Örn. İletişim"
          aria-invalid={Boolean(errors.name) || undefined}
          {...register("name")}
        />
        <FieldError>{errors.name?.message}</FieldError>
      </Field>

      <Field>
        <FieldLabel htmlFor="competency-type">Tür</FieldLabel>
        <select
          id="competency-type"
          className={selectClassName}
          aria-invalid={Boolean(errors.type) || undefined}
          {...register("type")}
        >
          {COMPETENCY_TYPES.map((type) => (
            <option key={type} value={type}>
              {COMPETENCY_TYPE_LABELS[type]}
            </option>
          ))}
        </select>
        <FieldError>{errors.type?.message}</FieldError>
      </Field>

      <Field>
        <FieldLabel htmlFor="competency-description">Açıklama</FieldLabel>
        <Textarea
          id="competency-description"
          rows={3}
          maxLength={COMPETENCY_DESCRIPTION_MAX_LENGTH}
          placeholder="İsteğe bağlı kısa açıklama"
          aria-invalid={Boolean(errors.description) || undefined}
          {...register("description")}
        />
        <FieldError>{errors.description?.message}</FieldError>
      </Field>

      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="ghost" onClick={onCancel} disabled={isSubmitting}>
          Vazgeç
        </Button>
        <Button type="submit" loading={isSubmitting} loadingText="Kaydediliyor…">
          {isNew ? "Yetkinlik ekle" : "Kaydet"}
        </Button>
      </div>
    </form>
  );
}
