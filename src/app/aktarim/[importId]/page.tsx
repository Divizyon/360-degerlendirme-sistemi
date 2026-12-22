import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { ResultsBackLink } from "@/features/team-results/imports-link";
import { correctImportedResponseAction, retryResultsUpdateAction } from "@/features/import-correction/actions";
import { CorrectionList } from "@/features/import-correction/correction-list";
import { getImportCorrectionData } from "@/features/import-correction/data";
import { fixImportRowAction } from "@/features/import-row-fix/actions";
import { getFixableRowsData } from "@/features/import-row-fix/data";
import { FixableRows } from "@/features/import-row-fix/fixable-rows";
import { PageHeader } from "@/components/ui-kit/page-header";

export const metadata: Metadata = {
  title: "Aktarım detayı",
};

const dateTimeFormat = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Europe/Istanbul",
});

export default function ImportDetailPage({ params }: { params: Promise<{ importId: string }> }) {
  return (
    <div className="flex w-full max-w-4xl flex-col gap-6">
      <ResultsBackLink />
      {/* Params, session and database are read per request, so with
          cacheComponents the content streams in behind Suspense. */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        }
      >
        <ImportDetailContent params={params} />
      </Suspense>
    </div>
  );
}

async function ImportDetailContent({ params }: { params: Promise<{ importId: string }> }) {
  const { importId } = await params;
  // Ekranı gizlemek yetki değildir; Server Action da oturumu ve imports:update iznini ayrıca kontrol eder.
  const result = await getImportCorrectionData(importId);

  if (!result.ok) {
    return (
      <Card>
        <CardContent>
          <StatusMessage variant="error">
            {result.message}
          </StatusMessage>
        </CardContent>
      </Card>
    );
  }

  const data = result.data;
  return (
    <>
      <PageHeader
        title={<span className="break-words">{data.kindLabel} · {data.fileName}</span>}
        description={`${data.periodTitle ?? "Değerlendirme dönemi"} · ${dateTimeFormat.format(new Date(data.createdAt))}`}
      />
      {data.lockedMessage && (
        <Card>
          <CardContent>
            <StatusMessage variant="info">
              {data.lockedMessage}
            </StatusMessage>
          </CardContent>
        </Card>
      )}
      <FixableRowsSection importId={data.importId} />
      <CorrectionList
        groups={data.groups}
        editable={data.editable}
        onCorrect={correctImportedResponseAction.bind(null, data.importId)}
        onRetry={retryResultsUpdateAction.bind(null, data.importId)}
      />
    </>
  );
}

/** US 2.4.4: aktarılamayan satırlar. Yetkisi olmayana ya da satırı düzeltilemeyen aktarımda gösterilmez. */
async function FixableRowsSection({ importId }: { importId: string }) {
  const data = await getFixableRowsData(importId);
  if (data === null || data.rows.length === 0) return null;
  return <FixableRows rows={data.rows} onFix={fixImportRowAction.bind(null, importId)} />;
}
