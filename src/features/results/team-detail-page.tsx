// Server side of the team detail page (/genel-bakis/<ekip> and /ilerleme/ekip/<ekip>).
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
import { findTeamDetail, parseTeamDetailTab, type TeamDetailSection } from "./team-detail";
import { TeamDetailView } from "./team-detail-view";

type TeamDetailPageProps = {
  params: Promise<{ teamId: string }>;
  searchParams: Promise<{ donem?: string | string[]; sekme?: string | string[] }>;
  section: TeamDetailSection;
};

/**
 * Team detail content, shared by /genel-bakis/<ekip> (team cards) and /ilerleme/ekip/<ekip>
 * (Değerlendirme takibi team rows, Efe 21 Ara). Only the address, the back link and which
 * evaluations are counted differ: Değerlendirme takibi counts sprint evaluations only, like its
 * team rows.
 */
export function TeamDetailPage({ params, searchParams, section }: TeamDetailPageProps) {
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
        <TeamDetailContent params={params} searchParams={searchParams} section={section} />
      </Suspense>
    </div>
  );
}

async function TeamDetailContent({ params, searchParams, section }: TeamDetailPageProps) {
  const [{ teamId }, query] = await Promise.all([params, searchParams]);
  const requestedPeriodId = Array.isArray(query.donem) ? query.donem[0] : query.donem;

  // Same program-team-only loader as /genel-bakis and /ilerleme (role check + audit inside).
  // 049 (EK 1): `?donem=` is a program period (iteration); its evaluations are summed.
  const result = await getIterationCompletion(
    requestedPeriodId,
    section === "ilerleme" ? { onlySprintPeriods: true } : undefined,
  );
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
      actions={actions}
      squadRoles={squadRoles}
      raterTasks={raterTasks}
      section={section}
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
