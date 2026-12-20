import type { Metadata } from "next";
import { Suspense } from "react";

import { PageHeader } from "@/components/ui-kit/page-header";
import { StatusMessage } from "@/components/ui/status-message";
import { getSprintsPage } from "@/features/sprints/data";
import { parseIterationParam, SPRINT_ITERATION_PARAM } from "@/features/sprints/paths";
import { SPRINTS_PAGE_DESCRIPTION, SPRINTS_PAGE_TITLE, SprintList } from "@/features/sprints/sprint-list";

export const metadata: Metadata = {
  title: SPRINTS_PAGE_TITLE,
};

export default function SprintsPage({ searchParams }: PageProps<"/sprintler">) {
  return (
    <div className="flex flex-col gap-6">
      {/* The chosen program period, session and data are read per request, so with
          cacheComponents they stream in behind Suspense. */}
      <Suspense
        fallback={
          <>
            <PageHeader title={SPRINTS_PAGE_TITLE} description={SPRINTS_PAGE_DESCRIPTION} />
            <p role="status" className="text-sm text-muted-foreground">
              Yükleniyor…
            </p>
          </>
        }
      >
        <SprintsSection searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function SprintsSection({ searchParams }: { searchParams: PageProps<"/sprintler">["searchParams"] }) {
  const params = await searchParams;
  const result = await getSprintsPage(parseIterationParam(params[SPRINT_ITERATION_PARAM]));
  if (!result.ok) {
    return (
      <>
        <PageHeader title={SPRINTS_PAGE_TITLE} description={SPRINTS_PAGE_DESCRIPTION} />
        <StatusMessage variant="error">{result.message}</StatusMessage>
      </>
    );
  }
  return <SprintList {...result.data} />;
}
