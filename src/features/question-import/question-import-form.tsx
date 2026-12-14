"use client";

// US 1.2.6 – bulk question upload: choose a file, upload it, check the
// preview, save. The file is checked on the server only; the browser just
// sends it to Storage with the one-time address the Server Action gives.
import Link from "next/link";
import { useId, useRef, useState } from "react";

import { ImportIssueList } from "@/components/import-issue-list";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { selectClassName } from "@/features/period/form-styles";

import {
  previewQuestionImportAction,
  saveQuestionImportAction,
  startQuestionUploadAction,
} from "./actions";
import type { PeriodOption } from "./period-option";
import type { QuestionPreviewView } from "./preview-view";
import type { QuestionSaveSummary } from "./save";
import { buildQuestionTemplateCsv, QUESTION_TEMPLATE_FILE_NAME } from "./template";
import { questionUploadSchema } from "./upload";

const UPLOAD_FAILED_MESSAGE = "Dosya yüklenemedi. Bağlantınızı kontrol edip yeniden deneyin.";
const SAVE_FAILED_MESSAGE = "Sorular kaydedilemedi. Bağlantınızı kontrol edip yeniden deneyin.";

/** What the next steps need to know about the uploaded file. */
type UploadedFile = {
  importId: string;
  periodId: string;
  periodLabel: string;
  fileName: string;
  saveToBank: boolean;
};

type Step =
  | { kind: "choose" }
  | { kind: "preview"; file: UploadedFile; view: QuestionPreviewView }
  | { kind: "done"; file: UploadedFile; summary: QuestionSaveSummary };

type QuestionImportFormProps = {
  periods: PeriodOption[];
  exampleCompetency: string | null;
};

export function QuestionImportForm({ periods, exampleCompetency }: QuestionImportFormProps) {
  const [step, setStep] = useState<Step>({ kind: "choose" });
  const restart = () => setStep({ kind: "choose" });

  if (step.kind === "preview") {
    return (
      <PreviewStep
        file={step.file}
        view={step.view}
        onRestart={restart}
        onSaved={(summary) => setStep({ kind: "done", file: step.file, summary })}
      />
    );
  }
  if (step.kind === "done") {
    return <DoneStep file={step.file} summary={step.summary} onRestart={restart} />;
  }
  return (
    <ChooseStep
      periods={periods}
      exampleCompetency={exampleCompetency}
      onPreview={(file, view) => setStep({ kind: "preview", file, view })}
    />
  );
}

// ---- Messages (design rules §6: icon + what happened + what to do) ----

type Tone = "success" | "info" | "warning" | "error";

const TONES: Record<Tone, { icon: string; className: string }> = {
  success: { icon: "✓", className: "text-[var(--status-success-fg)]" },
  info: { icon: "ⓘ", className: "text-[var(--status-info-fg)]" },
  warning: { icon: "!", className: "text-[var(--status-warning-fg)]" },
  error: { icon: "✕", className: "text-[var(--status-error-fg)]" },
};

