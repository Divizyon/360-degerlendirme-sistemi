"use client";

// Program (iterasyon) seviye tanımları düzenleyicisi (Efe, 21 Aralık 2026). /program-seviyesi sayfasının içeriği.
// Program ekibi seviye adı, alt/üst sınır (2 ondalık, iki uç dahil; sabit 1–5 aralığı yok) ve sırayı elle girer;
// ekler, siler, kaydeder. Sınır alanlarında sayı gibi görünen placeholder yoktur (Efe, 22 Ara): boş alan dolu
// sanılmasın; boş sınırı olan satır kendi uyarısını alır ve boşluk hesabına girmez.
// React Hook Form 7 + ortak Zod şeması (ADR-0007); kayıt Server Action'a gider ve orada rol ile şema yeniden
// denetlenir, çakışmayı veritabanı da reddeder. Boşluk kaydı engellemez, uyarılır.
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { SectionCard } from "@/components/ui-kit/section-card";
import type { ActionResult } from "@/lib/action-result";

import { formatBound } from "./iteration-level-card";
import type { SaveIterationLevelsResult, StoredIterationLevel } from "./iteration-levels-load";
import { findGaps, type IterationLevel, ITERATION_LEVEL_MESSAGES, iterationLevelsSchema } from "./iteration-levels-rules";

type Row = { label: string; min: string; max: string };
type FormValues = { levels: Row[] };
type RowErrors = Partial<Record<"label" | "min" | "max", string>>;

/** "3,99" ya da "3.99" → 3.99; boş ya da sayı değilse NaN (şema hatası verir). */
export function parseScoreInput(value: string): number {
  const trimmed = value.trim().replace(",", ".");
  return trimmed === "" ? Number.NaN : Number(trimmed);
}

export function toLevels(rows: readonly Row[]): IterationLevel[] {
  return rows.map((row) => ({ label: row.label, minScore: parseScoreInput(row.min), maxScore: parseScoreInput(row.max) }));
}

/** Şemayı çalıştırır; satır bazında ilk hata mesajlarını ve genel mesajı döndürür. */
export function validateRows(rows: readonly Row[]): { ok: true; levels: IterationLevel[] } | { ok: false; rowErrors: RowErrors[]; message: string } {
  const parsed = iterationLevelsSchema.safeParse(toLevels(rows));
  if (parsed.success) return { ok: true, levels: parsed.data };
  const rowErrors: RowErrors[] = rows.map(() => ({}));
  let message: string = ITERATION_LEVEL_MESSAGES.invalidForm;
  for (const issue of parsed.error.issues) {
    const [index, field] = issue.path;
    if (typeof index !== "number") {
      message = issue.message;
      continue;
    }
    const key = field === "label" ? "label" : field === "maxScore" ? "max" : "min";
    rowErrors[index] ??= {};
    rowErrors[index][key] ??= issue.message;
  }
  return { ok: false, rowErrors, message };
}

const toRow = (level: IterationLevel): Row => ({
  label: level.label,
  min: formatBound(level.minScore),
  max: formatBound(level.maxScore),
});

