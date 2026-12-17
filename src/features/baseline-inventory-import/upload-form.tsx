"use client";

// T2.1.1-2: envanter yükleme ekranı. Önce dönem seçilir (her sprint ve squad'ın
// kendi envanter dönemi vardır); şablon o dönemin sorularıyla indirilir. Dosya önce Storage'daki özel
// bucket'a yüklenir (ADR-0012): sunucu yolu ve tek kullanımlık anahtarı verir,
// tarayıcı yalnızca o yola yükler. Sonra önizleme Server Action'ı o dosyayı okur;
// ekran sonuç sayılarını ve sorunları gösterir.
// Görünüm shadcn bileşenlerinin varsayılanıdır (tasarım kuralı bekleniyor).
import Link from "next/link";
import { startTransition, useActionState, useState } from "react";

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
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { IMPORT_BUCKET, importUploadSchema } from "@/lib/import/schemas";
import { createClient } from "@/lib/supabase/browser";

import {
  prepareBaselineInventoryUploadAction,
  prepareEndInventoryUploadAction,
  previewBaselineInventoryAction,
  previewEndInventoryAction,
  saveBaselineInventoryAction,
  saveEndInventoryAction,
} from "./actions";
import { type InventoryPeriodOption } from "./inventory-periods";
import type { InventoryPreviewState, UploadTarget } from "./preview";
import type { InventorySaveState } from "./save";
import { INVENTORY_CONFIG, type InventoryKind, NO_PERIOD } from "./schemas";

const ACTIONS_BY_KIND: Record<
  InventoryKind,
  {
    prepare: (input: { fileName: unknown; sizeBytes: unknown }) => Promise<UploadTarget>;
    preview: (previous: InventoryPreviewState, formData: FormData) => Promise<InventoryPreviewState>;
    save: (previous: InventorySaveState, formData: FormData) => Promise<InventorySaveState>;
  }
> = {
  baseline_inventory: {
    prepare: prepareBaselineInventoryUploadAction,
    preview: previewBaselineInventoryAction,
    save: saveBaselineInventoryAction,
  },
  end_inventory: {
    prepare: prepareEndInventoryUploadAction,
    preview: previewEndInventoryAction,
    save: saveEndInventoryAction,
  },
};

const UPLOAD_ERROR = "Dosya yüklenemedi. Lütfen tekrar deneyin.";
const NO_FILE = "Yüklenecek CSV ya da XLSX dosyasını seçin.";

/**
 * Dosyayı sunucunun verdiği yola yükler ve önizleme için yolu döndürür.
 * Tarayıcı istemcisi burada yalnızca imzalı yükleme yapar; veri okumaz.
 */
async function uploadFile(
  file: File,
  prepareAction: (input: { fileName: unknown; sizeBytes: unknown }) => Promise<UploadTarget>,
): Promise<{ ok: true; path: string } | { ok: false; message: string }> {
  const target = await prepareAction({ fileName: file.name, sizeBytes: file.size });
  if (!target.ok) return target;

  const { error } = await createClient()
    .storage.from(IMPORT_BUCKET)
    .uploadToSignedUrl(target.path, target.token, file);
  if (error) return { ok: false, message: UPLOAD_ERROR };
  return { ok: true, path: target.path };
}

const initialState: InventoryPreviewState = { status: "idle" };
const initialSaveState: InventorySaveState = { status: "idle" };

/** Design-rules §5 form alanı: ortak Input gibi dolgulu ve kenarsız. */
const selectClassName =
  "h-[var(--button-height)] w-full min-w-0 rounded-[var(--radius-field)] border-0 bg-[var(--bg-card)] px-3.5 py-2 text-base text-[var(--text-primary)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-default)] disabled:cursor-not-allowed disabled:opacity-45";

/** Önizlenen yükleme: kaydetme aynı dönemi, dosyayı ve seçimi kullanır. */
type PreviewedUpload = { periodId: string; path: string; fileName: string; mode: string };

