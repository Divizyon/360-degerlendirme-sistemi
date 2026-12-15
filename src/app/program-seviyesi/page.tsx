import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { deleteProgramLevelAction, saveProgramLevelAction } from "@/features/program-levels/actions";
import { getProgramLevelsPageData } from "@/features/program-levels/data";
import { ProgramLevelsView } from "@/features/program-levels/program-levels-view";

export const metadata: Metadata = {
  title: "Program düzeyi seviye",
};

export default function ProgramLevelsPage() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold">Program düzeyi seviye</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Her dönem için program ekibinin tanımladığı genel seviye listesinden program düzeyi seviyeyi seçin.
        </p>
      </div>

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
    <ProgramLevelsView
      data={result.data}
      onSave={saveProgramLevelAction}
      onDelete={deleteProgramLevelAction}
    />
  );
}
