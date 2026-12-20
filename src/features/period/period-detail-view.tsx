// Period management page (/donemler/[periodId], prototype "Sprinti yönet"):
// one squad's period in one sprint. Back link to the iteration and sprint,
// squad name with code, sprint, iteration, dates and status, the main actions,
// then underlined tabs as links (`?sekme=`).
// Server component; the buttons are the existing client components.
import type * as React from "react";
import Link from "next/link";
import { ArrowLeft, CalendarPlus, ClipboardList, Lock, Trash2, Users } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui-kit/page-header";
import { SectionCard } from "@/components/ui-kit/section-card";
import { cn } from "cn";

import { isClosablePeriod } from "./close-period";
import { ClosePeriodButton } from "./close-period-button";
import { countDeletionImpact, needsStrongDeleteConfirmation } from "./delete-period-impact";
import { DeletePeriodNavigateButton } from "./delete-period-navigate-button";
import { DetailTabs } from "./detail-tabs";
import { EvaluationTypeList } from "./evaluation-type-row";
import {
  evaluationTypeHref,
  relationPartnerNames,
  summarizeEvaluationTypes,
} from "./evaluation-types";
import { ExtendPeriodButton } from "./extend-period-button";
import { inventoryAnswersHref } from "./inventory-answers";
import {
  completionByPerson,
  countByRelation,
  periodBackLink,
  periodDetailHeading,
  periodDetailPath,
  periodDetailSubtitle,
  periodDetailTitle,
  periodDurationLabel,
  periodSprintLabel,
  totalProgress,
  type PeriodDetailTab,
} from "./period-detail";
import type { PeriodDetailData } from "./period-detail-data";
import { PeriodRulesCard } from "./period-rules-card";
import type { PeriodListStatus } from "./period-status";
import { periodStatusPill } from "./period-status-pill";
import { isInventorySource } from "./schemas";

const RESULT_STATUSES = new Set(["closed", "approved", "published"]);

const BACK_LINK_CLASS =
  "inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]";

export type PeriodDetailViewProps = PeriodDetailData & {
  tab: PeriodDetailTab;
  /** Bulk reminder button (results feature), given by the page for an active period. */
  reminderButton?: React.ReactNode;
  /** Question count for the "Formlar" tab; null when it could not be read or the tab is not open. */
  questionCount?: number | null;
};

export function PeriodDetailView({
  period,
  assignments,
  canUpdatePeriods,
  canDeletePeriods = false,
  tab,
  reminderButton,
  questionCount = null,
}: PeriodDetailViewProps) {
  // "Sprint 3 · Mobil": names the period in the dialogs of the action buttons.
  const title = periodDetailTitle(period);
  const subtitle = periodDetailSubtitle(period);
  const back = periodBackLink(period);

  return (
    <>
      <Link href={back.href} className={BACK_LINK_CLASS}>
        <ArrowLeft aria-hidden="true" className="size-4" />
        {back.label}
      </Link>
      <PageHeader
        title={<span className="font-extrabold">{periodDetailHeading(period)}</span>}
        description={
          <span className="inline-flex flex-wrap items-center gap-2.5">
            {subtitle && <span className="tabular-nums">{subtitle}</span>}
            <PeriodStatusPillView status={period.status} />
          </span>
        }
        actions={
          <PeriodDetailActions
            period={period}
            title={title}
            canUpdatePeriods={canUpdatePeriods}
            canDeletePeriods={canDeletePeriods}
            backHref={back.href}
            assignments={assignments}
            reminderButton={reminderButton}
          />
        }
      />

      <DetailTabs basePath={periodDetailPath(period.id)} current={tab} label="Dönem bölümleri" />

      {tab === "degerlendirmeler" && (
        <EvaluationsTab period={period} assignments={assignments} />
      )}
      {tab === "atamalar" && <AssignmentsTab period={period} assignments={assignments} />}
      {tab === "formlar" && <FormsTab periodId={period.id} questionCount={questionCount} />}
      {tab === "tamamlanma" && <CompletionTab period={period} assignments={assignments} />}
      {tab === "kurallar" && <PeriodRulesCard />}
    </>
  );
}

/**
 * Header status pill (prototype): light pill on the dark theme (inverse
 * colours), lock icon on the left, page-specific wording (period-status-pill.ts).
 */
