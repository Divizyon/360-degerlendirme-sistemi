import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { redirectDirector } from "@/features/period/director-gate";
import { ProgramLevelNavLink } from "@/features/program-levels/program-level-nav-link";
import { saveLevelSettingsAction } from "@/features/score-levels/level-settings-actions";
import { getLevelSettingsPageData } from "@/features/score-levels/level-settings-data";
import { LevelSettingsForm } from "@/features/score-levels/level-settings-form";
import { PageHeader } from "@/components/ui-kit/page-header";

export const metadata: Metadata = {
  title: "Puan seviyeleri",
};

export default function PeriodScoreLevelsPage({ params }: { params: Promise<{ periodId: string }> }) {
  return (
    <div className="flex w-full max-w-4xl flex-col gap-6">
      {/* Params, oturum ve veritabanı her istekte okunur; cacheComponents açıkken içerik Suspense arkasında gelir. */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        }
      >
        <PeriodScoreLevelsContent params={params} />
      </Suspense>
    </div>
  );
}

async function PeriodScoreLevelsContent({ params }: { params: Promise<{ periodId: string }> }) {
  await redirectDirector();
  const { periodId } = await params;
  const result = await getLevelSettingsPageData(periodId);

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

  const { period, levels, editable, lockedReason } = result.data;

  return (
    <>
      <PageHeader
        title={`${period.title ?? "Değerlendirme dönemi"} · Seviyeler`}
        actions={
          <Suspense fallback={null}>
            <ProgramLevelNavLink />
          </Suspense>
        }
      />
      <LevelSettingsForm
        periodId={period.id}
        initialLevels={levels}
        editable={editable}
        lockedReason={lockedReason}
        onSave={saveLevelSettingsAction.bind(null, period.id)}
      />
    </>
  );
}
