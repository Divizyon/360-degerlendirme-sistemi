"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status-message";
import { selectClassName } from "@/features/period/form-styles";

import { saveRouteAction } from "./actions";
import { ROUTE_PROBLEM_MESSAGES, ROUTING_MESSAGES } from "./messages";
import type { RouteTargetChoice } from "./route-targets";
import { DEFAULT_ORDER_VALUE, END_FORM_VALUE, toRouteValue } from "./schemas";

export type RouteOption = { id: string; label: string; nextQuestionId: string | null; endsForm: boolean };

type RouteEditorProps = {
  periodId: string;
  questionId: string;
  options: RouteOption[];
  /** Questions this question may route to (AC2), in order. */
  targets: RouteTargetChoice[];
  /** Option id → why its saved rule is no longer valid (AC5). */
  invalidOptions: ReadonlyMap<string, keyof typeof ROUTE_PROBLEM_MESSAGES>;
};

/** Picks the next question for each option of a multiple choice question (AC1). */
export function RouteEditor({ periodId, questionId, options, targets, invalidOptions }: RouteEditorProps) {
  const [open, setOpen] = useState(false);
  const panelId = `routes-${questionId}`;

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="self-start"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? "Yönlendirmeleri gizle" : "Yönlendirmeleri düzenle"}
      </Button>

      {open && (
        <fieldset id={panelId} className="flex flex-col gap-3 rounded-lg border p-3">
          <legend className="px-1 text-sm font-medium">Cevaba göre sonraki soru</legend>
          {options.map((option) => (
            <OptionRoute
              key={option.id}
              periodId={periodId}
              questionId={questionId}
              option={option}
              targets={targets}
              problem={invalidOptions.get(option.id)}
            />
          ))}
          <p className="text-xs text-muted-foreground">
            Kural seçilmeyen cevaplarda form varsayılan sırayla devam eder. &quot;Formu bitir&quot; seçilen
            cevaptan sonra başka soru gösterilmez. &quot;Değerlendiremiyorum&quot; her zaman varsayılan sırayla
            devam eder.
          </p>
        </fieldset>
      )}
    </>
  );
}

type OptionRouteProps = {
  periodId: string;
  questionId: string;
  option: RouteOption;
  targets: RouteTargetChoice[];
  problem: keyof typeof ROUTE_PROBLEM_MESSAGES | undefined;
};

function OptionRoute({ periodId, questionId, option, targets, problem }: OptionRouteProps) {
  const [value, setValue] = useState(toRouteValue(option));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const selectId = `route-${option.id}`;
  const errorId = `${selectId}-error`;

  // A saved rule that is no longer a valid choice stays visible so it can be
  // fixed or removed (AC5).
  const savedIsTarget =
    option.nextQuestionId === null || targets.some((target) => target.id === option.nextQuestionId);
  const shownError = message ?? (problem ? ROUTE_PROBLEM_MESSAGES[problem] : null);

  async function onChange(next: string) {
    const previous = value;
    setValue(next);
    setMessage(null);
    setSaving(true);
    try {
      // The server checks the same rules again (AC2).
      const result = await saveRouteAction(periodId, questionId, option.id, { targetQuestionId: next });
      if (!result.ok) {
        setValue(previous);
        setMessage(result.fieldErrors?.targetQuestionId?.join(" ") ?? result.message);
      }
    } catch {
      setValue(previous);
      setMessage(ROUTING_MESSAGES.saveFailed);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={selectId} className="text-sm">
        {option.label}
      </label>
      <select
        id={selectId}
        className={selectClassName}
        value={value}
        disabled={saving}
        aria-invalid={shownError ? true : undefined}
        aria-describedby={shownError ? errorId : undefined}
        onChange={(event) => void onChange(event.target.value)}
      >
        <option value={DEFAULT_ORDER_VALUE}>Varsayılan sıra</option>
        {option.nextQuestionId !== null && !savedIsTarget && (
          <option value={option.nextQuestionId} disabled>
            Geçersiz hedef
          </option>
        )}
        {targets.map((target) => (
          <option key={target.id} value={target.id}>
            {target.label}
          </option>
        ))}
        <option value={END_FORM_VALUE}>Formu bitir</option>
      </select>
      {shownError && (
        <StatusMessage variant="error" id={errorId}>
          {shownError}
        </StatusMessage>
      )}
    </div>
  );
}
