"use client";

// T2.1.1-2: başlangıç envanteri yükleme ekranı. Dosyayı ve güncelle/atla
// seçimini Server Action'a gönderir; sonuç sayılarını ve sorunları gösterir.
// Görünüm shadcn bileşenlerinin varsayılanıdır (tasarım kuralı bekleniyor).
import { useActionState, useState } from "react";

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

import { previewBaselineInventoryAction } from "./actions";
import type { InventoryPreviewState } from "./preview";

const TEMPLATE_URL = "/aktarim/baslangic-envanteri/sablon";

/**
 * Server Action istekleri varsayılan olarak 1 MB ile sınırlı. Dosya Storage
 * üzerinden işlenene kadar (ADR-0012, bucket adı bekleniyor) bu sınır geçerli;
 * sonra şablonun 5 MB sınırına çıkar.
 */
const MAX_UPLOAD_BYTES = 1024 * 1024;

const initialState: InventoryPreviewState = { status: "idle" };

export function BaselineInventoryUploadForm() {
  const [state, formAction, pending] = useActionState(previewBaselineInventoryAction, initialState);
  const [sizeError, setSizeError] = useState<string | null>(null);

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
        action={formAction}
        onSubmit={(event) => {
          const file = new FormData(event.currentTarget).get("file");
          if (file instanceof File && file.size > MAX_UPLOAD_BYTES) {
            event.preventDefault();
            setSizeError("Dosya şimdilik en fazla 1 MB olabilir.");
            return;
          }
          setSizeError(null);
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

          {sizeError !== null && (
            <p role="alert" className="text-sm text-destructive">
              {sizeError}
            </p>
          )}
          <PreviewResult state={state} />
        </CardContent>

        <CardFooter>
          <Button type="submit" disabled={pending}>
            {pending ? "İşleniyor…" : "Dosyayı kontrol et"}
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
