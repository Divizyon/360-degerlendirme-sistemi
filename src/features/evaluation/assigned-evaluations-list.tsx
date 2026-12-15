import Link from "next/link";
import { CheckCircle2, Clock, FileEdit, XCircle } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import {
  formatEvaluationDeadline,
  type AssignedEvaluationItem,
  type AssignedEvaluationsSummary,
  type EvaluationTaskStatus,
} from "./assigned-evaluations";
import { RemainingTimeText, ServerClockProvider } from "./remaining-time-display";

const STATUS_STYLES: Record<
  EvaluationTaskStatus,
  { className: string; icon: typeof Clock }
> = {
  assigned: {
    className: "border-border bg-muted text-foreground",
    icon: Clock,
  },
  draft: {
    className: "border-amber-300 bg-amber-50 text-amber-900",
    icon: FileEdit,
  },
  submitted: {
    className: "border-emerald-300 bg-emerald-50 text-emerald-900",
    icon: CheckCircle2,
  },
  not_completed: {
    className: "border-red-300 bg-red-50 text-red-900",
    icon: XCircle,
  },
};

export function AssignedEvaluationsList({
  summary,
  banner,
  serverNow,
}: {
  summary: AssignedEvaluationsSummary;
  /** Shown under the page title, so the h1 stays the first heading. */
  banner?: React.ReactNode;
  /** Server time when the page was made (ISO); remaining time is measured from it (US 4.1.2 AC2). */
  serverNow: string;
}) {
  return (
    <section className="w-full space-y-6" aria-labelledby="assigned-evaluations-heading">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 id="assigned-evaluations-heading">
            Değerlendirme Görevlerim
          </h1>
          <p className="text-sm text-muted-foreground">
            Size atanan değerlendirme görevlerini ve son teslim tarihlerini buradan takip edebilirsiniz.
          </p>
        </div>
        <div
          aria-label="Tamamlanan görev sayısı"
          className="inline-flex items-center gap-2 rounded border px-3 py-1.5 text-sm font-medium"
        >
          <span className="tabular-nums font-semibold">
            {summary.completedCount}/{summary.totalCount}
          </span>
          <span className="text-muted-foreground">tamamlandı</span>
        </div>
      </div>

      {banner}

      {summary.items.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center">
            <p className="text-sm text-muted-foreground">
              Size atanmış görünür bir değerlendirme görevi bulunmuyor.
            </p>
          </CardContent>
        </Card>
      ) : (
        <ServerClockProvider
          serverNow={serverNow}
          deadlines={summary.items.map((item) => item.periodEndsAt)}
        >
          <ul className="space-y-3">
            {summary.items.map((item) => (
              <AssignedEvaluationRow key={item.id} item={item} />
            ))}
          </ul>
        </ServerClockProvider>
      )}
    </section>
  );
}

function AssignedEvaluationRow({ item }: { item: AssignedEvaluationItem }) {
  const statusConfig = STATUS_STYLES[item.status];
  const StatusIcon = statusConfig.icon;

  return (
    <li>
      <Link
        href={`/degerlendirmeler/${item.id}`}
        className="block rounded outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Card className="transition-colors hover:bg-muted/50">
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <CardTitle as="h2">{item.rateeName}</CardTitle>
                <p className="text-sm text-muted-foreground">
                  {item.relationLabel} · {item.periodTitle}
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-medium ${statusConfig.className}`}
              >
                <StatusIcon className="size-3.5" aria-hidden="true" />
                {item.statusLabel}
              </span>
            </div>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 pt-0 text-sm">
            <p className="text-muted-foreground">
              Bitiş:{" "}
              <time dateTime={item.periodEndsAt} className="font-medium text-foreground">
                {formatEvaluationDeadline(item.periodEndsAt)}
              </time>
            </p>
            <RemainingTimeText endsAt={item.periodEndsAt} periodStatus={item.periodStatus} />
          </CardContent>
        </Card>
      </Link>
    </li>
  );
}
