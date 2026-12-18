// Mentor ve program yürütücüsünün kendi aldığı anonim geri bildirim ekranı (US 6.2.1).
// Prototip: PAGES.msonuc (puan özeti) + PAGES.mgeri (yorumlar) tek sayfada.
// Server Component: dönem seçimi düz bir GET formundaki çiplerle yapılır (?donem=<id>).
import { Info, MessageSquare, VenetianMask } from "lucide-react";

import { Card, CardTitle } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { formatScore } from "@/features/results/calculate-results";
import { Delta } from "@/features/ui-kit/change-bars";
import { Gauge } from "@/features/ui-kit/gauge";
import { PageHeader } from "@/features/ui-kit/page-header";
import { ScoreBar } from "@/features/ui-kit/score-bar";

import { topWords } from "./word-cloud";
import { competencyDeltas, scoreDelta, type ScoreLike } from "./feedback-deltas";
import { MY_FEEDBACK_MESSAGES, type MyFeedbackPageData } from "./load-my-feedback";

export const PERIOD_PARAM = "donem";

const EMPTY_CELL = "—";
const SOON = "Yakında";
const CLOUD_COLORS = ["var(--accent-text)", "var(--chart-mentor)", "var(--status-success-fg)", "var(--chart-self)", "var(--text-primary)"];
const DESCRIPTION = "Seninle ilgili yayımlanmış değerlendirme sonuçları ve anonim yorumlar";

/** Önceki yayımlanmış dönemin puanları (fark için); yoksa null. */
export type PreviousFeedback = { overallScore: number | null; competencies: readonly ScoreLike[] } | null;