export function InventoryUploadForm({
  kind,
  periods,
  selectedPeriodId,
}: {
  kind: InventoryKind;
  periods: InventoryPeriodOption[];
  /** Açılışta seçili gelecek dönem; boşsa kullanıcı seçer. */
  selectedPeriodId: string;
}) {
  const actions = ACTIONS_BY_KIND[kind];
  const config = INVENTORY_CONFIG[kind];
  const [state, formAction, pending] = useActionState(actions.preview, initialState);
  const [periodId, setPeriodId] = useState(selectedPeriodId);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [previewed, setPreviewed] = useState<PreviewedUpload | null>(null);
  const [saveState, saveAction, saving] = useActionState(actions.save, initialSaveState);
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
        <CardTitle as="h1">{config.title}</CardTitle>
        <CardDescription>
          Tek katılımcının ya da birden çok katılımcının cevaplarını CSV veya XLSX dosyasıyla yükleyin.
          Satırlar katılımcıyla e-posta adresinden eşleşir.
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
          const checked = importUploadSchema.safeParse({
            kind,
            fileName: file.name,
            sizeBytes: file.size,
          });
          if (!checked.success) {
            setUploadError(checked.error.issues[0]?.message ?? NO_FILE);
            return;
          }

          setUploadError(null);
          setUploading(true);
          try {
            const upload = await uploadFile(file, actions.prepare);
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
          <Field>
            <FieldLabel htmlFor="inventory-period">Dönem</FieldLabel>
            <select
              id="inventory-period"
              value={periodId}
              onChange={(event) => {
                setPeriodId(event.target.value);
                setPreviewed(null);
                setUploadError(null);
              }}
              className={selectClassName}
              disabled={busy}
              required
            >
              <option value="">Dönem seçin</option>
              {periods.map((period) => (
                <option key={period.id} value={period.id}>
                  {period.label}
                </option>
              ))}
            </select>
          </Field>

          {periodId === "" ? (
            <Button type="button" variant="outline" className="self-start" disabled>
              Seçilen dönemin şablonunu indir
            </Button>
          ) : (
            <a
              href={`${config.templateUrl}?periodId=${encodeURIComponent(periodId)}`}
              className={buttonVariants({ variant: "outline", className: "self-start" })}
            >
              Seçilen dönemin şablonunu indir
            </a>
          )}

          <div className="flex flex-col gap-1.5">
            <label htmlFor="inventory-file" className="text-sm font-medium">
              Dosya
            </label>
            <Input id="inventory-file" name="file" type="file" accept=".csv,.xlsx" required />
          </div>

          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-sm font-medium">Envanteri zaten kayıtlı katılımcılar için</legend>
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

const ISSUES_FILE_NAME = "envanter-sorunlari.csv";

function PreviewResult({ state }: { state: InventoryPreviewState }) {
  if (state.status === "idle") return null;

  if (state.status === "error") {
    return (
      <div className="flex flex-col gap-3">
        <StatusMessage variant="error">
          {state.message}
        </StatusMessage>
        {state.issueList !== null && <ImportIssueList data={state.issueList} fileName={ISSUES_FILE_NAME} />}
      </div>
    );
  }

  const { summary } = state;
  return (
    <div className="flex flex-col gap-3" aria-live="polite">
      {state.duplicateMessage !== null && (
        <StatusMessage variant="error">
          {state.duplicateMessage}
        </StatusMessage>
      )}
      <p className="text-sm text-muted-foreground">
        Önizleme: dosya kontrol edildi, henüz hiçbir kayıt yazılmadı.
      </p>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
        <Count label="Toplam satır" value={summary.totalRows} />
        <Count label="Eklenecek" value={summary.created} />
        <Count label="Güncellenecek" value={summary.updated} />
        <Count label="Başarılı" value={summary.created + summary.updated} />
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

function SaveResult({ state }: { state: InventorySaveState }) {
  if (state.status === "idle") return null;

  if (state.status === "error") {
    return (
      <div className="flex flex-col gap-3">
        <StatusMessage variant="error">
          {state.message}
        </StatusMessage>
        {state.issueList !== null && <ImportIssueList data={state.issueList} fileName={ISSUES_FILE_NAME} />}
      </div>
    );
  }

  const { responses } = state;
  return (
    <div className="flex flex-col gap-3" aria-live="polite">
      <p className="text-sm font-medium">Kaydedildi: {state.savedRows} katılımcının envanteri yazıldı.</p>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
        <Count label="Yeni cevap" value={responses.inserted} />
        <Count label="Güncellenen cevap" value={responses.updated} />
        <Count label="Atlanan cevap" value={responses.skipped} />
      </dl>
      {/* US 2.4.5: hatalı aktarılmış cevaplar aktarımın detay ekranından düzeltilir. */}
      <Link href={`/aktarim/${state.importId}`} className={buttonVariants({ variant: "outline", className: "w-fit" })}>
        Aktarım detayı ve düzeltme
      </Link>
    </div>
  );
}
