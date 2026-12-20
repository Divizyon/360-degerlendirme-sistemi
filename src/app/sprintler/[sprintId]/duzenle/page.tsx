import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { getSprintEdit } from "@/features/sprints/data";
import { parseSprintIdSegment, SPRINT_LIST_PATH } from "@/features/sprints/paths";
import { SprintForm } from "@/features/sprints/sprint-form";

export const metadata: Metadata = {
  title: "Sprint düzenle",
};

export default function EditSprintPage({ params }: PageProps<"/sprintler/[sprintId]/duzenle">) {
  return (
    <div className="w-full">
      {/* Session, permission and the sprint are read per request (cacheComponents). */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        }
      >
        <EditSprintContent params={params} />
      </Suspense>
    </div>
  );
}

async function EditSprintContent({ params }: { params: PageProps<"/sprintler/[sprintId]/duzenle">["params"] }) {
  const sprintId = parseSprintIdSegment((await params).sprintId);
  if (sprintId === null) notFound();

  const result = await getSprintEdit(sprintId);
  if (!result.ok) {
    return (
      <Card className="w-full max-w-3xl">
        <CardContent className="flex flex-col gap-3">
          <StatusMessage variant="error">{result.message}</StatusMessage>
          <Link href={SPRINT_LIST_PATH} className="w-fit text-sm font-medium underline">
            Sprintlere dön
          </Link>
        </CardContent>
      </Card>
    );
  }
  if (result.data === null) notFound();

  const { sprint, iteration, otherSprints } = result.data;
  // The action checks session, permission and the rules again (and RLS after it).
  return (
    <SprintForm
      iteration={iteration}
      sprints={otherSprints}
      sprint={{ id: sprint.id, name: sprint.name, startsOn: sprint.startsOn, endsOn: sprint.endsOn }}
    />
  );
}
