import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { deleteProgramLevelAction, saveProgramLevelAction } from "@/features/program-levels/actions";
import { getProgramLevelsPageData } from "@/features/program-levels/data";
import { ProgramLevelsCardsView } from "@/features/program-levels/program-levels-cards-view";
import { PageHeader } from "@/components/ui-kit/page-header";

export const metadata: Metadata = {
  title: "Program seviyesi",
};

export default function ProgramLevelsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Program seviyesi"
        description="Her dönem için program ekibinin tanımladığı genel seviye listesinden bir seviye seç. Sonuçlar yayımlanınca seviye kilitlenir."
      />

      {/* Oturum ve veritabanı istek anında okunur; cacheComponents açıkken içerik Suspense arkasında gelir. */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        }
      >
        <ProgramLevelsContent />
      </Suspense>
    </div>
  );
}

async function ProgramLevelsContent() {
  const result = await getProgramLevelsPageData();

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

  return (
    <ProgramLevelsCardsView
      data={result.data}
      onSave={saveProgramLevelAction}
      onDelete={deleteProgramLevelAction}
    />
  );
}
