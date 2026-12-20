import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { getSprintsPage } from "@/features/sprints/data";
import { parseIterationParam, SPRINT_ITERATION_PARAM, sprintListHref } from "@/features/sprints/paths";
import { SPRINT_MESSAGES } from "@/features/sprints/schemas";
import { SprintForm } from "@/features/sprints/sprint-form";

export const metadata: Metadata = {
  title: "Sprint oluştur",
};

export default function NewSprintPage({ searchParams }: PageProps<"/sprintler/yeni">) {
  return (
    <div className="w-full">
      {/* Session, permission and the program period are read per request (cacheComponents). */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        }
      >
        <NewSprintContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function NewSprintContent({ searchParams }: { searchParams: PageProps<"/sprintler/yeni">["searchParams"] }) {
  const params = await searchParams;
  const requestedId = parseIterationParam(params[SPRINT_ITERATION_PARAM]);
  const result = await getSprintsPage(requestedId);

  let message: string | null = null;
  if (!result.ok) message = result.message;
  else if (!result.data.canCreate) message = SPRINT_MESSAGES.forbidden;
  else if (!result.data.selectedIteration) message = SPRINT_MESSAGES.iterationRequired;

  if (message !== null || !result.ok || !result.data.selectedIteration) {
    return (
      <Card className="w-full max-w-3xl">
        <CardContent className="flex flex-col gap-3">
          <StatusMessage variant="error">{message ?? SPRINT_MESSAGES.unexpected}</StatusMessage>
          <Link href={sprintListHref(requestedId ?? null)} className="w-fit text-sm font-medium underline">
            Sprintlere dön
          </Link>
        </CardContent>
      </Card>
    );
  }

  const { selectedIteration, sprints } = result.data;
  // The action checks session, permission and these rules again when the form is sent (and RLS after it).
  return (
    <SprintForm
      iteration={{
        id: selectedIteration.id,
        name: selectedIteration.name,
        startsOn: selectedIteration.startsOn,
        endsOn: selectedIteration.endsOn,
      }}
      sprints={sprints.map(({ id, name, startsOn, endsOn }) => ({ id, name, startsOn, endsOn }))}
    />
  );
}