export function MyFeedbackView({ data, previous = null }: { data: MyFeedbackPageData; previous?: PreviousFeedback }) {
  if (data.selectedPeriod === null) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Geri bildirimlerim" description={DESCRIPTION} />
        <EmptyState
          icon={<MessageSquare />}
          role="status"
          title={MY_FEEDBACK_MESSAGES.noFeedback}
          description={MY_FEEDBACK_MESSAGES.anonymityNote}
        />
      </div>
    );
  }

  const selectedId = data.selectedPeriod.id;
  const overallDelta = scoreDelta(data.overallScore, previous?.overallScore);
  const deltas = competencyDeltas(data.competencies, previous ? previous.competencies : null);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Geri bildirimlerim"
        description={`${DESCRIPTION} · ${data.selectedPeriod.label}`}
        actions={
          <form method="get" className="flex flex-wrap gap-2" aria-label="Değerlendirme dönemi">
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
        }
      />

      <p className="flex items-start gap-2.5 rounded-[var(--radius-card)] border border-[color-mix(in_srgb,var(--status-info-fg)_25%,transparent)] bg-[color-mix(in_srgb,var(--status-info-fg)_8%,var(--bg-surface))] p-3.5 text-sm">
        <VenetianMask className="mt-0.5 size-4 shrink-0 text-[var(--status-info-fg)]" aria-hidden="true" />
        <span className="max-w-[65ch]">{MY_FEEDBACK_MESSAGES.anonymityNote}</span>
      </p>

      {!data.hasFeedback ? (
        <EmptyState
          icon={<MessageSquare />}
          role="status"
          title={MY_FEEDBACK_MESSAGES.noFeedback}
          description="Bu dönem için gönderilmiş bir geri bildirim bulunmuyor."
        />
      ) : (
        <>
          <div className="grid gap-5 lg:grid-cols-3">
            <Card className="items-center px-5 text-center">
              <div className="w-full text-left">
                <CardTitle>Nasıl görünüyorsun?</CardTitle>
                <p className="text-sm text-[var(--text-secondary)]">Genel puan · diğerlerinin anonim değerlendirmesi</p>
              </div>
              {data.overallScore === null ? (
                <p className="py-6 text-[var(--text-secondary)]">{EMPTY_CELL}</p>
              ) : (
                <>
                  <Gauge value={data.overallScore} label="Genel puan" valueText={formatScore(data.overallScore)} />
                  <p className="-mt-3 font-heading text-[2.5rem] leading-none font-extrabold tabular-nums">
                    {formatScore(data.overallScore)}
                    <span className="text-base font-semibold text-[var(--text-secondary)]"> / 5</span>
                  </p>
                </>
              )}
              {overallDelta !== null ? <Delta value={overallDelta} suffix="önceki döneme göre" /> : null}
              <div className="flex items-center justify-center gap-2" aria-hidden="true">
                <div className="flex">
                  {[0, 1, 2, 3, 4].map((index) => (
                    <span
                      key={index}
                      className="-ml-2 grid size-7 place-items-center rounded-full border-2 border-[var(--bg-surface)] bg-[var(--bg-muted)] text-xs font-bold text-[var(--text-secondary)] first:ml-0"
                    >
                      ?
                    </span>
                  ))}
                </div>
                <span className="text-sm text-[var(--text-secondary)]">Değerlendirenler anonim</span>
              </div>
            </Card>

            <Card className="px-5 lg:col-span-2">
              <div>
                <CardTitle>Yetkinlik bazında</CardTitle>
                <p className="text-sm text-[var(--text-secondary)]">
                  {previous ? "Önceki dönemle karşılaştırma" : "Puanlar 1–5 ölçeğinde"}
                </p>
              </div>
              {data.competencies.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">Bu dönem için puanlı yetkinlik sonucu yok.</p>
              ) : (
                <div className="flex flex-col gap-3.5">
                  {data.competencies.map((competency) => {
                    const delta = deltas.get(competency.competencyId) ?? null;
                    return (
                      <ScoreBar
                        key={competency.competencyId}
                        label={competency.name}
                        score={competency.score}
                        trailing={
                          <span className="w-16 shrink-0 text-center">
                            {delta !== null ? <Delta value={delta} /> : null}
                          </span>
                        }
                      />
                    );
                  })}
                </div>
              )}
            </Card>
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
          <section className="flex flex-col gap-4 lg:col-span-2" aria-labelledby="my-feedback-comments">
            <div className="flex flex-wrap items-center gap-3">
              <h2 id="my-feedback-comments" className="text-h3">
                Açık uçlu geri bildirimler
              </h2>
              <div className="inline-flex gap-0.5 rounded-[var(--radius-card)] bg-[var(--bg-muted)] p-1" role="group" aria-label="Yorum türü">
                <span className="rounded-[var(--radius-button)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-sm font-semibold">
                  Tümü · {data.comments.length}
                </span>
                <button
                  type="button"
                  disabled
                  title={SOON}
                  className="rounded-[var(--radius-button)] px-3.5 py-1.5 text-sm font-semibold text-[var(--text-secondary)] disabled:cursor-not-allowed"
                >
                  Güçlü yönler
                </button>
                <button
                  type="button"
                  disabled
                  title={SOON}
                  className="rounded-[var(--radius-button)] px-3.5 py-1.5 text-sm font-semibold text-[var(--text-secondary)] disabled:cursor-not-allowed"
                >
                  Gelişim önerileri
                </button>
              </div>
              <span className="ml-auto inline-flex items-center gap-1.5 rounded-[var(--radius-button)] bg-[color-mix(in_srgb,var(--status-info-fg)_10%,transparent)] px-3 py-2 text-xs font-semibold text-[var(--status-info-fg)]">
                <Info className="size-3.5" aria-hidden="true" />
                Yorumlar anonimdir · dönem yayımlanınca görünür
              </span>
            </div>
            {data.comments.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">Bu dönemde yazılı yorum bulunmuyor.</p>
            ) : (
              // Prototype PAGES.mgeri: comment cards in two columns.
              <ul className="grid gap-3 md:grid-cols-2">
                {data.comments.map((comment, index) => (
                  <li
                    key={index}
                    className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-[var(--border-card)] border-l-4 border-l-[var(--accent-default)] bg-[var(--bg-surface)] p-4"
                  >
                    <p className="max-w-[65ch] text-base leading-relaxed">“{comment}”</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="w-fit rounded-[var(--radius-button)] bg-[color-mix(in_srgb,var(--status-info-fg)_12%,transparent)] px-2.5 py-1 text-xs font-semibold">
                        Üye · anonim
                      </span>
                      <button
                        type="button"
                        disabled
                        title={SOON}
                        className="ml-auto rounded-[var(--radius-button)] border border-[var(--border-default)] px-3 py-1 text-xs font-semibold text-[var(--text-secondary)] disabled:cursor-not-allowed"
                      >
                        👍 Faydalı
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <WordCloudCard comments={data.comments} />
          </div>
        </>
      )}
    </div>
  );
}

function WordCloudCard({ comments }: { comments: readonly string[] }) {
  const words = topWords(comments);
  const max = Math.max(1, ...words.map((word) => word.count));
  return (
    <Card className="px-5">
      <div>
        <CardTitle as="h2">Seni anlatan kelimeler</CardTitle>
        <p className="text-sm text-[var(--text-secondary)]">Yorumlarda en sık geçenler</p>
      </div>
      {words.length === 0 ? (
        <p className="text-sm text-[var(--text-secondary)]">Henüz veri yok.</p>
      ) : (
        <ul className="flex min-h-[200px] flex-wrap content-center items-center justify-center gap-x-3 gap-y-1">
          {words.map((word, index) => (
            <li
              key={word.word}
              title={`${word.count} kez`}
              className="font-heading font-semibold"
              style={{
                fontSize: `${13 + (word.count / max) * 20}px`,
                color: CLOUD_COLORS[index % CLOUD_COLORS.length],
                opacity: 0.65 + (word.count / max) * 0.35,
              }}
            >
              {word.word}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
