import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { StatusMessage } from "@/components/ui/status-message";
import { getSprintParticipants } from "@/features/sprints/data";
import { parseSprintIdSegment, SPRINT_LIST_PATH } from "@/features/sprints/paths";
import { SprintParticipantsView } from "@/features/sprints/sprint-participants-view";

export const metadata: Metadata = {
  title: "Sprint katılımcıları",
};

export default function SprintParticipantsPage({ params }: PageProps<"/sprintler/[sprintId]/katilimcilar">) {
  return (
    <div className="flex w-full max-w-5xl flex-col gap-6">
      {/* Session, permission and the people are read per request (cacheComponents). */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        }
      >
        <SprintParticipantsContent params={params} />
      </Suspense>
    </div>
  );
}

async function SprintParticipantsContent({
  params,
}: {
  params: PageProps<"/sprintler/[sprintId]/katilimcilar">["params"];
}) {
  const sprintId = parseSprintIdSegment((await params).sprintId);
  if (sprintId === null) notFound();

  const result = await getSprintParticipants(sprintId);
  if (!result.ok) {
    return (
      <>
        <StatusMessage variant="error">{result.message}</StatusMessage>
        <Link href={SPRINT_LIST_PATH} className="w-fit text-sm font-medium underline">
          Sprintlere dön
        </Link>
      </>
    );
  }
  if (result.data === null) notFound();
  return <SprintParticipantsView {...result.data} />;
}
