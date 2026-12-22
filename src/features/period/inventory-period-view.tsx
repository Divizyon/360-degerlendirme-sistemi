// Detail page of a program-wide inventory period ("Program geneli • Başlangıç
// Envanteri"): back link, title, status pill with one action, four stat cards
// and the "Envanter kaydı" card. Squad periods keep PeriodDetailView.

import type * as React from "react";
import Link from "next/link";
import { ArrowLeft, ExternalLink, Lock } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/ui-kit/page-header";
import { SectionCard } from "@/components/ui-kit/section-card";
import { cn } from "cn";

import { ClosePeriodButton } from "./close-period-button";
import {
  INVENTORY_BACK_LABEL,
  INVENTORY_RECORD_TEXT,
  inventoryBackHref,
  inventoryFormVersion,
  inventoryPeriodAction,
  inventoryPeriodSubtitle,
  inventoryPeriodTitle,
  inventoryRecordsHref,
  splitIstanbulDateTime,
} from "./inventory-period";
import { getPeriodListStatusMeta, type PeriodListStatus } from "./period-status";
import type { InventorySource } from "./schemas";

export type InventoryPeriodViewProps = {
  period: {
    id: string;
    source: InventorySource;
    status: PeriodListStatus;
    startsAt: string;
    endsAt: string;
    iteration: { id: number; name: string } | null;
  };
  /** "Kapsam": distinct participants (inventoryScopeCount). */
  participantCount: number;
  hasQuestionSet: boolean;
  canUpdatePeriods: boolean;
  /**
   * "Yayından kaldır" button from the results feature, rendered by the page
   * (features do not import each other's components). Shown for a published
   * period when the user may update periods.
   */
  unpublishButton?: React.ReactNode;
};

const BACK_LINK_CLASS =
  "inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]";

export function InventoryPeriodView({
  period,
  participantCount,
  hasQuestionSet,
  canUpdatePeriods,
  unpublishButton,
}: InventoryPeriodViewProps) {
  const title = inventoryPeriodTitle(period.source);
  const starts = splitIstanbulDateTime(period.startsAt);
  const ends = splitIstanbulDateTime(period.endsAt);
  const version = inventoryFormVersion(hasQuestionSet, period.iteration?.name ?? null);

  return (
    <>
      <Link href={inventoryBackHref(period.iteration?.id ?? null)} className={BACK_LINK_CLASS}>
        <ArrowLeft aria-hidden="true" className="size-4" />
        {INVENTORY_BACK_LABEL}
      </Link>

      <PageHeader
        title={<span className="font-extrabold">{title}</span>}
        description={inventoryPeriodSubtitle(period.source)}
        actions={
          <>
            <StatusPill status={period.status} />
            <InventoryAction
              period={period}
              title={title}
              canUpdatePeriods={canUpdatePeriods}
              unpublishButton={unpublishButton}
            />
          </>
        }
      />

      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Başlangıç" value={starts.date} caption={starts.time} />
        <StatCard label="Bitiş" value={ends.date} caption={ends.time} />
        <StatCard label="Kapsam" value={String(participantCount)} caption="program katılımcısı" />
        <StatCard label="Form sürümü" value={version.value} caption={version.caption} />
      </dl>

      <SectionCard
        as="h2"
        title="Envanter kaydı"
        description={INVENTORY_RECORD_TEXT}
        action={
          <Link href={inventoryRecordsHref(period.id)} className={buttonVariants({ variant: "outline" })}>
            <ExternalLink aria-hidden="true" />
            Envanter kayıtlarını aç
          </Link>
        }
      />
    </>
  );
}

/** Filled pill with the shared status label and colour (status-labels.ts). */
function StatusPill({ status }: { status: PeriodListStatus }) {
  const meta = getPeriodListStatusMeta(status);
  return (
    <Badge
      variant={meta.variant}
      data-slot="inventory-status-pill"
      className={cn("h-8 rounded-full px-3 text-sm", meta.className)}
    >
      {meta.label}
    </Badge>
  );
}

function InventoryAction({
  period,
  title,
  canUpdatePeriods,
  unpublishButton,
}: {
  period: InventoryPeriodViewProps["period"];
  title: string;
  canUpdatePeriods: boolean;
  unpublishButton?: React.ReactNode;
}) {
  const action = inventoryPeriodAction(period.id, period.status, canUpdatePeriods);
  if (action === null) return null;
  switch (action.kind) {
    case "edit":
      return (
        <Link href={action.href} className={buttonVariants({ variant: "outline" })}>
          {action.label}
        </Link>
      );
    case "results":
      return (
        <Link href={action.href} className={buttonVariants()}>
          {action.label}
        </Link>
      );
    case "close":
      return (
        <ClosePeriodButton
          periodId={period.id}
          periodNameAccusative={`${title} dönemini`}
          isClosable
          source={period.source}
          trigger={{ label: "Doldurmayı kapat", icon: <Lock aria-hidden="true" />, variant: "secondary" }}
        />
      );
    case "unpublish":
      return unpublishButton ?? null;
  }
}

function StatCard({ label, value, caption }: { label: string; value: string; caption: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-5">
      <dt className="text-xs font-semibold text-[var(--text-secondary)]">{label}</dt>
      <dd className="flex flex-col gap-0.5">
        <span className="text-2xl font-extrabold tabular-nums text-[var(--accent-text)]">{value}</span>
        <span className="text-sm text-[var(--text-secondary)]">{caption}</span>
      </dd>
    </div>
  );
}
