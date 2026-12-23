// Server side of the team detail page (/ilerleme/ekip/<ekip>).
import "server-only";

import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";

import { getIterationCompletion } from "./get-overall-completion";
import { getRaterTasks } from "./rater-tasks-data";
import { SendBulkReminderButton } from "./send-bulk-reminder-button";
import { getSquadRoles } from "./squad-roles-data";
import { assignmentPersonRole } from "./team-assignments";
import { findTeamDetail, parseTeamDetailTab } from "./team-detail";
import { TeamDetailView } from "./team-detail-view";

type TeamDetailPageProps = {
  params: Promise<{ teamId: string }>;
  searchParams: Promise<{ donem?: string | string[]; sprint?: string | string[]; sekme?: string | string[] }>;
};

/**
 * One team's detail (Efe, 21 Ara: one page, opened from the Genel bakış team cards and the
 * Değerlendirme takibi team rows). Sprint evaluations only, like the Değerlendirme takibi rows.
 */
export function TeamDetailPage({ params, searchParams }: TeamDetailPageProps) {
  return (
    <div className="w-full">
      {/* Per-request data (session + database) streams inside Suspense under cacheComponents. */}
      <Suspense
        fallback={
          <MessageCard>
            <p role="status" className="text-sm text-muted-foreground">
              Yükleniyor…
            </p>
          </MessageCard>
        }
      >
        <TeamDetailContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function TeamDetailContent({ params, searchParams }: TeamDetailPageProps) {
  const [{ teamId }, query] = await Promise.all([params, searchParams]);
  const requestedPeriodId = Array.isArray(query.donem) ? query.donem[0] : query.donem;
  const requestedSprintId = Array.isArray(query.sprint) ? query.sprint[0] : query.sprint;

  // Same program-team-only loader as /ilerleme (role check + audit inside).
  // 049 (EK 1): `?donem=` is a program period (iteration); its evaluations are summed.
  const result = await getIterationCompletion(requestedPeriodId, {
    onlySprintPeriods: true,
    // Links without a sprint keep showing the whole program period.
    ...(requestedSprintId ? { sprintSelect: { requestedId: requestedSprintId } } : {}),
  });
  if (!result.ok) {
    return (
      <MessageCard>
        <StatusMessage variant="error">{result.message}</StatusMessage>
      </MessageCard>
    );
  }

  const detail = findTeamDetail(result.data, teamId);
  if (!detail) notFound();

  // 049: reminders go to the open evaluations of the program period.
  const activePeriodIds = result.data.scope?.activePeriodIds ?? [];
  const isActive = activePeriodIds.length > 0;
  // Rev41: participants' squad roles (local data only; empty when the column is missing).
  const participantIds = (detail.group?.participants ?? [])
    .filter((person) => assignmentPersonRole(person) === "participant")
    .map((person) => person.userId);
  // Rev43: whom each participant evaluates (task status only), for the person detail.
  const raterTasks = await getRaterTasks(result.data.scope?.periodIds ?? [], participantIds);
  const rateeIds = Object.values(raterTasks).flatMap((tasks) => tasks.map((task) => task.rateeId));
  const squadRoles = await getSquadRoles([...new Set([...participantIds, ...rateeIds])]);

  const actions = isActive ? (
    <>
      <div className="flex flex-wrap items-center justify-end gap-2.5">
        {/* Rev47: only this team; the server picks the people from the team key. */}
        <SendBulkReminderButton
          periodId={activePeriodIds}
          label="Eksiklere hatırlat"
          ariaLabel={`Eksiklere hatırlat: ${detail.team.teamName} ekibinde bekleyen görevi olanlara`}
          team={{ key: detail.teamKey, name: detail.team.teamName }}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        Hatırlatma yalnız {detail.team.teamName} ekibinde bekleyen görevi olanlara gider.
      </p>
    </>
  ) : null;

  return (
    <TeamDetailView
      detail={detail}
      initialTab={parseTeamDetailTab(query.sekme)}
      daysLeft={result.data.activity?.daysLeft ?? null}
      today={result.data.activity?.lastSevenDays.at(-1)?.date ?? null}
      actions={actions}
      squadRoles={squadRoles}
      raterTasks={raterTasks}
    />
  );
}

function MessageCard({ children }: { children: React.ReactNode }) {
  return (
    <Card className="w-full">
      <CardContent>{children}</CardContent>
    </Card>
  );
}
