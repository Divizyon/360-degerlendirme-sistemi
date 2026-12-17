"use client";

// T2.2.1-1: akran değerlendirmesi aktarım ekranı. Önce dönem seçilir; şablon o
// dönemin sorularıyla indirilir. Dosya Storage'daki özel bucket'a yüklenir
// (ADR-0012), önizleme o dosyayı seçilen döneme göre okur, Kaydet yazar.
// Görünüm shadcn bileşenlerinin varsayılanıdır (tasarım kuralı bekleniyor).
import { startTransition, useActionState, useState } from "react";

import { ImportIssueList } from "@/components/import-issue-list";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { selectClassName } from "@/features/period/form-styles";
import type { ImportIssueListData } from "@/lib/import/issue-view";
import { IMPORT_BUCKET, importUploadSchema } from "@/lib/import/schemas";
import { createClient } from "@/lib/supabase/browser";

import { preparePeerUploadAction, previewPeerImportAction, savePeerImportAction } from "./actions";
import type { PeerPeriodOption } from "./load-context";
import type { PeerPreviewState } from "./preview";
import type { PeerSaveState } from "./save";

const TEMPLATE_URL = "/aktarim/akran/sablon";
const UPLOAD_ERROR = "Dosya yüklenemedi. Lütfen tekrar deneyin.";
const NO_FILE = "Yüklenecek CSV ya da XLSX dosyasını seçin.";
const NO_PERIOD = "Dosyanın ait olduğu dönemi seçin.";
const ISSUES_FILE_NAME = "akran-aktarim-sorunlari.csv";

const STATUS_LABELS: Record<string, string> = { draft: "taslak", active: "aktif", closed: "kapandı" };

const dateFormat = new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeZone: "Europe/Istanbul" });

/** Dönem seçeneğinin adı: başlık (yoksa tarih aralığı) ve durumu. */
function periodLabel(period: PeerPeriodOption): string {
  const range = `${dateFormat.format(new Date(period.startsAt))} – ${dateFormat.format(new Date(period.endsAt))}`;
  const name = period.title ? `${period.title} (${range})` : range;
  const status = period.resultsPublished ? "sonuç yayımlandı" : (STATUS_LABELS[period.status] ?? period.status);
  return `${name} · ${status}`;
}

async function uploadFile(file: File): Promise<{ ok: true; path: string } | { ok: false; message: string }> {
  const target = await preparePeerUploadAction({ fileName: file.name, sizeBytes: file.size });
  if (!target.ok) return target;

  const { error } = await createClient()
    .storage.from(IMPORT_BUCKET)
    .uploadToSignedUrl(target.path, target.token, file);
  if (error) return { ok: false, message: UPLOAD_ERROR };
  return { ok: true, path: target.path };
}

const initialState: PeerPreviewState = { status: "idle" };
const initialSaveState: PeerSaveState = { status: "idle" };

/** Önizlenen yükleme: kaydetme aynı dosyayı, dönemi ve seçimi kullanır. */
type PreviewedUpload = { periodId: string; path: string; fileName: string; mode: string };