function PeriodStatusPillView({ status }: { status: PeriodListStatus }) {
  const pill = periodStatusPill(status);
  const Icon = pill.icon;
  return (
    <span
      data-slot="period-status-pill"
      className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-inverse)] px-3 py-1 text-xs font-semibold text-[var(--text-on-inverse)]"
    >
      <Icon aria-hidden="true" className="size-3.5" />
      {pill.label}
    </span>
  );
}

function PeriodDetailActions({
  period,
  title,
  canUpdatePeriods,
  canDeletePeriods,
  backHref,
  assignments,
  reminderButton,
}: {
  period: PeriodDetailData["period"];
  title: string;
  canUpdatePeriods: boolean;
  canDeletePeriods: boolean;
  /** The iteration's period list: where to go after "Sil". */
  backHref: string;
  /** For the counts of the strong delete confirmation. */
  assignments: PeriodDetailData["assignments"];
  reminderButton?: React.ReactNode;
}) {
  const base = periodDetailPath(period.id);
  const outline = buttonVariants({ variant: "outline" });

  return (
    <>
      {/* 048 (+ EK 1, local prototype): delete a wrongly created period in any
          status; one that has started needs the strong confirmation. */}
      {canDeletePeriods && (
        <DeletePeriodNavigateButton
          periodId={period.id}
          periodName={`${title} dönemi`}
          periodNameAccusative={`${title} dönemini`}
          trigger={{ label: "Sil", icon: <Trash2 aria-hidden="true" />, variant: "outline" }}
          triggerClassName="h-[var(--button-height)] px-5 text-base"
          afterDelete={{ href: backHref }}
          strongConfirm={
            needsStrongDeleteConfirmation(period.status)
              ? { name: periodDetailHeading(period), impact: countDeletionImpact(assignments) }
              : undefined
          }
        />
      )}
      {period.status === "draft" && period.source !== "peer_import" && (
        <Link href={`${base}/duzenle`} className={outline}>
          Düzenle
        </Link>
      )}
      {period.status === "draft" && (
        // The period is opened from its questions page (StartPeriodButton checks blockers there).
        <Link
          href={`${base}/sorular`}
          className={buttonVariants()}
          aria-label="Yayımla (sorular sayfasında)"
        >
          Yayımla
        </Link>
      )}
      {period.status === "active" && reminderButton}
      {canUpdatePeriods && period.status === "active" && (
        <ExtendPeriodButton
          periodId={period.id}
          periodName={`${title} dönemi`}
          periodNameGenitive={`${title} döneminin`}
          currentEndsAt={period.endsAt}
          originalEndsAt={period.originalEndsAt}
          trigger={{ label: "Süreyi uzat", icon: <CalendarPlus aria-hidden="true" />, variant: "outline" }}
        />
      )}
      {canUpdatePeriods && isClosablePeriod(period) && (
        <ClosePeriodButton
          periodId={period.id}
          periodNameAccusative={`${title} dönemini`}
          isClosable
          source={period.source}
          // Prototype wording for an open period; a draft import keeps "Dönemi kapat".
          trigger={
            period.status === "active"
              ? { label: "Doldurmayı kapat", icon: <Lock aria-hidden="true" />, variant: "secondary" }
              : undefined
          }
        />
      )}
      {RESULT_STATUSES.has(period.status) && (
        <Link href={`${base}/sonuclar`} className={buttonVariants()}>
          Sonuçlar
        </Link>
      )}
    </>
  );
}

type Assignments = PeriodDetailData["assignments"];

