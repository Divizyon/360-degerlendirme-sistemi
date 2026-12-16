"use client";

// Aktarımın cevapları ve tek tek düzeltme formu (US 2.4.5, T2.4.5-1). Kontrol ve yazma sunucuda
// (correctImportedResponseAction); bu bileşen yalnız seçilen değeri ve gerekçeyi gönderir.
// Düzeltmeden sonra sonuçların güncellenip güncellenmediği gösterilir; güncellenemediyse
// "Sonuçları yeniden hesapla" ile tekrar denenir (T2.4.5-2).
// Görünüm, tasarım kuralları kararlaşana kadar shadcn varsayılanıdır.
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { selectClassName } from "@/features/period/form-styles";
import type { ActionResult } from "@/lib/action-result";

import type { CorrectionOutcome } from "./correct-response";
import type { CorrectableAnswer, CorrectionGroup } from "./load-correction";
import { correctionSchema, type CorrectionInput, MAX_REASON_LENGTH, MAX_TEXT_LENGTH } from "./schemas";
import type { ResultsUpdate } from "./update-results";

type OnCorrect = (input: CorrectionInput) => Promise<ActionResult<CorrectionOutcome>>;
type OnRetry = (input: { responseId: string }) => Promise<ActionResult<ResultsUpdate>>;

/** Düzeltmeden sonra cevabın altında gösterilen not. */
type Notice = { kind: "updated" } | { kind: "failed"; message: string } | null;

function noticeFrom(update: ResultsUpdate): Notice {
  if (update.status === "updated") return { kind: "updated" };
  if (update.status === "failed") return { kind: "failed", message: update.message };
  // Sonuçlar henüz hesaplanmamış: güncellenecek bir şey yok, "Düzeltildi" rozeti yeterli.
  return null;
}

const dateTimeFormat = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Istanbul",
});

