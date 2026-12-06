"use client";

// T2.1.1-2: başlangıç envanteri yükleme ekranı. Dosya önce Storage'daki özel
// bucket'a yüklenir (ADR-0012): sunucu yolu ve tek kullanımlık anahtarı verir,
// tarayıcı yalnızca o yola yükler. Sonra önizleme Server Action'ı o dosyayı okur;
// ekran sonuç sayılarını ve sorunları gösterir.
// Görünüm shadcn bileşenlerinin varsayılanıdır (tasarım kuralı bekleniyor).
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
import { Input } from "@/components/ui/input";
import { IMPORT_BUCKET } from "@/lib/import/schemas";
import { createClient } from "@/lib/supabase/browser";

import { prepareBaselineInventoryUploadAction, previewBaselineInventoryAction } from "./actions";
import type { InventoryPreviewState } from "./preview";

const TEMPLATE_URL = "/aktarim/baslangic-envanteri/sablon";

const UPLOAD_ERROR = "Dosya yüklenemedi. Lütfen tekrar deneyin.";

/**
 * Dosyayı sunucunun verdiği yola yükler ve önizleme için yolu döndürür.
 * Tarayıcı istemcisi burada yalnızca imzalı yükleme yapar; veri okumaz.
 */
async function uploadFile(file: File): Promise<{ ok: true; path: string } | { ok: false; message: string }> {
  const target = await prepareBaselineInventoryUploadAction({ fileName: file.name, sizeBytes: file.size });
  if (!target.ok) return target;

  const { error } = await createClient()
    .storage.from(IMPORT_BUCKET)
    .uploadToSignedUrl(target.path, target.token, file);
  if (error) return { ok: false, message: UPLOAD_ERROR };
  return { ok: true, path: target.path };
}

const initialState: InventoryPreviewState = { status: "idle" };

export function BaselineInventoryUploadForm() {
  const [state, formAction, pending] = useActionState(previewBaselineInventoryAction, initialState);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const busy = uploading || pending;

  return (
    <Card className="w-full max-w-2xl">
      <CardHeader>
        <CardTitle>Başlangıç envanteri aktarımı</CardTitle>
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
          if (!(file instanceof File) || file.size === 0) {
            setUploadError("Yüklenecek CSV ya da XLSX dosyasını seçin.");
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
            const request = new FormData();
            request.set("path", upload.path);
            request.set("mode", String(form.get("mode") ?? ""));
            startTransition(() => formAction(request));
          } catch {
            setUploadError(UPLOAD_ERROR);
          } finally {
            setUploading(false);
          }
        }}
      >
        <CardContent className="flex flex-col gap-4">
          <a href={TEMPLATE_URL} className={buttonVariants({ variant: "outline", className: "self-start" })}>
            Şablonu indir
          </a>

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
            <p role="alert" className="text-sm text-destructive">
              {uploadError}
            </p>
          )}
          <PreviewResult state={state} />
        </CardContent>

        <CardFooter>
          <Button type="submit" disabled={busy}>
            {uploading ? "Yükleniyor…" : pending ? "İşleniyor…" : "Dosyayı kontrol et"}
          </Button>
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
        <p role="alert" className="text-sm text-destructive">
          {state.message}
        </p>
        {state.issueList !== null && <ImportIssueList data={state.issueList} fileName={ISSUES_FILE_NAME} />}
      </div>
    );
  }

  const { summary } = state;
  return (
    <div className="flex flex-col gap-3" aria-live="polite">
      {state.duplicateMessage !== null && (
        <p role="alert" className="text-sm text-destructive">
          {state.duplicateMessage}
        </p>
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
