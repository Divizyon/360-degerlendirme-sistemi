"use client";

// Tek bir dönem satırının program düzeyi seviye seçimi (US 5.1.1, CU-z8r3feb5ym).
// React Hook Form 7 + ortak Zod şeması (saveProgramLevelSchema) kullanır.
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { selectClassName } from "@/features/period/form-styles";
import type { ActionResult } from "@/lib/action-result";
import { cn } from "@/lib/utils";

import type { ProgramLevelPeriodRow } from "./load-program-levels";
import { PROGRAM_LEVEL_MESSAGES } from "./rules";
import { type SaveProgramLevelInput, saveProgramLevelSchema } from "./schemas";

type Feedback = { type: "success" | "error"; message: string };

type ProgramLevelRowFormProps = {
  row: ProgramLevelPeriodRow;
  onSave: (input: unknown) => Promise<ActionResult<{ periodId: string; levelId: string }>>;
  onDelete: (input: unknown) => Promise<ActionResult<{ periodId: string }>>;
};

export function ProgramLevelRowForm({ row, onSave, onDelete }: ProgramLevelRowFormProps) {
  const [savedLevelId, setSavedLevelId] = useState<string | null>(row.selectedLevelId);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<SaveProgramLevelInput>({
    resolver: zodResolver(saveProgramLevelSchema),
    mode: "onSubmit",
    defaultValues: {
      periodId: row.periodId,
      levelId: row.selectedLevelId ?? "",
    },
  });

  const savedLabel = savedLevelId
    ? (row.levels.find((level) => level.id === savedLevelId)?.label ?? row.selectedLevelLabel)
    : null;

  if (row.locked) {
    return (
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium">{savedLabel ?? "Seçilmedi"}</p>
        <p className="text-xs text-[var(--text-secondary)]">{PROGRAM_LEVEL_MESSAGES.publishedLocked}</p>
      </div>
    );
  }

  if (row.levels.length === 0) {
    return (
      <div className="flex flex-col gap-1.5">
        <select
          disabled
          aria-label={`${row.sprintName} – ${row.teamName} program seviyesi`}
          className={selectClassName}
          defaultValue=""
        >
          <option value="">Seçilmedi</option>
        </select>
        <p className="text-xs text-[var(--text-secondary)]">{PROGRAM_LEVEL_MESSAGES.noLevelsDefined}</p>
      </div>
    );
  }

  const busy = isSubmitting || isDeleting;
  const selectId = `program-level-${row.periodId}`;

  async function onSubmit(values: SaveProgramLevelInput) {
    setFeedback(null);
    try {
      const result = await onSave(values);
      if (!result.ok) {
        setFeedback({ type: "error", message: result.message });
        return;
      }

      setSavedLevelId(result.data.levelId);
      reset({ periodId: row.periodId, levelId: result.data.levelId });
      setFeedback({ type: "success", message: "Program seviyesi kaydedildi." });
    } catch {
      setFeedback({ type: "error", message: PROGRAM_LEVEL_MESSAGES.saveFailed });
    }
  }

  async function handleDelete() {
    if (!savedLevelId || busy) return;
    setFeedback(null);
    setIsDeleting(true);
    try {
      const result = await onDelete({ periodId: row.periodId });
      if (!result.ok) {
        setFeedback({ type: "error", message: result.message });
        return;
      }

      setSavedLevelId(null);
      reset({ periodId: row.periodId, levelId: "" });
      setFeedback({ type: "success", message: "Program seviyesi kaldırıldı." });
    } catch {
      setFeedback({ type: "error", message: PROGRAM_LEVEL_MESSAGES.deleteFailed });
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <select
          id={selectId}
          disabled={busy}
          aria-label={`${row.sprintName} – ${row.teamName} program seviyesi`}
          aria-invalid={errors.levelId ? true : undefined}
          aria-describedby={errors.levelId ? `${selectId}-error` : undefined}
          className={cn(selectClassName, "w-52")}
          {...register("levelId", {
            onChange: () => setFeedback((current) => (current?.type === "success" ? null : current)),
          })}
        >
          <option value="">Seçilmedi</option>
          {row.levels.map((level) => (
            <option key={level.id} value={level.id}>
              {level.rank}. {level.label}
            </option>
          ))}
        </select>

        <Button type="submit" size="sm" disabled={busy}>
          {isSubmitting ? "Kaydediliyor…" : "Kaydet"}
        </Button>

        {savedLevelId !== null && (
          <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={handleDelete}>
            {isDeleting ? "Kaldırılıyor…" : "Kaldır"}
          </Button>
        )}
      </div>

      {errors.levelId?.message && <FieldError id={`${selectId}-error`}>{errors.levelId.message}</FieldError>}

      {feedback && (
        <p
          role={feedback.type === "error" ? "alert" : "status"}
          className={
            feedback.type === "error"
              ? "text-xs text-[var(--status-error-fg)]"
              : "text-xs text-[var(--status-success-fg)]"
          }
        >
          {feedback.message}
        </p>
      )}
    </form>
  );
}