export function CorrectionList({
  groups,
  editable,
  onCorrect,
  onRetry,
}: {
  groups: CorrectionGroup[];
  editable: boolean;
  onCorrect: OnCorrect;
  onRetry: OnRetry;
}) {
  if (groups.length === 0) {
    return <p className="text-sm text-muted-foreground">Bu aktarımda düzeltilebilecek cevap yok.</p>;
  }
  return (
    <div className="flex flex-col gap-4">
      {groups.map((group) => (
        <Card key={group.key}>
          <CardHeader>
            <CardTitle as="h2">
              Satır {group.rowNumber} · {group.rateeName}
            </CardTitle>
            <CardDescription>
              {group.raterTypeLabel}
              {/* AC5: kimlik yalnız yetkili program ekibine gelir. */}
              {group.raterName && <> · Değerlendiren: {group.raterName}</>}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col divide-y">
              {group.answers.map((answer) => (
                <AnswerItem
                  key={answer.responseId}
                  answer={answer}
                  editable={editable}
                  onCorrect={onCorrect}
                  onRetry={onRetry}
                />
              ))}
            </ul>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function AnswerItem({
  answer,
  editable,
  onCorrect,
  onRetry,
}: {
  answer: CorrectableAnswer;
  editable: boolean;
  onCorrect: OnCorrect;
  onRetry: OnRetry;
}) {
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  return (
    <li className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-sm font-medium">
            {answer.questionPosition}. {answer.questionBody}
          </p>
          <p className="text-sm break-words text-muted-foreground">{answer.displayValue ?? "Cevap yok"}</p>
          {answer.lastCorrectedAt && (
            <Badge variant="info" className="w-fit">
              Düzeltildi · {dateTimeFormat.format(new Date(answer.lastCorrectedAt))}
            </Badge>
          )}
        </div>
        {editable && !open && (
          <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
            Düzelt
          </Button>
        )}
      </div>
      {editable && open && (
        <CorrectionForm
          answer={answer}
          onCorrect={onCorrect}
          onClose={() => setOpen(false)}
          onSaved={(outcome) => setNotice(noticeFrom(outcome.results))}
        />
      )}
      {notice && <ResultsNotice notice={notice} responseId={answer.responseId} onRetry={onRetry} onChange={setNotice} />}
    </li>
  );
}

function ResultsNotice({
  notice,
  responseId,
  onRetry,
  onChange,
}: {
  notice: NonNullable<Notice>;
  responseId: string;
  onRetry: OnRetry;
  onChange: (notice: Notice) => void;
}) {
  const [isPending, startTransition] = useTransition();

  if (notice.kind === "updated") {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Düzeltme kaydedildi; katılımcının sonuçları yeniden hesaplandı.
      </p>
    );
  }

  function retry() {
    startTransition(async () => {
      const result = await onRetry({ responseId });
      onChange(result.ok ? noticeFrom(result.data) : { kind: "failed", message: result.message });
    });
  }

  return (
    <div role="alert" className="flex flex-col gap-2 rounded-lg border border-destructive/40 p-3">
      <p className="text-sm">
        Düzeltme kaydedildi ancak sonuçlar güncellenmedi. <span className="text-destructive">{notice.message}</span>
      </p>
      <Button type="button" variant="outline" size="sm" className="w-fit" disabled={isPending} onClick={retry}>
        {isPending ? "Hesaplanıyor…" : "Sonuçları yeniden hesapla"}
      </Button>
    </div>
  );
}

function CorrectionForm({
  answer,
  onCorrect,
  onClose,
  onSaved,
}: {
  answer: CorrectableAnswer;
  onCorrect: OnCorrect;
  onClose: () => void;
  onSaved: (outcome: CorrectionOutcome) => void;
}) {
  const router = useRouter();
  const formId = useId();
  const [optionId, setOptionId] = useState(answer.optionId ?? "");
  const [optionIds, setOptionIds] = useState(answer.optionIds);
  const [text, setText] = useState(answer.text ?? "");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input: CorrectionInput = {
      responseId: answer.responseId,
      // Açık uçlu soruda seçenek, diğerlerinde metin değişmez (yalnız cevap değeri, AC7).
      optionId: answer.kind === "option" ? optionId || null : answer.optionId,
      ...(answer.kind === "options" ? { optionIds } : {}),
      text: answer.kind === "text" ? text : answer.text,
      reason,
    };
    // Aynı şema sunucuda da çalışır; burada yalnız hızlı geri bildirim için.
    const parsed = correctionSchema.safeParse(input);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? null);
      return;
    }
    startTransition(async () => {
      const result = await onCorrect(input);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setError(null);
      onSaved(result.data);
      onClose();
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3 rounded-lg border p-3">
      {answer.kind === "options" && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">Yeni cevap (birden çok seçilebilir)</legend>
          {answer.options.map((option) => (
            <div key={option.id} className="flex items-center gap-2">
              <input
                id={`${formId}-option-${option.id}`}
                type="checkbox"
                className="size-5 shrink-0 accent-[var(--bg-inverse)]"
                checked={optionIds.includes(option.id)}
                onChange={(event) =>
                  setOptionIds((current) =>
                    event.target.checked ? [...current, option.id] : current.filter((id) => id !== option.id),
                  )
                }
              />
              <label htmlFor={`${formId}-option-${option.id}`} className="flex min-h-11 flex-1 items-center">
                {option.label}
              </label>
            </div>
          ))}
        </fieldset>
      )}
      {answer.kind === "option" && (
        <Field>
          <FieldLabel htmlFor={`${formId}-option`}>Yeni cevap</FieldLabel>
          <select
            id={`${formId}-option`}
            value={optionId}
            onChange={(event) => setOptionId(event.target.value)}
            className={selectClassName}
          >
            <option value="">Cevap yok</option>
            {answer.options.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </Field>
      )}
      {answer.kind === "text" && (
        <Field>
          <FieldLabel htmlFor={`${formId}-text`}>Yeni cevap</FieldLabel>
          <Textarea
            id={`${formId}-text`}
            value={text}
            maxLength={MAX_TEXT_LENGTH}
            onChange={(event) => setText(event.target.value)}
          />
        </Field>
      )}
      <Field>
        <FieldLabel htmlFor={`${formId}-reason`}>Düzeltme gerekçesi (zorunlu)</FieldLabel>
        <Textarea
          id={`${formId}-reason`}
          value={reason}
          maxLength={MAX_REASON_LENGTH}
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${formId}-error` : undefined}
          onChange={(event) => setReason(event.target.value)}
        />
      </Field>
      {error && <FieldError id={`${formId}-error`}>{error}</FieldError>}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={isPending}>
          {isPending ? "Kaydediliyor…" : "Düzeltmeyi kaydet"}
        </Button>
        <Button type="button" variant="ghost" size="sm" disabled={isPending} onClick={onClose}>
          Vazgeç
        </Button>
      </div>
    </form>
  );
}
