"use client";

import { Plus, X } from "lucide-react";
import type { UseFormRegisterReturn } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";

import { CANNOT_EVALUATE_LABEL } from "./schemas";

type OptionFieldsProps = {
  /** Prefix for element ids, unique on the page. */
  idPrefix: string;
  fieldIds: string[];
  register: (index: number) => UseFormRegisterReturn;
  optionError: (index: number) => string | undefined;
  listError?: string;
  onAdd: () => void;
  onRemove: (index: number) => void;
};

/**
 * Answer options of a multiple choice question (AC4). Used by the new
 * question form and by the options editor of a saved question.
 * "Değerlendiremiyorum" is shown as a fixed row: the system adds it (AC3).
 */
export function OptionFields({
  idPrefix,
  fieldIds,
  register,
  optionError,
  listError,
  onAdd,
  onRemove,
}: OptionFieldsProps) {
  const listErrorId = `${idPrefix}-options-error`;

  return (
    <fieldset className="flex flex-col gap-2" aria-describedby={listError ? listErrorId : undefined}>
      <legend className="mb-1.5 text-sm font-medium">Cevap seçenekleri</legend>

      {fieldIds.map((fieldId, index) => {
        const id = `${idPrefix}-option-${index}`;
        const error = optionError(index);
        return (
          <div key={fieldId} className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <label htmlFor={id} className="sr-only">
                {index + 1}. seçenek
              </label>
              <Input
                id={id}
                placeholder={`${index + 1}. seçenek`}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${id}-error` : undefined}
                {...register(index)}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`${index + 1}. seçeneği kaldır`}
                onClick={() => onRemove(index)}
              >
                <X />
              </Button>
            </div>
            {error && (
              <StatusMessage variant="error" id={`${id}-error`}>
                {error}
              </StatusMessage>
            )}
          </div>
        );
      })}

      <div className="flex items-center gap-2 rounded-lg border border-dashed px-2.5 py-1.5 text-sm text-muted-foreground">
        {CANNOT_EVALUATE_LABEL}
        <span className="text-xs">(sistem ekler)</span>
      </div>

      <div>
        <Button type="button" variant="outline" size="sm" onClick={onAdd}>
          <Plus />
          Seçenek ekle
        </Button>
      </div>

      {listError && (
        <StatusMessage variant="error" id={listErrorId}>
          {listError}
        </StatusMessage>
      )}
    </fieldset>
  );
}