export function IterationLevelsEditor({
  iterationId,
  levels,
  updatedAt,
  canEdit,
  onSave,
}: {
  iterationId: number;
  levels: readonly StoredIterationLevel[];
  updatedAt: string | null;
  canEdit: boolean;
  onSave: (input: unknown) => Promise<ActionResult<SaveIterationLevelsResult>>;
}) {
  const { control, register, handleSubmit } = useForm<FormValues>({ defaultValues: { levels: levels.map(toRow) } });
  const { fields, append, remove, move } = useFieldArray({ control, name: "levels" });
  const watched = useWatch({ control, name: "levels" }) ?? [];
  const [expectedUpdatedAt, setExpectedUpdatedAt] = useState(updatedAt);
  const [rowErrors, setRowErrors] = useState<RowErrors[]>([]);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [isPending, startTransition] = useTransition();
  // Satır kimliği (field.id) rastgele üretilir; sunucu ve tarayıcı aynı id'yi versin diye useId + sıra.
  const formId = useId();

  const gaps = findGaps(toLevels(watched));
  const incompleteRows = watched.flatMap((row, index) =>
    row && (row.min.trim() === "" || row.max.trim() === "") ? [row.label.trim() || `${index + 1}. seviye`] : [],
  );

  const submit = handleSubmit((values) => {
    setFeedback(null);
    const checked = validateRows(values.levels);
    if (!checked.ok) {
      setRowErrors(checked.rowErrors);
      setFeedback({ type: "error", message: checked.message });
      return;
    }
    setRowErrors([]);
    startTransition(async () => {
      const result = await onSave({ iterationId, levels: checked.levels, expectedUpdatedAt });
      if (!result.ok) {
        setFeedback({ type: "error", message: result.message });
        return;
      }
      setExpectedUpdatedAt(result.data.updatedAt);
      setFeedback({ type: "success", message: ITERATION_LEVEL_MESSAGES.saved });
    });
  });

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <SectionCard
        title="Seviyeler"
        description="Sınırlar herhangi bir sayı olabilir (en fazla 2 ondalık). Puan 2 ondalığa yuvarlanır; alt ≤ puan ≤ üst olan seviye seçilir. Aralıklar çakışamaz."
        action={
          canEdit ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={fields.length >= 20}
              onClick={() => append({ label: "", min: "", max: "" })}
            >
              <Plus aria-hidden="true" className="size-4" /> Seviye ekle
            </Button>
          ) : undefined
        }
      >
        {fields.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">{ITERATION_LEVEL_MESSAGES.noLevels}</p>
        ) : (
          <ol className="flex flex-col gap-3">
            {fields.map((field, index) => {
              const errors = rowErrors[index] ?? {};
              const base = `${formId}-level-${index}`;
              const name = watched[index]?.label?.trim() || `${index + 1}. seviye`;
              return (
                <li key={field.id} className="flex flex-col gap-1.5 border-b border-[var(--border-default)] pb-3 last:border-b-0 last:pb-0">
                  <div className="grid grid-cols-[2rem_1fr] items-end gap-3 sm:grid-cols-[2rem_1fr_7rem_7rem_auto]">
                    <span className="pb-2 text-sm font-semibold tabular-nums text-[var(--text-secondary)]">{index + 1}.</span>
                    <div className="flex flex-col gap-1">
                      <label htmlFor={`${base}-label`} className="text-xs font-medium text-[var(--text-secondary)]">
                        Seviye adı
                      </label>
                      <Input
                        id={`${base}-label`}
                        disabled={!canEdit}
                        placeholder="Örn. Yetkin"
                        aria-invalid={errors.label ? true : undefined}
                        defaultValue={field.label}
                        {...register(`levels.${index}.label`)}
                      />
                    </div>
                    <div className="col-start-2 flex flex-col gap-1 sm:col-start-auto">
                      <label htmlFor={`${base}-min`} className="text-xs font-medium text-[var(--text-secondary)]">
                        Alt sınır
                      </label>
                      <Input
                        id={`${base}-min`}
                        inputMode="decimal"
                        disabled={!canEdit}
                        className="text-right tabular-nums"
                        aria-invalid={errors.min ? true : undefined}
                        defaultValue={field.min}
                        {...register(`levels.${index}.min`)}
                      />
                    </div>
                    <div className="col-start-2 flex flex-col gap-1 sm:col-start-auto">
                      <label htmlFor={`${base}-max`} className="text-xs font-medium text-[var(--text-secondary)]">
                        Üst sınır
                      </label>
                      <Input
                        id={`${base}-max`}
                        inputMode="decimal"
                        disabled={!canEdit}
                        className="text-right tabular-nums"
                        aria-invalid={errors.max ? true : undefined}
                        defaultValue={field.max}
                        {...register(`levels.${index}.max`)}
                      />
                    </div>
                    {canEdit && (
                      <div className="col-start-2 flex gap-1 sm:col-start-auto">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`${name} yukarı taşı`}
                          disabled={index === 0}
                          onClick={() => move(index, index - 1)}
                        >
                          <ArrowUp aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`${name} aşağı taşı`}
                          disabled={index === fields.length - 1}
                          onClick={() => move(index, index + 1)}
                        >
                          <ArrowDown aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`${name} sil`}
                          onClick={() => (remove(index), setRowErrors([]))}
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </div>
                    )}
                  </div>
                  {errors.label && <FieldError>{errors.label}</FieldError>}
                  {errors.min && <FieldError>{errors.min}</FieldError>}
                  {errors.max && <FieldError>{errors.max}</FieldError>}
                </li>
              );
            })}
          </ol>
        )}
      </SectionCard>

      {incompleteRows.length > 0 && (
        <StatusMessage variant="warning">Alt ya da üst sınırı boş seviye var: {incompleteRows.join(", ")}.</StatusMessage>
      )}

      {gaps.length > 0 && fields.length > 0 && (
        <StatusMessage variant="warning">
          Hiçbir seviyenin kapsamadığı puanlar var:{" "}
          {gaps.map((gap) => `${formatBound(gap.from)} – ${formatBound(gap.to)}`).join(", ")}. Bu aralığa düşen sprint
          puanında kartta &quot;{ITERATION_LEVEL_MESSAGES.outOfRange}&quot; yazar.
        </StatusMessage>
      )}

      {canEdit ? (
        <div className="flex flex-col items-start gap-3">
          <Button type="submit" disabled={isPending || fields.length === 0}>
            {isPending ? "Kaydediliyor…" : "Kaydet"}
          </Button>
          {feedback && (
            <StatusMessage variant={feedback.type === "error" ? "error" : "success"}>{feedback.message}</StatusMessage>
          )}
        </div>
      ) : (
        <StatusMessage variant="info">Seviyeleri program ekibi düzenler.</StatusMessage>
      )}
    </form>
  );
}
