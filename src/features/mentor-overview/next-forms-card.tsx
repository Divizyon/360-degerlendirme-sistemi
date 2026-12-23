// "Sıradaki formların" (Efe, 23 Ara): in place of the "Kapanışa kalan" card. The first forms still to fill, each
// row opening its form (RowLink), with the type dot (RATER_COLORS) and, for a started form, how far it is. The
// days left and the last day move to a small line at the bottom.
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { LinkButton } from "@/components/ui-kit/link-button";
import { MeterBar } from "@/components/ui-kit/meter-bar";
import { ROW_LINK_ROW, RowLink } from "@/components/ui-kit/row-link";
import { RELATION_SHORT_LABELS } from "@/features/evaluation/assigned-evaluations-groups";
import { evaluationFormHref } from "@/features/evaluation/form-return";
import type { FormsSummary } from "@/features/participant-overview/overview";
import type { ActionResult } from "@/lib/action-result";
import { RATER_COLORS } from "@/lib/ui-kit/chart-colors";
import { cn } from "@/lib/utils";

import type { NextForm } from "./mentor-overview";

const OPEN_LABEL = { assigned: "Başla", draft: "Devam et" } as const;

export function NextFormsCard({
  next,
  summary,
}: {
  next: ActionResult<{ forms: NextForm[]; more: number }>;
  summary: FormsSummary | null;
}) {
  const deadline = summary
    ? [
        summary.daysLabel?.replace(/ gün var$/, " gün kaldı"),
        summary.deadlineLabel,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";
  return (
    <Card className="min-w-0 gap-3">
      <CardHeader>
        <CardTitle as="h2" className="text-base">
          Sıradaki formların
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-3">
        {!next.ok ? (
          <StatusMessage variant="error">{next.message}</StatusMessage>
        ) : next.data.forms.length === 0 ? (
          <p className="font-semibold">Bütün formların tamam</p>
        ) : (
          <ul className="flex flex-col divide-y divide-[var(--border-default)]">
            {next.data.forms.map((form) => (
              <li
                key={form.id}
                className={cn(
                  ROW_LINK_ROW,
                  "flex flex-col gap-1.5 py-2 first:pt-0 hover:text-[var(--accent-text)]",
                )}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="size-2 shrink-0 rounded-full"
                    style={{ background: RATER_COLORS[form.relation] }}
                  />
                  <RowLink
                    href={evaluationFormHref(form.id)}
                    aria-label={`${OPEN_LABEL[form.status]}: ${form.name}, ${RELATION_SHORT_LABELS[form.relation]}, ${form.statusLabel}`}
                    className="min-w-0 truncate text-sm font-semibold"
                  >
                    {form.name}
                  </RowLink>
                  <span className="ml-auto shrink-0 text-xs text-[var(--text-secondary)]">
                    {RELATION_SHORT_LABELS[form.relation]}
                  </span>
                </span>
                {form.progress ? (
                  <span className="flex items-center gap-2 pl-4 text-xs text-[var(--text-secondary)] tabular-nums">
                    <MeterBar
                      percent={
                        (form.progress.answered / form.progress.total) * 100
                      }
                      size="sm"
                      label={`${form.name}: ${form.progress.answered}/${form.progress.total} soru`}
                      className="min-w-0 flex-1"
                    />
                    {form.progress.answered}/{form.progress.total} soru
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-auto flex flex-col gap-3">
          {deadline ? (
            <p className="text-xs text-[var(--text-secondary)] tabular-nums">
              {deadline}
            </p>
          ) : null}
          <div>
            <LinkButton href="/degerlendirmelerim" arrow>
              {next.ok && next.data.more > 0
                ? `Bütün formlar (+${next.data.more})`
                : "Bütün formlar"}
            </LinkButton>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
