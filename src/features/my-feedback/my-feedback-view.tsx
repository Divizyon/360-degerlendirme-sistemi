// Mentor ve program yürütücüsünün kendi aldığı anonim geri bildirim ekranı (US 6.2.1).
// Server Component: dönem seçimi düz bir GET formundaki çiplerle yapılır (?donem=<id>).
// Tasarım: docs/design/design-rules.md (çip = dönem seçici, tablo satır çizgili, sayılar sağa hizalı).
import { MessageSquare } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatScore } from "@/features/results/calculate-results";

import { MY_FEEDBACK_MESSAGES, type MyFeedbackPageData } from "./load-my-feedback";

export const PERIOD_PARAM = "donem";

const EMPTY_CELL = "—";
const SCALE = "(1–5)";

function ScoreCell({ score }: { score: number | null }) {
  if (score === null) return <span className="text-[var(--text-secondary)]">{EMPTY_CELL}</span>;
  return <span className="tabular-nums">{formatScore(score)}</span>;
}

export function MyFeedbackView({ data }: { data: MyFeedbackPageData }) {
  if (data.selectedPeriod === null) {
    return (
      <EmptyState
        icon={<MessageSquare />}
        role="status"
        title={MY_FEEDBACK_MESSAGES.noFeedback}
        description={MY_FEEDBACK_MESSAGES.anonymityNote}
      />
    );
  }

  const selectedId = data.selectedPeriod.id;

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-3" aria-labelledby="my-feedback-period">
        <h2 id="my-feedback-period" className="text-sm font-semibold">
          Değerlendirme dönemi
        </h2>
        <form method="get" className="flex flex-wrap gap-2">
          {data.periods.map((period) => (
            <Chip
              key={period.id}
              type="submit"
              name={PERIOD_PARAM}
              value={period.id}
              selected={period.id === selectedId}
            >
              {period.label}
            </Chip>
          ))}
        </form>
        <p className="max-w-[65ch] text-sm text-[var(--text-secondary)]">{MY_FEEDBACK_MESSAGES.anonymityNote}</p>
      </section>

      {!data.hasFeedback ? (
        <EmptyState
          icon={<MessageSquare />}
          role="status"
          title={MY_FEEDBACK_MESSAGES.noFeedback}
          description="Bu dönem için gönderilmiş bir geri bildirim bulunmuyor."
        />
      ) : (
        <div className="flex flex-col gap-5">
          <Card>
            <CardHeader>
              <CardTitle>
                <h3>{data.selectedPeriod.label}</h3>
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              <div className="flex flex-col gap-1">
                <p className="text-sm text-[var(--text-secondary)]">Genel puan {SCALE}</p>
                {data.overallScore === null ? (
                  <p className="text-[var(--text-secondary)]">{EMPTY_CELL}</p>
                ) : (
                  <p className="font-heading text-[2.4em] leading-none font-semibold tabular-nums">
                    {formatScore(data.overallScore)}
                  </p>
                )}
              </div>

              {data.competencies.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">Bu dönem için puanlı yetkinlik sonucu yok.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="sticky left-0 bg-[var(--bg-muted)]">Yetkinlik</TableHead>
                      <TableHead numeric>Puan {SCALE}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.competencies.map((competency) => (
                      <TableRow key={competency.competencyId}>
                        <TableCell className="sticky left-0 bg-[var(--bg-surface)] font-semibold">
                          {competency.name}
                        </TableCell>
                        <TableCell numeric>
                          <ScoreCell score={competency.score} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                <h3>Açık uçlu geri bildirimler</h3>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {data.comments.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">Bu dönemde yazılı yorum bulunmuyor.</p>
              ) : (
                <ul className="flex flex-col divide-y divide-[var(--border-default)]">
                  {data.comments.map((comment, index) => (
                    <li key={index} className="max-w-[65ch] py-3 text-base leading-relaxed first:pt-0 last:pb-0">
                      {comment}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
