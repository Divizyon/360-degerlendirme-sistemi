// Sprint page (/donemler/sprint/[sprintId], 038 EK 2): back link to the
// program period, the sprint heading with its dates, scope and status, then the
// squad cards that used to be on /donemler. Server component.
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { PageHeader } from "@/components/ui-kit/page-header";

import { periodListHref } from "./period-list-filters";
import { SprintSquadCards } from "./period-list";
import { OverviewStatusPill } from "./period-overview-table-view";
import { sprintPageSubtitle } from "./sprint-page";
import type { SprintPageData } from "./sprint-page-data";

const BACK_LINK_CLASS =
  "inline-flex w-fit items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]";

export function SprintPageView({
  sprint,
  iteration,
  row,
  cards,
  canManage,
  canDeletePeriods = false,
  deleteImpactByPeriodId = {},
}: SprintPageData) {
  const subtitle = sprintPageSubtitle(iteration?.name ?? null, row);

  return (
    <>
      <Link href={periodListHref({ iterationId: iteration?.id })} className={BACK_LINK_CLASS}>
        <ArrowLeft aria-hidden="true" className="size-4" />
        Değerlendirme dönemleri
      </Link>
      <PageHeader
        title={sprint.name}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            {subtitle && <span className="tabular-nums">{subtitle}</span>}
            {row && <OverviewStatusPill status={row.status} />}
          </span>
        }
      />
      <SprintSquadCards
        cards={cards}
        canManage={canManage}
        canDelete={canDeletePeriods}
        deleteImpactByPeriodId={deleteImpactByPeriodId}
      />
    </>
  );
}
