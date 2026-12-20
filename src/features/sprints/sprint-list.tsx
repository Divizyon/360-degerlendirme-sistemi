// "Sprintler" page body (050): program period picker, "Sprint oluştur" and the
// chosen period's sprints. Server-rendered; only the picker is a client part.
import Link from "next/link";
import { Pencil, Plus, Repeat, Users } from "lucide-react";
import { cn } from "cn";

import { PageHeader } from "@/components/ui-kit/page-header";
import { PeriodSelect } from "@/components/ui-kit/period-select";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDayRange } from "@/features/period/period-overview";

import { SPRINT_TIME_STATUS_LABELS, type SprintsPageData, type SprintTimeStatus } from "./load-sprints";
import { SMALL_TOUCH_TARGET } from "./touch-target";
import { editSprintHref, newSprintHref, sprintListHref, sprintParticipantsHref } from "./paths";

export const SPRINTS_PAGE_TITLE = "Sprintler";
export const SPRINTS_PAGE_DESCRIPTION = "Program dönemindeki sprintleri listeler; yeni sprint buradan eklenir.";

const STATUS_BADGE: Record<SprintTimeStatus, NonNullable<BadgeProps["variant"]>> = {
  upcoming: "info",
  running: "success",
  finished: "neutral",
};

export function SprintList({ iterations, selectedIteration, sprints, canCreate, canEdit = false }: SprintsPageData) {
  const selectedId = selectedIteration?.id ?? null;
  return (
    <>
      <PageHeader
        title={SPRINTS_PAGE_TITLE}
        description={SPRINTS_PAGE_DESCRIPTION}
        actions={
          <>
            {iterations.length > 0 ? (
              <PeriodSelect
                label="Program dönemi"
                selectedId={selectedId === null ? null : String(selectedId)}
                options={iterations.map((iteration) => ({
                  id: String(iteration.id),
                  label: iteration.name,
                  description: formatDayRange(iteration.startsOn, iteration.endsOn),
                  href: sprintListHref(iteration.id),
                }))}
              />
            ) : null}
            {canCreate && selectedIteration ? (
              <Link href={newSprintHref(selectedIteration.id)} className={buttonVariants()}>
                <Plus aria-hidden="true" />
                Sprint oluştur
              </Link>
            ) : null}
          </>
        }
      />

      {!selectedIteration ? (
        <EmptyState
          icon={<Repeat />}
          title="Henüz program dönemi yok."
          description="Sprint eklemek için önce Dönemler sayfasından bir program dönemi oluşturun."
        />
      ) : sprints.length === 0 ? (
        <EmptyState
          icon={<Repeat />}
          title="Bu dönemde henüz sprint yok."
          description={`${selectedIteration.name} için eklenen sprintler burada listelenir.`}
        />
      ) : (
        <section aria-labelledby="sprint-list-title" className="flex flex-col gap-3">
          <h2 id="sprint-list-title" className="sr-only">
            {selectedIteration.name} sprintleri
          </h2>
          <ul className="flex flex-col gap-3">
            {sprints.map((sprint) => (
              <li
                key={sprint.id}
                className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-5"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <h3 className="truncate">{sprint.displayName}</h3>
                  <p className="text-sm text-[var(--text-secondary)] tabular-nums">
                    {formatDayRange(sprint.startsOn, sprint.endsOn)}
                  </p>
                </div>
                <p className="text-sm tabular-nums">
                  <span className="font-semibold">{sprint.evaluationCount}</span> değerlendirme
                </p>
                <Badge variant={STATUS_BADGE[sprint.status]}>{SPRINT_TIME_STATUS_LABELS[sprint.status]}</Badge>
                {/* 050 EK 1: participants (the sprint's squad) and editing. */}
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={sprintParticipantsHref(sprint.id)}
                    aria-label={`${sprint.displayName}: katılımcılar (${sprint.participantCount})`}
                    className={cn(buttonVariants({ variant: "ghost", size: "sm" }), SMALL_TOUCH_TARGET)}
                  >
                    <Users aria-hidden="true" />
                    Katılımcılar ({sprint.participantCount})
                  </Link>
                  {canEdit ? (
                    <Link
                      href={editSprintHref(sprint.id)}
                      aria-label={`${sprint.displayName}: düzenle`}
                      className={cn(buttonVariants({ variant: "secondary", size: "sm" }), SMALL_TOUCH_TARGET)}
                    >
                      <Pencil aria-hidden="true" />
                      Düzenle
                    </Link>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
