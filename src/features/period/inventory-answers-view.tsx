// Imported answers of an inventory period (CU-z8r3fece71 AC4). Server Component.
// Shows only whether a participant's answers are in, never the answers themselves.
import { Users } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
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
import { getPeriodStatusMeta } from "@/lib/status-labels";

import { formatIstanbulDateTime } from "./date-time";
import type { InventoryAnswersData } from "./inventory-answers";
import { PERIOD_LIST_PATH } from "./period-list-filters";

export function InventoryAnswersView({
  name,
  displayStatus,
  rows,
  importedCount,
  importHref,
  missingIsFinal,
}: InventoryAnswersData) {
  const statusMeta = getPeriodStatusMeta(displayStatus);
  const missingCount = rows.length - importedCount;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-2">
          <Link href={PERIOD_LIST_PATH} className="w-fit text-sm font-medium underline">
            Dönemlere dön
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-semibold">{name} · Cevaplar</h1>
            <Badge variant={statusMeta.variant} className={statusMeta.className}>
              {statusMeta.label}
            </Badge>
          </div>
          {rows.length > 0 && (
            <p className="text-sm text-muted-foreground">
              <span className="tabular-nums">
                {importedCount}/{rows.length}
              </span>{" "}
              katılımcının cevapları aktarıldı.
              {missingIsFinal &&
                missingCount > 0 &&
                " Dönem taslak olmadığı için eksik katılımcıların cevapları artık aktarılamaz."}
            </p>
          )}
        </div>
        {importHref && (
          <Link href={importHref} className={buttonVariants()}>
            {missingIsFinal ? "Cevapları güncelle" : "Cevap aktar"}
          </Link>
        )}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<Users />}
          title="Gösterilecek katılımcı yok"
          description="Dönemin başlangıç gününde ekipte üye yok ve döneme cevap aktarılmadı."
        />
      ) : (
        <Table>
          <TableCaption className="sr-only">Katılımcıların cevaplarının aktarım durumu</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Katılımcı</TableHead>
              <TableHead scope="col">Cevaplar</TableHead>
              <TableHead scope="col">Aktarım zamanı (Türkiye saati)</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.userId}>
                <TableCell>
                  {row.name}
                  {row.isOutsideTeam && (
                    <span className="block text-xs text-muted-foreground">
                      Dönem başlangıcında bu ekipte değildi
                    </span>
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant={row.isImported ? "success" : "neutral"}>
                    {row.isImported ? "Aktarıldı" : "Aktarılmadı"}
                  </Badge>
                </TableCell>
                <TableCell>{row.importedAt ? formatIstanbulDateTime(row.importedAt) : "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
