// Server Component for Tab B ("Değerlendirmelerim": published evaluations about me).
import { ClipboardList, Lock } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusMessage } from "@/components/ui/status-message";
import { MeterBar } from "@/components/ui-kit/meter-bar";
import { SoftGetForm } from "@/components/ui-kit/soft-get-form";
import { formatScore } from "@/features/results/calculate-results";
import { selectClassName } from "@/features/period/form-styles";
import { cn } from "@/lib/utils";

import {
  buildReceivedEvaluationsHref,
  RECEIVED_MESSAGES,
  RECEIVED_TYPE_META,
  type ReceivedCommentItem,
  type ReceivedCompetencyScore,
  type ReceivedEvaluationsData,
  type ReceivedRelationCard,
} from "./received-evaluations";

const RELATION_BAR_COLORS: Record<ReceivedRelationCard["relation"], string> = {
  self: "var(--chart-self)",
  teammate: "var(--chart-team)",
  mentor: "var(--chart-mentor)",
  program_team: "var(--chart-admin)",
};

export function ReceivedEvaluationsView({
  data,
}: {
  data: ReceivedEvaluationsData;
}) {
  const {
    iterations,
    selectedIterationId,
    periods,
    selectedPeriod,
    params,
    selfTask,
    isPublished,
    hasResults,
    peerHidden,
    overall,
    level,
    relationCards,
    competencies,
    selectedTypeScore,
    selectedTypeCompetencies,
    comments,
  } = data;

  const showScores = params.contentFilter !== "comments";
  const showComments = params.contentFilter !== "scores";

  return (
    <div className="space-y-6">
      <SoftGetForm
        action="/geri-bildirimler"
        className="flex flex-wrap items-end gap-3"
      >
        <input type="hidden" name="gorunum" value="degerlendirmelerim" />

        {iterations.length > 0 ? (
          <div className="min-w-48 space-y-1.5">
            <label htmlFor="received-iteration" className="block text-sm font-semibold">
              Program dönemi
            </label>
            <select
              key={selectedIterationId ?? "all"}
              id="received-iteration"
              name="donem"
              defaultValue={selectedIterationId ?? ""}
              className={selectClassName}
            >
              {iterations.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {periods.length > 0 ? (
          <div className="min-w-56 space-y-1.5">
            <label htmlFor="received-period" className="block text-sm font-semibold">
              Değerlendirme dönemi
            </label>
            <select
              key={selectedPeriod?.id ?? "none"}
              id="received-period"
              name="degerlendirme"
              defaultValue={selectedPeriod?.id ?? ""}
              className={selectClassName}
            >
              {periods.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.sprintName ?? item.title}
                  {item.resultStatus === "published" ? " (Yayımlandı)" : " (Henüz yayımlanmadı)"}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div className="min-w-48 space-y-1.5">
          <label htmlFor="received-type" className="block text-sm font-semibold">
            Tür
          </label>
          <select
            key={params.typeFilter}
            id="received-type"
            name="tur"
            defaultValue={params.typeFilter}
            className={selectClassName}
          >
            <option value="all">Tümü</option>
            <option value="self">{RECEIVED_TYPE_META.self.label}</option>
            <option value="teammate">{RECEIVED_TYPE_META.teammate.label}</option>
            <option value="mentor">{RECEIVED_TYPE_META.mentor.label}</option>
            <option value="program_team">{RECEIVED_TYPE_META.program_team.label}</option>
          </select>
        </div>

        <div className="min-w-48 space-y-1.5">
          <label htmlFor="received-content" className="block text-sm font-semibold">
            Görünüm
          </label>
          <select
            key={params.contentFilter}
            id="received-content"
            name="icerik"
            defaultValue={params.contentFilter}
            className={selectClassName}
          >
            <option value="all">Puanlar ve yorumlar</option>
            <option value="scores">Puanlar</option>
            <option value="comments">Yorumlar</option>
          </select>
        </div>

        <Button type="submit" variant="secondary">
          Göster
        </Button>
      </SoftGetForm>

      {selectedPeriod ? (
        <div className="flex flex-wrap items-center gap-2">
          {selectedPeriod.teamName ? (
            <Badge variant="neutral">Dönemdeki squad: {selectedPeriod.teamName}</Badge>
          ) : null}
          <Badge variant={isPublished ? "success" : "warning"}>
            {isPublished ? "Yayımlandı" : RECEIVED_MESSAGES.unpublished}
          </Badge>
        </div>
      ) : null}

      {selfTask ? (
        <Card className="border-[var(--accent-default)] bg-[var(--accent-subtle)]">
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="font-semibold text-[var(--text-primary)]">
                Öz değerlendirme
              </p>
              <p className="text-sm text-[var(--text-secondary)]">
                Bu dönemin kendi öz değerlendirme görevi açık.
              </p>
            </div>
            <Link
              href={selfTask.href}
              className={buttonVariants({
                variant: selfTask.status === "completed" ? "outline" : "default",
                size: "sm",
              })}
            >
              {selfTask.label}
            </Link>
          </CardContent>
        </Card>
      ) : null}

      {!selectedPeriod ? (
        <EmptyState
          icon={<ClipboardList />}
          titleAs="h2"
          title={RECEIVED_MESSAGES.noEvaluation}
          description="Size atanmış veya yayımlanmış bir değerlendirme dönemi bulunmuyor."
        />
      ) : !isPublished ? (
        <EmptyState
          icon={<Lock />}
          titleAs="h2"
          title={RECEIVED_MESSAGES.unpublished}
          description="Bu dönemin sonuçları yayımlandığında puan ve yorumlarınızı burada görebilirsiniz."
        />
      ) : !hasResults ? (
        <EmptyState
          icon={<ClipboardList />}
          titleAs="h2"
          title={RECEIVED_MESSAGES.noEvaluation}
          description="Bu dönem için yayımlanmış kişisel sonucunuz bulunmuyor."
        />
      ) : (
        <div className="space-y-6">
          {peerHidden ? (
            <StatusMessage variant="warning">
              {RECEIVED_MESSAGES.peerHidden}
            </StatusMessage>
          ) : null}

          {params.typeFilter === "teammate" ? (
            <StatusMessage variant="info">
              {RECEIVED_MESSAGES.peerAnonymityNote}
            </StatusMessage>
          ) : null}

          {params.typeFilter === "all" ? (
            <>
              {showScores ? (
                <>
                  <div className="grid gap-5 lg:grid-cols-2">
                    <Card>
                      <CardHeader>
                        <CardTitle as="h2">Genel 360° puanım</CardTitle>
                        <CardDescription>
                          Dönem türü ağırlıklarıyla hesaplanan kişisel sonucum
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-2">
                        {overall.status === "scored" ? (
                          <p className="font-heading text-display font-semibold text-[var(--text-primary)] tabular-nums">
                            {formatScore(overall.score)}
                            <span className="ml-1.5 text-base font-normal text-[var(--text-secondary)]">
                              / 5
                            </span>
                          </p>
                        ) : (
                          <p className="text-sm text-[var(--text-secondary)]">
                            {overall.status === "hidden"
                              ? RECEIVED_MESSAGES.peerHidden
                              : RECEIVED_MESSAGES.noEvaluation}
                          </p>
                        )}
                        {level ? (
                          <Badge variant="neutral">
                            Seviye {level.ordinal} · {level.label}
                          </Badge>
                        ) : null}
                      </CardContent>
                    </Card>

                    <CompetencyListCard
                      title="Yetkinlik puanlarım"
                      description="Tür ağırlıkları uygulanmış kişisel yetkinlik sonuçları"
                      competencies={competencies}
                    />
                  </div>

                  <section
                    aria-labelledby="received-relations-heading"
                    className="space-y-3"
                  >
                    <h2 id="received-relations-heading">
                      Değerlendirme türlerine göre puanım
                    </h2>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                      {relationCards.map((card) => (
                        <Link
                          key={card.relation}
                          href={buildReceivedEvaluationsHref({
                            ...params,
                            iterationId: selectedIterationId,
                            periodId: selectedPeriod.id,
                            typeFilter: card.relation,
                          })}
                          scroll={false}
                          className="block rounded-[var(--radius-card)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
                        >
                          <Card
                            className={cn(
                              "h-full transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--accent-subtle)]",
                            )}
                          >
                            <CardContent className="space-y-3">
                              <div>
                                <p className="font-heading text-h3 font-semibold text-[var(--text-primary)]">
                                  {card.label}
                                </p>
                                <p className="text-xs text-[var(--text-secondary)]">
                                  {card.subtitle}
                                </p>
                              </div>
                              {card.status === "scored" && card.score !== null ? (
                                <div className="space-y-2">
                                  <p className="font-heading text-2xl font-semibold text-[var(--text-primary)] tabular-nums">
                                    {formatScore(card.score)}
                                    <span className="ml-1 text-sm font-normal text-[var(--text-secondary)]">
                                      / 5
                                    </span>
                                  </p>
                                  <MeterBar
                                    size="sm"
                                    percent={(card.score / 5) * 100}
                                    color={RELATION_BAR_COLORS[card.relation]}
                                  />
                                </div>
                              ) : (
                                <p className="text-sm text-[var(--text-secondary)]">
                                  {card.status === "hidden"
                                    ? RECEIVED_MESSAGES.peerHidden
                                    : RECEIVED_MESSAGES.noEvaluation}
                                </p>
                              )}
                            </CardContent>
                          </Card>
                        </Link>
                      ))}
                    </div>
                  </section>
                </>
              ) : null}

              {showComments && !peerHidden ? <CommentsCard comments={comments} /> : null}
            </>
          ) : (
            <>
              {showScores ? (
                <div className="grid gap-5 lg:grid-cols-2">
                  <Card>
                    <CardHeader>
                      <CardTitle as="h2">
                        {RECEIVED_TYPE_META[params.typeFilter].headingLabel} puanım
                      </CardTitle>
                      <CardDescription>
                        {RECEIVED_TYPE_META[params.typeFilter].cardSubtitle}
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      {selectedTypeScore.status === "scored" ? (
                        <p className="font-heading text-display font-semibold text-[var(--text-primary)] tabular-nums">
                          {formatScore(selectedTypeScore.score)}
                          <span className="ml-1.5 text-base font-normal text-[var(--text-secondary)]">
                            / 5
                          </span>
                        </p>
                      ) : (
                        <p className="text-sm text-[var(--text-secondary)]">
                          {selectedTypeScore.status === "hidden"
                            ? RECEIVED_MESSAGES.peerHidden
                            : RECEIVED_MESSAGES.noEvaluation}
                        </p>
                      )}
                    </CardContent>
                  </Card>

                  <CompetencyListCard
                    title="Yetkinlik puanlarım"
                    description={`${RECEIVED_TYPE_META[params.typeFilter].label} değerlendirme sonuçları`}
                    competencies={selectedTypeCompetencies}
                  />
                </div>
              ) : null}

              {showComments && !peerHidden ? <CommentsCard comments={comments} /> : null}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function CompetencyListCard({
  title,
  description,
  competencies,
}: {
  title: string;
  description: string;
  competencies: readonly ReceivedCompetencyScore[];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {competencies.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">
            {RECEIVED_MESSAGES.noEvaluation}
          </p>
        ) : (
          <ul className="space-y-4">
            {competencies.map((item) => (
              <li key={item.competencyId} className="space-y-1.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium text-[var(--text-primary)]">
                    {item.competencyName}
                  </span>
                  {item.hidden ? (
                    <span className="text-sm text-[var(--text-secondary)]">
                      {RECEIVED_MESSAGES.peerHidden}
                    </span>
                  ) : item.score !== null ? (
                    <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                      {formatScore(item.score)} / 5
                    </span>
                  ) : (
                    <span className="text-sm text-[var(--text-secondary)]">—</span>
                  )}
                </div>
                {!item.hidden && item.score !== null ? (
                  <MeterBar size="md" percent={(item.score / 5) * 100} />
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function CommentsCard({ comments }: { comments: readonly ReceivedCommentItem[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">Aldığım açık uçlu yorumlar</CardTitle>
      </CardHeader>
      <CardContent>
        {comments.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">
            {RECEIVED_MESSAGES.noComments}
          </p>
        ) : (
          <ul className="space-y-3">
            {comments.map((item, index) => (
              <li
                key={`${item.relation}-${index}`}
                className="rounded-[var(--radius-card)] border border-[var(--border-default)] bg-[var(--bg-card)] p-4"
              >
                <div className="mb-1.5 flex flex-wrap items-center gap-2">
                  <Badge variant="neutral">{item.sourceLabel}</Badge>
                  {item.competencyName ? (
                    <span className="text-xs text-[var(--text-secondary)]">
                      {item.competencyName}
                    </span>
                  ) : null}
                </div>
                <p className="text-sm text-[var(--text-primary)]">{item.text}</p>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
