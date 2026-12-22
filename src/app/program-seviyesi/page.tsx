import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { PageHeader } from "@/components/ui-kit/page-header";
import { saveIterationLevelsAction } from "@/features/program-levels/iteration-levels-actions";
import { getIterationLevelsPageData } from "@/features/program-levels/iteration-levels-data";
import { IterationLevelsEditor } from "@/features/program-levels/iteration-levels-editor";

export const metadata: Metadata = {
  title: "Program seviyesi belirleme",
};

const ITERATION_PARAM = "iterasyon";

function parseIterationParam(value: string | string[] | undefined): number | null {
  const raw = Array.isArray(value) ? value[0] : value;
  const id = raw === undefined ? Number.NaN : Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// Efe (21 Ara): dönem başına elle seviye seçimi kalktı; sayfa programın seviye tanımlarını düzenler.
// Sonuçlar sayfasındaki Program seviyesi kartı seviyeyi sprint genel puanından bu listeye göre hesaplar.
export default function ProgramLevelsPage({ searchParams }: PageProps<"/program-seviyesi">) {
  return (
    <div className="flex flex-col gap-6">
      {/* Oturum ve veritabanı istek anında okunur; cacheComponents açıkken içerik Suspense arkasında gelir. */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        }
      >
        <ProgramLevelsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ProgramLevelsContent({ searchParams }: { searchParams: PageProps<"/program-seviyesi">["searchParams"] }) {
  const params = await searchParams;
  const result = await getIterationLevelsPageData(parseIterationParam(params[ITERATION_PARAM]));

  if (!result.ok) {
    return (
      <>
        <PageHeader title="Program seviyesi belirleme" />
        <Card>
          <CardContent>
            <StatusMessage variant="error">{result.message}</StatusMessage>
          </CardContent>
        </Card>
      </>
    );
  }

  const { iteration } = result.data;
  return (
    <>
      <PageHeader
        title="Program seviyesi belirleme"
        description={iteration ? `${iteration.name} · seviye adları ve puan aralıkları` : undefined}
      />
      {iteration === null ? (
        <Card>
          <CardContent>
            <StatusMessage variant="info">Henüz tanımlı bir program dönemi (iterasyon) yok.</StatusMessage>
          </CardContent>
        </Card>
      ) : (
        <IterationLevelsEditor
          key={`${iteration.id}-${result.data.updatedAt ?? ""}`}
          iterationId={iteration.id}
          levels={result.data.levels}
          updatedAt={result.data.updatedAt}
          canEdit={result.data.canEdit}
          onSave={saveIterationLevelsAction}
        />
      )}
    </>
  );
}
