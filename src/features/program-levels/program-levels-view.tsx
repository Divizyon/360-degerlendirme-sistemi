// Direktörlük program düzeyi seviye ekranı (US 5.1.1, CU-z8r3feb5ym).
import { CalendarX } from "lucide-react";
import { Badge } from "@/components/ui/badge";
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
import type { ActionResult } from "@/lib/action-result";
import { type DbResultStatus, getPeriodStatusMeta } from "@/lib/status-labels";

import type { ProgramLevelsPageData } from "./load-program-levels";
import { ProgramLevelRowForm } from "./program-level-row-form";
import { PERIOD_SOURCE_LABELS } from "./rules";

const RESULT_STATUS_LABELS: Record<DbResultStatus, string> = {
  pending: "Onay bekliyor",
  approved: "Onaylandı",
  published: "Yayımlandı",
};

type ProgramLevelsViewProps = {
  data: ProgramLevelsPageData;
  onSave: (input: unknown) => Promise<ActionResult<{ periodId: string; levelId: string }>>;
  onDelete: (input: unknown) => Promise<ActionResult<{ periodId: string }>>;
};

export function ProgramLevelsView({ data, onSave, onDelete }: ProgramLevelsViewProps) {
  if (data.periods.length === 0) {
    return (
      <EmptyState
        icon={<CalendarX />}
        title="Dönem bulunamadı"
        description="Program düzeyi seviye girişi için henüz değerlendirme dönemi yok."
      />
    );
  }

  return (
    <Table>
      <TableCaption className="sr-only">Dönemlere göre program düzeyi seviyeler</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Sprint</TableHead>
          <TableHead scope="col">Ekip</TableHead>
          <TableHead scope="col">Dönem</TableHead>
          <TableHead scope="col">Dönem durumu</TableHead>
          <TableHead scope="col">Sonuç durumu</TableHead>
          <TableHead scope="col">Program seviyesi</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {data.periods.map((row) => {
          const statusMeta = getPeriodStatusMeta(row.displayStatus);
          return (
            <TableRow key={row.periodId} className="align-top">
              <TableCell className="font-medium">{row.sprintName}</TableCell>
              <TableCell>{row.teamName}</TableCell>
              <TableCell>
                <div className="flex flex-col gap-0.5">
                  <span className="font-medium">{row.periodTitle ?? "—"}</span>
                  <span className="text-xs text-[var(--text-secondary)]">
                    {PERIOD_SOURCE_LABELS[row.periodSource]}
                  </span>
                </div>
              </TableCell>
              <TableCell>
                <Badge variant={statusMeta.variant} className={statusMeta.className}>
                  {statusMeta.label}
                </Badge>
              </TableCell>
              <TableCell className="text-sm text-[var(--text-secondary)]">
                {RESULT_STATUS_LABELS[row.resultStatus]}
              </TableCell>
              <TableCell>
                <ProgramLevelRowForm row={row} onSave={onSave} onDelete={onDelete} />
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
