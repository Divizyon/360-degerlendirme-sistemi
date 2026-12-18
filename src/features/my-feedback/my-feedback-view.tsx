// Mentor ve program yürütücüsünün kendi aldığı anonim geri bildirim ekranı (US 6.2.1).
// Server Component: dönem seçimi düz bir GET formundaki çiplerle yapılır (?donem=<id>).
// Tasarım: docs/design/design-rules.md (çip = dönem seçici, tablo satır çizgili, sayılar sağa hizalı).
import { MessageSquare } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { formatScore } from "@/features/results/calculate-results";

import { ScoreBar, ScoreRing } from "@/features/mentor-team-results/score-visuals";

import { MY_FEEDBACK_MESSAGES, type MyFeedbackPageData } from "./load-my-feedback";

export const PERIOD_PARAM = "donem";

const EMPTY_CELL = "—";
const SCALE = "(1–5)";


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
        <h2 id="my-feedback-period" className="text-h3">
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
              <CardTitle>{data.selectedPeriod.label}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              <div className="flex items-center gap-4">
                {data.overallScore === null ? null : (
                  <ScoreRing score={data.overallScore} label={`Genel puan ${formatScore(data.overallScore)} / 5`} />
                )}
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
              </div>

              {data.competencies.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">Bu dönem için puanlı yetkinlik sonucu yok.</p>
              ) : (
                <div className="flex flex-col gap-3">
                  {data.competencies.map((competency) => (
                    <ScoreBar key={competency.competencyId} label={competency.name} score={competency.score} />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Açık uçlu geri bildirimler</CardTitle>
            </CardHeader>
            <CardContent>
              {data.comments.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">Bu dönemde yazılı yorum bulunmuyor.</p>
              ) : (
                <ul className="grid gap-3 md:grid-cols-2">
                  {data.comments.map((comment, index) => (
                    <li
                      key={index}
                      className="flex flex-col gap-3 border-l-4 border-[var(--accent-default)] bg-[var(--accent-subtle)] p-4"
                    >
                      <p className="max-w-[65ch] text-base leading-relaxed">{comment}</p>
                      <span className="text-sm font-semibold text-[var(--text-secondary)]">Üye · anonim</span>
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