function Message({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  const { icon, className } = TONES[tone];
  return (
    <p role={tone === "error" ? "alert" : "status"} className={`flex gap-2 text-sm font-medium ${className}`}>
      <span aria-hidden="true">{icon}</span>
      <span>{children}</span>
    </p>
  );
}

// ---- Step 1: choose the period and the file ----

type ChooseStepProps = QuestionImportFormProps & {
  onPreview: (file: UploadedFile, view: QuestionPreviewView) => void;
};

function ChooseStep({ periods, exampleCompetency, onPreview }: ChooseStepProps) {
  const ids = {
    period: useId(),
    periodHint: useId(),
    file: useId(),
    fileHint: useId(),
    fileError: useId(),
    bank: useId(),
  };
  const fileInput = useRef<HTMLInputElement>(null);
  const [periodId, setPeriodId] = useState("");
  const [saveToBank, setSaveToBank] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"uploading" | "checking" | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFileError(null);
    setFormError(null);

    const file = fileInput.current?.files?.[0];
    const request = { periodId, fileName: file?.name ?? "", fileSize: file?.size ?? 0 };

    // Same schema as the server; here it only saves a useless upload.
    const checked = questionUploadSchema.safeParse(request);
    if (!checked.success || !file) {
      const issue = checked.success ? undefined : checked.error.issues[0];
      if (issue?.path[0] === "periodId") setFormError(issue.message);
      else setFileError(issue?.message ?? "Bir dosya seçin.");
      return;
    }

    try {
      setBusy("uploading");
      const ticket = await startQuestionUploadAction(request);
      if (!ticket.ok) {
        setFormError(ticket.message);
        return;
      }

      const upload = await fetch(ticket.data.uploadUrl, {
        method: "PUT",
        headers: { "content-type": ticket.data.contentType, "x-upsert": "false" },
        body: file,
      });
      if (!upload.ok) {
        setFormError(UPLOAD_FAILED_MESSAGE);
        return;
      }

      setBusy("checking");
      const preview = await previewQuestionImportAction({
        importId: ticket.data.importId,
        periodId,
        fileName: file.name,
      });
      if (!preview.ok) {
        setFormError(preview.message);
        return;
      }

      onPreview(
        {
          importId: ticket.data.importId,
          periodId,
          periodLabel: periods.find((period) => period.id === periodId)?.label ?? "Yalnızca soru havuzu",
          fileName: file.name,
          saveToBank: periodId !== "" && saveToBank,
        },
        preview.data,
      );
    } catch {
      setFormError(UPLOAD_FAILED_MESSAGE);
    } finally {
      setBusy(null);
    }
  }

  function downloadTemplate() {
    const csv = buildQuestionTemplateCsv(exampleCompetency ?? undefined);
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = QUESTION_TEMPLATE_FILE_NAME;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Card className="w-full max-w-xl">
      <CardHeader>
        <CardTitle>
          <h1>Toplu soru yükleme</h1>
        </CardTitle>
        <CardDescription>
          Soruları şablondaki sütunlarla bir CSV ya da Excel dosyasına yazın. Dosya kontrol edilir,
          eklenmeden önce önizlemesini görürsünüz.
        </CardDescription>
      </CardHeader>

      <form onSubmit={onSubmit} noValidate aria-busy={busy !== null}>
        <CardContent className="flex flex-col gap-5">
          <Field>
            <FieldLabel htmlFor={ids.period}>Dönem</FieldLabel>
            <select
              id={ids.period}
              className={selectClassName}
              value={periodId}
              onChange={(event) => setPeriodId(event.target.value)}
              aria-describedby={ids.periodHint}
            >
              <option value="">Dönem yok, yalnızca soru havuzu</option>
              {periods.map((period) => (
                <option key={period.id} value={period.id}>
                  {period.label}
                </option>
              ))}
            </select>
            <FieldDescription id={ids.periodHint}>
              {periods.length === 0
                ? "Taslak dönem yok; sorular soru havuzuna eklenir."
                : "Yalnızca taslak dönemler listelenir."}
            </FieldDescription>
          </Field>

          {periodId !== "" && (
            <div className="flex items-center gap-2">
              <input
                id={ids.bank}
                type="checkbox"
                className="size-4 accent-[var(--accent-default)]"
                checked={saveToBank}
                onChange={(event) => setSaveToBank(event.target.checked)}
              />
              <label htmlFor={ids.bank} className="text-sm">
                Soruları soru havuzuna da kaydet
              </label>
            </div>
          )}

          <Field>
            <FieldLabel htmlFor={ids.file}>Dosya</FieldLabel>
            <Input
              id={ids.file}
              ref={fileInput}
              type="file"
              accept=".csv,.xlsx"
              aria-invalid={fileError !== null}
              aria-describedby={fileError ? `${ids.fileHint} ${ids.fileError}` : ids.fileHint}
              onChange={() => setFileError(null)}
            />
            <FieldDescription id={ids.fileHint}>
              .csv ya da .xlsx, en fazla 5 MB.{" "}
              <Button type="button" variant="link" className="h-auto p-0 text-sm" onClick={downloadTemplate}>
                Şablonu indir
              </Button>
            </FieldDescription>
            <FieldError id={ids.fileError}>{fileError}</FieldError>
          </Field>

          {formError && <Message tone="error">{formError}</Message>}
          {busy && (
            <Message tone="info">
              {busy === "uploading" ? "Dosya yükleniyor…" : "Dosya kontrol ediliyor…"}
            </Message>
          )}
        </CardContent>

        <CardFooter>
          <Button type="submit" disabled={busy !== null}>
            Dosyayı kontrol et
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}

// ---- Step 2: preview, then save ----

type PreviewStepProps = {
  file: UploadedFile;
  view: QuestionPreviewView;
  onRestart: () => void;
  onSaved: (summary: QuestionSaveSummary) => void;
};

function PreviewStep({ file, view, onRestart, onSaved }: PreviewStepProps) {
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const summary: [string, number][] = [
    ["Dosyadaki satır", view.totalRows],
    ["Eklenecek soru", view.addCount],
    ["Hatalı satır", view.errorRowCount],
    ["Tekrar olduğu için atlanan", view.skippedCount],
  ];

  async function save() {
    setSaving(true);
    setSaveError(null);
    try {
      const result = await saveQuestionImportAction({
        importId: file.importId,
        periodId: file.periodId,
        fileName: file.fileName,
        saveToBank: file.saveToBank,
      });
      if (result.ok) onSaved(result.data);
      else setSaveError(result.message);
    } catch {
      setSaveError(SAVE_FAILED_MESSAGE);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>
          <h1>Önizleme</h1>
        </CardTitle>
        <CardDescription>
          {file.fileName} · {file.periodLabel}
          {file.saveToBank ? " · soru havuzuna da kaydedilecek" : ""}
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-6">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {summary.map(([label, value]) => (
            <div key={label} className="rounded-[var(--radius)] border border-[var(--border-card)] p-3">
              <dt className="text-sm text-[var(--text-secondary)]">{label}</dt>
              <dd className="text-xl font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>

        {view.addCount === 0 ? (
          <Message tone="error">
            Eklenebilecek soru yok. Aşağıdaki sorunları dosyada düzeltip yeniden yükleyin.
          </Message>
        ) : view.issues.totalCount > 0 ? (
          <Message tone="warning">
            {view.addCount} soru eklenebilir. Sorunlu satırlar eklenmez; isterseniz dosyayı düzeltip yeniden
            yükleyin.
          </Message>
        ) : (
          <Message tone="success">Dosyada sorun yok. {view.addCount} soru eklenmeye hazır.</Message>
        )}

        {view.issues.totalCount > 0 && (
          <section className="flex flex-col gap-2">
            <h2 className="font-semibold">Sorunlar</h2>
            <ImportIssueList data={view.issues} fileName="soru-sorunlari.csv" />
          </section>
        )}

        {view.rows.length > 0 && (
          <section className="flex flex-col gap-2">
            <h2 className="font-semibold">Eklenecek sorular</h2>
            {view.addCount > view.rows.length && (
              <p className="text-sm text-[var(--text-secondary)]">
                {view.addCount} sorunun ilk {view.rows.length} tanesi gösteriliyor.
              </p>
            )}
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Satır</TableHead>
                  <TableHead scope="col">Soru</TableHead>
                  <TableHead scope="col">Tür</TableHead>
                  <TableHead scope="col">Yetkinlik</TableHead>
                  <TableHead scope="col">İlişkiler</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {view.rows.map((row) => (
                  <TableRow key={row.rowNumber} className="align-top">
                    <TableCell>{row.rowNumber}</TableCell>
                    <TableCell className="whitespace-normal">
                      {row.body}
                      {row.options.length > 0 && (
                        <span className="block text-sm text-[var(--text-secondary)]">
                          {row.options.join(" · ")}
                        </span>
                      )}
                    </TableCell>
                    <TableCell>{row.questionType}</TableCell>
                    <TableCell>{row.competency}</TableCell>
                    <TableCell className="whitespace-normal">{row.raterTypes.join(", ")}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </section>
        )}

        {saveError && <Message tone="error">{saveError}</Message>}
        {saving && <Message tone="info">Sorular kaydediliyor…</Message>}
      </CardContent>

      <CardFooter className="flex flex-wrap gap-3">
        <Button type="button" onClick={save} disabled={saving || view.addCount === 0}>
          {view.addCount > 0 ? `${view.addCount} soruyu ekle` : "Soruları ekle"}
        </Button>
        <Button type="button" variant="outline" onClick={onRestart} disabled={saving}>
          Başka dosya yükle
        </Button>
      </CardFooter>
    </Card>
  );
}

// ---- Step 3: result ----

type DoneStepProps = {
  file: UploadedFile;
  summary: QuestionSaveSummary;
  onRestart: () => void;
};

function DoneStep({ file, summary, onRestart }: DoneStepProps) {
  const target = file.periodId === "" ? "soru havuzuna" : "döneme";
  const notAdded = summary.failedRows + summary.skippedRows;

  return (
    <Card className="w-full max-w-xl">
      <CardHeader>
        <CardTitle>
          <h1>Sorular eklendi</h1>
        </CardTitle>
        <CardDescription>
          {file.fileName} · {file.periodLabel}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <Message tone="success">
          {summary.added} soru {target} eklendi.
          {file.periodId !== "" && summary.addedToBank > 0
            ? ` ${summary.addedToBank} soru soru havuzuna da kaydedildi.`
            : ""}
        </Message>
        {notAdded > 0 && (
          <Message tone="info">
            {notAdded} satır eklenmedi ({summary.failedRows} hatalı, {summary.skippedRows} tekrar). Düzeltip
            yalnızca o satırları yeniden yükleyebilirsiniz.
          </Message>
        )}
      </CardContent>
      <CardFooter className="flex flex-wrap gap-3">
        {file.periodId !== "" && (
          <Link href={`/donemler/${encodeURIComponent(file.periodId)}/sorular`} className={buttonVariants()}>
            Dönemin sorularına git
          </Link>
        )}
        <Button type="button" variant="outline" onClick={onRestart}>
          Başka dosya yükle
        </Button>
      </CardFooter>
    </Card>
  );
}