function EvaluationsTab({
  period,
  assignments,
}: {
  period: PeriodDetailData["period"];
  assignments: Assignments;
}) {
  const summary = summarizeEvaluationTypes(assignments);
  const total = totalProgress(assignments);
  const leads = relationPartnerNames(assignments, "lead");
  const technicalLeads = relationPartnerNames(assignments, "technical");
  const mentors = relationPartnerNames(assignments, "mentor");
  // Lead and technical lead lines only when the period has such tasks (025 EK 3).
  const info: { label: string; value: string }[] = [
    { label: "Sprint", value: periodSprintLabel(period) },
    { label: "Süre", value: periodDurationLabel(period.startsAt, period.endsAt) || "—" },
    { label: "Katılımcı", value: String(summary.participantCount) },
    ...(leads.length > 0 ? [{ label: "Lead", value: leads.join(", ") }] : []),
    ...(technicalLeads.length > 0 ? [{ label: "Teknik liderlik", value: technicalLeads.join(", ") }] : []),
    { label: "Mentor", value: mentors.length > 0 ? mentors.join(", ") : "—" },
    { label: "Toplam değerlendirme", value: String(total.assigned) },
  ];

  return (
    <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
      <SectionCard as="h2" title="Bu sprintin değerlendirmeleri">
        {summary.rows.length === 0 ? (
          <EmptyState
            icon={<ClipboardList aria-hidden="true" />}
            titleAs="h3"
            title="Henüz atama yok"
            description="Atamalar oluşturulunca değerlendirme türleri burada görünür."
          />
        ) : (
          <EvaluationTypeList
            rows={summary.rows}
            hrefFor={(key) => evaluationTypeHref(period.id, key)}
          />
        )}
      </SectionCard>

      <SectionCard as="h2" title="Sprint bilgisi">
        <dl className="flex flex-col divide-y divide-[var(--border-default)] text-sm">
          {info.map((item) => (
            <div key={item.label} className="flex items-baseline justify-between gap-4 py-2.5">
              <dt className="shrink-0 text-[var(--text-secondary)]">{item.label}</dt>
              <dd className="text-right font-semibold tabular-nums">{item.value}</dd>
            </div>
          ))}
        </dl>
      </SectionCard>
    </div>
  );
}

function AssignmentsTab({
  period,
  assignments,
}: {
  period: PeriodDetailData["period"];
  assignments: Assignments;
}) {
  const relations = countByRelation(assignments);
  const inventory = isInventorySource(period.source);
  const href = inventory ? inventoryAnswersHref(period.id) : `${periodDetailPath(period.id)}/atamalar`;

  return (
    <SectionCard
      as="h2"
      title="Atamalar"
      description={`Bu dönemde ${assignments.length} etkin atama var.`}
      action={
        <Link href={href} className={buttonVariants({ variant: "outline", size: "sm" })}>
          {inventory ? "Cevapları görüntüle" : "Atamaları yönet"}
        </Link>
      }
    >
      {relations.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm">
          {relations.map((row) => (
            <li key={row.raterType} className="flex justify-between gap-3">
              <span>{row.label}</span>
              <span className="tabular-nums">{row.assigned}</span>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

function FormsTab({ periodId, questionCount }: { periodId: string; questionCount: number | null }) {
  return (
    <SectionCard
      as="h2"
      title="Formlar"
      description={
        questionCount === null
          ? "Soru sayısı okunamadı."
          : `Bu dönemin formunda ${questionCount} soru var.`
      }
      action={
        <Link
          href={`${periodDetailPath(periodId)}/sorular`}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          Soruları görüntüle
        </Link>
      }
    />
  );
}

function CompletionTab({
  period,
  assignments,
}: {
  period: PeriodDetailData["period"];
  assignments: Assignments;
}) {
  const people = completionByPerson(assignments);
  if (people.length === 0) {
    return (
      <EmptyState
        icon={<Users aria-hidden="true" />}
        title="Henüz atama yok"
        description="Atamalar oluşturulunca kişi başına tamamlanma burada görünür."
        action={
          <Link href={`${periodDetailPath(period.id)}/atamalar`} className={buttonVariants({ variant: "outline" })}>
            Atamalara git
          </Link>
        }
      />
    );
  }

  return (
    <SectionCard
      as="h2"
      title="Kişi başına tamamlanma"
      description="Formu dolduracak kişiler; eksiği olanlar önce."
    >
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--border-default)] text-left text-[var(--text-secondary)]">
              <th scope="col" className="py-2 pr-4 font-medium">Kişi</th>
              <th scope="col" className="py-2 pr-4 text-right font-medium">Tamamlanan</th>
              <th scope="col" className="py-2 text-right font-medium">Eksik</th>
            </tr>
          </thead>
          <tbody>
            {people.map((person) => (
              <tr key={person.raterId} className="border-b border-[var(--border-default)]">
                <th scope="row" className="py-2 pr-4 text-left font-normal">{person.name}</th>
                <td className="py-2 pr-4 text-right tabular-nums">
                  {person.completed}/{person.assigned}
                </td>
                <td
                  className={cn(
                    "py-2 text-right tabular-nums",
                    person.missing > 0 && "font-semibold text-[var(--status-error-fg)]",
                  )}
                >
                  {person.missing}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </SectionCard>
  );
}
