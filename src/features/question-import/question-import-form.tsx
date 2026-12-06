"use client";

// US 1.2.6 – bulk question upload: choose a file, upload it, see the preview.
// The file is checked on the server only; the browser just sends it to
// Storage with the one-time address the Server Action gives.
// The look is the shadcn default until the design tokens are applied (T0.1.1-2).
import { useId, useRef, useState } from "react";

import { ImportIssueList } from "@/components/import-issue-list";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";

import { previewQuestionImportAction, startQuestionUploadAction } from "./actions";
import type { PeriodOption } from "./period-option";
import type { QuestionPreviewView } from "./preview-view";
import { buildQuestionTemplateCsv, QUESTION_TEMPLATE_FILE_NAME } from "./template";
import { questionUploadSchema } from "./upload";

// Same look as <Input>; there is no shadcn Select in the project yet (see period-form.tsx).
const selectClassName =
  "h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-base transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm";

const UPLOAD_FAILED_MESSAGE = "Dosya yüklenemedi. Bağlantınızı kontrol edip yeniden deneyin.";

type Step =
  | { kind: "choose" }
  | {
      kind: "preview";
      view: QuestionPreviewView;
      fileName: string;
      periodLabel: string;
      alsoToBank: boolean;
    };

type QuestionImportFormProps = {
  periods: PeriodOption[];
  exampleCompetency: string | null;
};

export function QuestionImportForm({ periods, exampleCompetency }: QuestionImportFormProps) {
  const [step, setStep] = useState<Step>({ kind: "choose" });

  if (step.kind === "preview") {
    return <PreviewStep step={step} onRestart={() => setStep({ kind: "choose" })} />;
  }

  return (
    <ChooseStep
      periods={periods}
      exampleCompetency={exampleCompetency}
      onPreview={(preview) => setStep({ kind: "preview", ...preview })}
    />
  );
}

type ChooseStepProps = QuestionImportFormProps & {
  onPreview: (preview: Omit<Extract<Step, { kind: "preview" }>, "kind">) => void;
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
  const [alsoToBank, setAlsoToBank] = useState(false);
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

      onPreview({
        view: preview.data,
        fileName: file.name,
        periodLabel: periods.find((period) => period.id === periodId)?.label ?? "Yalnızca soru havuzu",
        alsoToBank: periodId === "" || alsoToBank,
      });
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
          <div className="flex flex-col gap-1.5">
            <label htmlFor={ids.period} className="text-sm font-medium">
              Dönem
            </label>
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
            <p id={ids.periodHint} className="text-sm text-muted-foreground">
              {periods.length === 0
                ? "Taslak dönem yok; sorular soru havuzuna eklenir."
                : "Yalnızca taslak dönemler listelenir."}
            </p>
          </div>

          {periodId !== "" && (
            <div className="flex items-center gap-2">
              <input
                id={ids.bank}
                type="checkbox"
                className="size-4"
                checked={alsoToBank}
                onChange={(event) => setAlsoToBank(event.target.checked)}
              />
              <label htmlFor={ids.bank} className="text-sm">
                Soruları soru havuzuna da kaydet
              </label>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label htmlFor={ids.file} className="text-sm font-medium">
              Dosya
            </label>
            <Input
              id={ids.file}
              ref={fileInput}
              type="file"
              accept=".csv,.xlsx"
              aria-invalid={fileError !== null}
              aria-describedby={fileError ? `${ids.fileHint} ${ids.fileError}` : ids.fileHint}
              onChange={() => setFileError(null)}
            />
            <p id={ids.fileHint} className="text-sm text-muted-foreground">
              .csv ya da .xlsx, en fazla 5 MB.{" "}
              <button type="button" className="underline underline-offset-4" onClick={downloadTemplate}>
                Şablonu indir
              </button>
            </p>
            {fileError && (
              <p id={ids.fileError} role="alert" className="text-sm text-destructive">
                ✕ {fileError}
              </p>
            )}
          </div>

          {formError && (
            <p role="alert" className="text-sm text-destructive">
              ✕ {formError}
            </p>
          )}
          {busy && (
            <p role="status" className="text-sm text-muted-foreground">
              {busy === "uploading" ? "Dosya yükleniyor…" : "Dosya kontrol ediliyor…"}
            </p>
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

type PreviewStepProps = {
  step: Extract<Step, { kind: "preview" }>;
  onRestart: () => void;
};

function PreviewStep({ step, onRestart }: PreviewStepProps) {
  const { view } = step;
  const saveHintId = useId();
  const summary: [string, number][] = [
    ["Dosyadaki satır", view.totalRows],
    ["Eklenecek soru", view.addCount],
    ["Hatalı satır", view.errorRowCount],
    ["Tekrar olduğu için atlanan", view.skippedCount],
  ];

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>
          <h1>Önizleme</h1>
        </CardTitle>
        <CardDescription>
          {step.fileName} · {step.periodLabel}
          {step.alsoToBank ? " · soru havuzuna da kaydedilecek" : ""}
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-6">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {summary.map(([label, value]) => (
            <div key={label} className="rounded-lg border p-3">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="text-xl font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>

        {view.addCount === 0 ? (
          <p role="alert" className="text-sm text-destructive">
            ✕ Eklenebilecek soru yok. Aşağıdaki sorunları dosyada düzeltip yeniden yükleyin.
          </p>
        ) : view.issues.totalCount > 0 ? (
          <p role="status" className="text-sm">
            ! {view.addCount} soru eklenebilir. Sorunlu satırlar eklenmez; isterseniz dosyayı düzeltip
            yeniden yükleyin.
          </p>
        ) : (
          <p role="status" className="text-sm">
            ✓ Dosyada sorun yok. {view.addCount} soru eklenmeye hazır.
          </p>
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
              <p className="text-sm text-muted-foreground">
                {view.addCount} sorunun ilk {view.rows.length} tanesi gösteriliyor.
              </p>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b">
                    <th scope="col" className="py-2 pr-3 font-medium">Satır</th>
                    <th scope="col" className="py-2 pr-3 font-medium">Soru</th>
                    <th scope="col" className="py-2 pr-3 font-medium">Tür</th>
                    <th scope="col" className="py-2 pr-3 font-medium">Yetkinlik</th>
                    <th scope="col" className="py-2 font-medium">İlişkiler</th>
                  </tr>
                </thead>
                <tbody>
                  {view.rows.map((row) => (
                    <tr key={row.rowNumber} className="border-b align-top last:border-0">
                      <td className="py-2 pr-3 tabular-nums">{row.rowNumber}</td>
                      <td className="py-2 pr-3">
                        {row.body}
                        {row.options.length > 0 && (
                          <span className="block text-muted-foreground">{row.options.join(" · ")}</span>
                        )}
                      </td>
                      <td className="py-2 pr-3">{row.questionType}</td>
                      <td className="py-2 pr-3">{row.competency}</td>
                      <td className="py-2">{row.relations.join(", ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </CardContent>

      <CardFooter className="flex flex-wrap items-center gap-3">
        {/* Saving needs the new database types (types PR); wired after it lands. */}
        <Button type="button" disabled aria-describedby={saveHintId}>
          Soruları ekle
        </Button>
        <Button type="button" variant="outline" onClick={onRestart}>
          Başka dosya yükle
        </Button>
        <p id={saveHintId} className="text-sm text-muted-foreground">
          Kaydetme adımı veritabanı güncellemesinden sonra açılacak.
        </p>
      </CardFooter>
    </Card>
  );
}