export function PeerImportUploadForm({ periods }: { periods: PeerPeriodOption[] }) {
  const [state, formAction, pending] = useActionState(previewPeerImportAction, initialState);
  const [periodId, setPeriodId] = useState(periods[0]?.id ?? "");
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [previewed, setPreviewed] = useState<PreviewedUpload | null>(null);
  const [saveState, saveAction, saving] = useActionState(savePeerImportAction, initialSaveState);
  /** Kayıt sonucu yalnızca kaydedilen dosya hâlâ ekrandaysa gösterilir. */
  const [savedPath, setSavedPath] = useState<string | null>(null);
  const busy = uploading || pending || saving;

  const canSave =
    previewed !== null &&
    previewed.periodId === periodId &&
    state.status === "done" &&
    state.duplicateMessage === null &&
    state.summary.created + state.summary.updated > 0 &&
    // Hata olursa aynı dosya yeniden kaydedilebilir (import_responses tek işlemdir).
    (savedPath !== previewed.path || saveState.status === "error");

  function save() {
    if (previewed === null) return;
    const request = new FormData();
    request.set("periodId", previewed.periodId);
    request.set("path", previewed.path);
    request.set("fileName", previewed.fileName);
    request.set("mode", previewed.mode);
    setSavedPath(previewed.path);
    startTransition(() => saveAction(request));
  }

  return (
    <Card className="w-full max-w-2xl">
      <CardHeader>
        <CardTitle as="h1">Akran değerlendirmesi aktarımı</CardTitle>
        <CardDescription>
          Dışarıda (ör. Google Forms) toplanan akran değerlendirmelerini CSV veya XLSX dosyasıyla yükleyin. Her
          satır bir değerlendirmedir; kişiler e-posta adresinden eşleşir. Değerlendiren boşsa cevap anonim
          kaydedilir.
        </CardDescription>
      </CardHeader>

      <form
        onSubmit={async (event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const file = form.get("file");
          setPreviewed(null);
          if (periodId === "") {
            setUploadError(NO_PERIOD);
            return;
          }
          if (!(file instanceof File)) {
            setUploadError(NO_FILE);
            return;
          }
          // Sunucudaki şemanın aynısı (ad, uzantı, boyut); sunucu yine ayrıca denetler.
          const checked = importUploadSchema.safeParse({ kind: "peer_import", fileName: file.name, sizeBytes: file.size });
          if (!checked.success) {
            setUploadError(checked.error.issues[0]?.message ?? NO_FILE);
            return;
          }

          setUploadError(null);
          setUploading(true);
          try {
            const upload = await uploadFile(file);
            if (!upload.ok) {
              setUploadError(upload.message);
              return;
            }
            const mode = String(form.get("mode") ?? "");
            const request = new FormData();
            request.set("periodId", periodId);
            request.set("path", upload.path);
            request.set("mode", mode);
            setPreviewed({ periodId, path: upload.path, fileName: file.name, mode });
            startTransition(() => formAction(request));
          } catch {
            setUploadError(UPLOAD_ERROR);
          } finally {
            setUploading(false);
          }
        }}
      >
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="peer-period" className="text-sm font-medium">
              Dönem
            </label>
            <select
              id="peer-period"
              value={periodId}
              onChange={(event) => {
                setPeriodId(event.target.value);
                setPreviewed(null);
              }}
              className={selectClassName}
              required
            >
              {periods.map((period) => (
                <option key={period.id} value={period.id}>
                  {periodLabel(period)}
                </option>
              ))}
            </select>
          </div>

          <a
            href={`${TEMPLATE_URL}?periodId=${encodeURIComponent(periodId)}`}
            className={buttonVariants({ variant: "outline", className: "self-start" })}
          >
            Seçilen dönemin şablonunu indir
          </a>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="peer-file" className="text-sm font-medium">
              Dosya
            </label>
            <Input id="peer-file" name="file" type="file" accept=".csv,.xlsx" required />
          </div>

          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-sm font-medium">Zaten kayıtlı değerlendirmeler için</legend>
            <label className="flex items-center gap-2 text-sm">
              <input type="radio" name="mode" value="skip" defaultChecked />
              Mevcut kaydı koru, satırı atla
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="radio" name="mode" value="update" />
              Mevcut kaydı güncelle
            </label>
          </fieldset>

          {uploadError !== null && (
            <StatusMessage variant="error">
              {uploadError}
            </StatusMessage>
          )}
          {/* Yeni yükleme başarısız olursa önceki dosyanın önizlemesi gösterilmez. */}
          {previewed !== null && !pending && <PreviewResult state={state} />}
          {previewed !== null && savedPath === previewed.path && <SaveResult state={saveState} />}
        </CardContent>

        <CardFooter className="gap-2">
          <Button type="submit" variant={canSave ? "outline" : "default"} disabled={busy}>
            {uploading ? "Yükleniyor…" : pending ? "İşleniyor…" : "Dosyayı kontrol et"}
          </Button>
          {canSave && (
            <Button type="button" onClick={save} disabled={busy}>
              {saving ? "Kaydediliyor…" : "Kaydet"}
            </Button>
          )}
        </CardFooter>
      </form>
    </Card>
  );
}

function ErrorResult({ message, issueList }: { message: string; issueList: ImportIssueListData | null }) {
  return (
    <div className="flex flex-col gap-3">
      <StatusMessage variant="error">
        {message}
      </StatusMessage>
      {issueList !== null && <ImportIssueList data={issueList} fileName={ISSUES_FILE_NAME} />}
    </div>
  );
}

function PreviewResult({ state }: { state: PeerPreviewState }) {
  if (state.status === "idle") return null;
  if (state.status === "error") return <ErrorResult message={state.message} issueList={state.issueList} />;

  const { summary } = state;
  return (
    <div className="flex flex-col gap-3" aria-live="polite">
      {state.duplicateMessage !== null && (
        <StatusMessage variant="error">
          {state.duplicateMessage}
        </StatusMessage>
      )}
      <p className="text-sm text-muted-foreground">Önizleme: dosya kontrol edildi, henüz hiçbir kayıt yazılmadı.</p>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
        <Count label="Toplam satır" value={summary.totalRows} />
        <Count label="Eklenecek" value={summary.created} />
        <Count label="Güncellenecek" value={summary.updated} />
        <Count label="Anonim" value={summary.anonymous} />
        <Count label="Atlanan" value={summary.skipped} />
        <Count label="Hatalı" value={summary.failed} />
      </dl>
      <ImportIssueList data={state.issueList} fileName={ISSUES_FILE_NAME} />
    </div>
  );
}

function Count({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between gap-2">
      <dt>{label}</dt>
      <dd className="font-medium tabular-nums">{value}</dd>
    </div>
  );
}

function SaveResult({ state }: { state: PeerSaveState }) {
  if (state.status === "idle") return null;
  if (state.status === "error") return <ErrorResult message={state.message} issueList={state.issueList} />;

  const { responses } = state;
  return (
    <div className="flex flex-col gap-3" aria-live="polite">
      <p className="text-sm font-medium">Kaydedildi: {state.savedRows} değerlendirme yazıldı.</p>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
        <Count label="Yeni cevap" value={responses.inserted} />
        <Count label="Güncellenen cevap" value={responses.updated} />
        <Count label="Atlanan cevap" value={responses.skipped} />
      </dl>
    </div>
  );
}
