import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { redirectDirector } from "@/features/period/director-gate";
import {
  createChoiceFromSearchParams,
  initialSourceForChoice,
  requestedIterationId,
  type CreateChoice,
} from "@/features/period/create-choice";
import { getCreateChoice } from "@/features/period/create-choice-data";
import { CreateChoiceView, WizardBackLink } from "@/features/period/create-choice-view";
import { DraftOpenError } from "@/features/period/draft-save-status";
import { getDraftFromParams } from "@/features/period/evaluation-drafts-data";
import type { SearchParams } from "@/features/period/period-list-filters";
import { PeriodCreateWizard } from "@/features/period/period-create-wizard";
import {
  isStandaloneCreateRequest,
  StandaloneCreateContent,
} from "@/features/period/standalone-create-content";
import { getPeriodFormOptions } from "@/features/period/period-form-options";
import { getSprintWizardData } from "@/features/period/sprint-wizard-data";
import { getSprintWizardQuestionPool } from "@/features/period/sprint-wizard-forms-data";
import { SprintWizardScreen } from "@/features/period/sprint-wizard-screen";

import { InventoryCreateContent } from "./inventory-create-content";

export const metadata: Metadata = {
  title: "Değerlendirme Oluştur",
};

export default function NewPeriodPage({ searchParams }: PageProps<"/donemler/yeni">) {
  return (
    <div>
      {/* The address bar, session and database are read per request, so with
          cacheComponents the content streams in behind a Suspense boundary. */}
      <Suspense
        fallback={
          <MessageCard>
            <p role="status" className="text-sm text-muted-foreground">
              Yükleniyor…
            </p>
          </MessageCard>
        }
      >
        <NewPeriodContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function NewPeriodContent({
  searchParams,
}: {
  searchParams: PageProps<"/donemler/yeni">["searchParams"];
}) {
  await redirectDirector();
  const params = await searchParams;
  // 042: without `?tur=` (or the older `?kaynak=bagimsiz`) the page first asks
  // which kind of evaluation to create.
  const choice = createChoiceFromSearchParams(params);
  if (choice === null) return <ChoiceContent requestedId={requestedIterationId(params)} />;
  // 045: `?tur=bagimsiz` opens the standalone evaluation screen (Claude Y8).
  if (isStandaloneCreateRequest(params)) return <StandaloneCreateContent params={params} />;
  // 047: `?tur=envanter` opens the three step inventory wizard (Claude Y8).
  if (choice === "inventory") return <InventoryCreateContent params={params} />;
  // 042 EK 1: `?tur=sprint` opens the sprint wizard (several sprints × squads at once).
  if (choice === "sprint") return <SprintWizardContent params={params} />;

  // The older `?kaynak=bagimsiz` links still open the old wizard on the inventory source.
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      <WizardBackLink />
      <WizardContent choice={choice} />
    </div>
  );
}

async function ChoiceContent({ requestedId }: { requestedId: number | undefined }) {
  // Permission check (program team) runs inside, before the iteration is read.
  const result = await getCreateChoice(requestedId);
  if (!result.ok) {
    return (
      <MessageCard>
        <StatusMessage variant="error">{result.message}</StatusMessage>
      </MessageCard>
    );
  }
  return <CreateChoiceView iteration={result.data.iteration} />;
}

async function SprintWizardContent({ params }: { params: SearchParams }) {
  // Every reader checks the permission (periods:create) before reading any data.
  // A draft link (?taslak=<id>) carries its iteration as ?donem=.
  const [result, pool, opened] = await Promise.all([
    getSprintWizardData(requestedIterationId(params)),
    getSprintWizardQuestionPool(),
    getDraftFromParams(params, "sprint"),
  ]);
  if (!opened.ok) return <DraftOpenError message={opened.message} />;
  if (!result.ok) {
    return (
      <MessageCard>
        <StatusMessage variant="error">{result.message}</StatusMessage>
      </MessageCard>
    );
  }
  return (
    <SprintWizardScreen
      iteration={result.data.iteration}
      sprints={result.data.sprints}
      // Without the bank, types ask only questions picked with "Soru seç"; the Formlar step says so.
      questionPool={pool.ok ? pool.data : []}
      questionPoolError={pool.ok ? null : pool.message}
      draft={opened.draft}
    />
  );
}

async function WizardContent({ choice }: { choice: CreateChoice }) {
  const result = await getPeriodFormOptions();

  if (!result.ok) {
    return (
      <MessageCard>
        <StatusMessage variant="error">
          {result.message}
        </StatusMessage>
      </MessageCard>
    );
  }

  const { sprints, teams } = result.data;
  if (sprints.length === 0 || teams.length === 0) {
    return (
      <MessageCard>
        <p className="text-sm text-muted-foreground">
          Değerlendirme oluşturmak için önce Program İzleme’de sprint ve ekip tanımlanmalı.
        </p>
      </MessageCard>
    );
  }

  return (
    <PeriodCreateWizard
      sprints={sprints}
      teams={teams}
      initialSource={initialSourceForChoice(choice)}
    />
  );
}

/** Same width and heading as the wizard card, so the page does not jump between states. */
function MessageCard({ children }: { children: React.ReactNode }) {
  return (
    <Card className="mx-auto w-full max-w-4xl">
      <CardHeader>
        <CardTitle as="h1">Değerlendirme Oluştur</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}
