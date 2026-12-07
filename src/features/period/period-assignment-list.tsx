// Assignment list for a period (US 1.3.1 AC7).
// Server Component: relation filter uses plain links so it works without JS
// and stays bookmarkable. Only the generate button is a Client Component.

import Link from "next/link";

import { Badge, type BadgeProps } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { RATER_TYPE_LABELS, RATER_TYPES, type RaterType } from "@/lib/rater-types";
import { getPeriodStatusMeta } from "@/lib/status-labels";
import { SYSTEM_MESSAGES } from "@/lib/system-messages";

import { AddAssignmentForm } from "./add-assignment-form";
import { GenerateAssignmentsButton } from "./generate-assignments-button";
import type {
  DbAssignmentStatus,
  PeriodAssignmentItem,
  PeriodAssignmentsPageData,
} from "./load-period-assignments";
import { PERIOD_LIST_PATH } from "./period-list-filters";
import { RemoveAssignmentButton } from "./remove-assignment-button";

type BadgeVariant = NonNullable<BadgeProps["variant"]>;

const ASSIGNMENT_STATUS_META: Record<
  DbAssignmentStatus,
  { label: string; variant: BadgeVariant }
> = {
  pending: { label: "Atandı", variant: "neutral" },
  draft: { label: "Taslak", variant: "warning" },
  completed: { label: "Gönderildi", variant: "success" },
  not_completed: { label: "Tamamlanmadı", variant: "error" },
};

export function PeriodAssignmentList({
  period,
  canGenerate,
  canAdd,
  canRemove,
  people,
  programTeamPeople,
  selectedRelation,
  totalCount,
  countsByRelation,
  assignments,
}: PeriodAssignmentsPageData) {
  const periodStatusMeta = getPeriodStatusMeta(period.displayStatus);
  const basePath = `${PERIOD_LIST_PATH}/${period.id}/atamalar`;
  const isActivePeriod = period.displayStatus === "active";
  const isClosedOrLater =
    period.displayStatus !== "draft" && period.displayStatus !== "active";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-2">
          <Link
            href={PERIOD_LIST_PATH}
            className="w-fit text-sm font-medium underline"
          >
            Dönemlere dön
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-semibold">{period.title} · Atamalar</h1>
            <Badge variant={periodStatusMeta.variant}>
              {periodStatusMeta.label}
            </Badge>
          </div>
          {isActivePeriod && (
            <p className="text-sm text-muted-foreground">
              Açık dönemde yeni atama eklenemez. Atama kaldırma işlemi deg360.remove_assignment RPC&apos;si eklendikten sonra açılacaktır.
            </p>
          )}
          {period.displayStatus === "draft" && !canRemove && (
            <p className="text-sm text-muted-foreground">
              Atama kaldırma işlemi deg360.remove_assignment RPC&apos;si eklendikten sonra açılacaktır.
            </p>
          )}
          {isClosedOrLater && (
            <p className="text-sm text-muted-foreground">
              Dönem kapandığı için atamalar değiştirilemez.
            </p>
          )}
        </div>

        {canGenerate && <GenerateAssignmentsButton periodId={period.id} />}
      </div>

      {canAdd && (
        <AddAssignmentForm
          periodId={period.id}
          people={people}
          programTeamPeople={programTeamPeople}
        />
      )}

      <RelationFilterBar
        basePath={basePath}
        selectedRelation={selectedRelation}
        totalCount={totalCount}
        countsByRelation={countsByRelation}
      />

      {totalCount === 0 ? (
        <EmptyState
          title={SYSTEM_MESSAGES.noAssignments}
          description={
            canGenerate
              ? "Henüz atama oluşturulmadı. Dönem ayarlarına göre atamaları oluşturmak için yukarıdaki düğmeyi kullanın."
              : "Bu dönem için kayıtlı atama bulunmuyor."
          }
        />
      ) : assignments.length === 0 ? (
        <EmptyState
          title={SYSTEM_MESSAGES.noAssignments}
          description="Seçilen ilişki için atama bulunamadı."
          action={
            <Link
              href={basePath}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Filtreyi temizle
            </Link>
          }
        />
      ) : (
        <AssignmentsTable
          periodId={period.id}
          assignments={assignments}
          canRemove={canRemove}
          isActivePeriod={isActivePeriod}
        />
      )}
    </div>
  );
}

type RelationFilterBarProps = {
  basePath: string;
  selectedRelation: RaterType | null;
  totalCount: number;
  countsByRelation: Record<RaterType, number>;
};

function RelationFilterBar({
  basePath,
  selectedRelation,
  totalCount,
  countsByRelation,
}: RelationFilterBarProps) {
  return (
    <nav aria-label="İlişkiye göre süz" className="flex flex-wrap gap-2">
      <Link
        href={basePath}
        aria-current={selectedRelation === null ? "page" : undefined}
        className={buttonVariants({
          variant: selectedRelation === null ? "secondary" : "ghost",
          size: "sm",
        })}
      >
        Tümü ({totalCount})
      </Link>
      {RATER_TYPES.map((type) => {
        const isSelected = selectedRelation === type;
        return (
          <Link
            key={type}
            href={`${basePath}?iliski=${type}`}
            aria-current={isSelected ? "page" : undefined}
            className={buttonVariants({
              variant: isSelected ? "secondary" : "ghost",
              size: "sm",
            })}
          >
            {RATER_TYPE_LABELS[type]} ({countsByRelation[type]})
          </Link>
        );
      })}
    </nav>
  );
}

function AssignmentsTable({
  periodId,
  assignments,
  canRemove,
  isActivePeriod,
}: {
  periodId: string;
  assignments: readonly PeriodAssignmentItem[];
  canRemove: boolean;
  isActivePeriod: boolean;
}) {
  return (
    <Table>
      <TableCaption className="sr-only">Dönem atamaları</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Değerlendiren</TableHead>
          <TableHead scope="col">Değerlendirilen</TableHead>
          <TableHead scope="col">İlişki</TableHead>
          <TableHead scope="col">Durum</TableHead>
          {canRemove && <TableHead scope="col">İşlemler</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {assignments.map((assignment) => {
          const statusMeta = ASSIGNMENT_STATUS_META[assignment.status];
          const summary = `${assignment.raterName} → ${assignment.rateeName} (${RATER_TYPE_LABELS[assignment.raterType]})`;
          return (
            <TableRow key={assignment.id}>
              <TableCell>{assignment.raterName}</TableCell>
              <TableCell>{assignment.rateeName}</TableCell>
              <TableCell>{RATER_TYPE_LABELS[assignment.raterType]}</TableCell>
              <TableCell>
                <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
              </TableCell>
              {canRemove && (
                <TableCell>
                  <RemoveAssignmentButton
                    periodId={periodId}
                    assignmentId={assignment.id}
                    summary={summary}
                    isActivePeriod={isActivePeriod}
                  />
                </TableCell>
              )}
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
