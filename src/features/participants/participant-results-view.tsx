// Server Component for /katilimcilar/[participantId] results page.
// Uses the same layout for both "Sprint sonuçları" and "Sprintten bağımsız" tabs.
import { ArrowLeft, ClipboardList, Lock } from "lucide-react";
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
import { MeterBar } from "@/components/ui-kit/meter-bar";
import { SoftGetForm } from "@/components/ui-kit/soft-get-form";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { selectClassName } from "@/features/period/form-styles";
import { formatScore, RELATIONS } from "@/features/results/calculate-results";
import { SYSTEM_MESSAGES } from "@/lib/system-messages";
import {
  SEGMENTED_RAIL_CLASS,
  segmentedButtonClass,
} from "@/lib/ui-kit/segmented";
import { cn } from "@/lib/utils";

import { buildDirectoryHref } from "./directory";
import {
  buildParticipantPageHref,
  levelBandMarkerPercent,
  RELATION_CARD_META,
  type ParticipantCompetencyDetailRow,
  type ParticipantDetailParams,
  type ParticipantInventorySectionItem,
  type ParticipantLevelBandItem,
  type ParticipantRelationCard,
  type ParticipantSprintResultsData,
} from "./participant-results";

const RELATION_BAR_COLORS: Record<ParticipantRelationCard["relation"], string> = {
  self: "var(--chart-self)",
  teammate: "var(--chart-team)",
  mentor: "var(--chart-mentor)",
  program_team: "var(--chart-admin)",
};

export function ParticipantResultsView({
  data,
  params,
}: {
  data: ParticipantSprintResultsData;
  params: ParticipantDetailParams;
}) {
  const backHref = buildDirectoryHref(params.directoryFilters);
  const sprintTabHref = buildParticipantPageHref(data.participant.id, {
    directoryFilters: params.directoryFilters,
    viewTab: "sprint",
  });
  const standaloneTabHref = buildParticipantPageHref(data.participant.id, {
    directoryFilters: params.directoryFilters,
    viewTab: "bagimsiz",
  });

  return (
    <section className="space-y-6" aria-labelledby="participant-results-heading">
      <div className="space-y-3">
        <nav aria-label="Sayfa yolu" className="text-sm text-[var(--text-secondary)]">
          <Link href={backHref} className="hover:text-[var(--text-primary)] hover:underline">
            Katılımcılar
          </Link>
          <span className="mx-2" aria-hidden="true">
            /
          </span>
          <span className="text-[var(--text-primary)]">{data.participant.fullName}</span>
        </nav>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <span
              aria-hidden="true"
              className="grid size-12 shrink-0 place-items-center rounded-full bg-[var(--bg-card)] text-base font-semibold text-[var(--text-primary)]"
            >
              {data.participant.initials}
            </span>
            <h1 id="participant-results-heading" className="truncate">
              {data.participant.fullName}
            </h1>
          </div>

          <Link
            href={backHref}
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "inline-flex items-center gap-1.5",
            )}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Katılımcı listesine dön
          </Link>
        </div>
      </div>

      <nav aria-label="Sonuç görünümü" className={SEGMENTED_RAIL_CLASS}>
        <Link
          href={sprintTabHref}
          scroll={false}
          aria-current={params.viewTab === "sprint" ? "page" : undefined}
          className={segmentedButtonClass(params.viewTab === "sprint")}
        >
          Sprint sonuçları
        </Link>
        <Link
          href={standaloneTabHref}
          scroll={false}
          aria-current={params.viewTab === "bagimsiz" ? "page" : undefined}
          className={segmentedButtonClass(params.viewTab === "bagimsiz")}
        >
          Sprintten bağımsız
        </Link>
      </nav>

      <ResultsPeriodSection data={data} params={params} />
    </section>
  );
}

function ResultsPeriodSection({
  data,
  params,
}: {
  data: ParticipantSprintResultsData;
  params: ParticipantDetailParams;
}) {
  if (data.periods.length === 0 || !data.selectedPeriod) {
    return (
      <EmptyState
        icon={<ClipboardList />}
        titleAs="h2"
        title={
          params.viewTab === "bagimsiz"
            ? "Sprintten bağımsız sonuç bulunmuyor"
            : "Sprint sonucu bulunmuyor"
        }
        description={
          params.viewTab === "bagimsiz"
            ? "Bu katılımcının dahil olduğu sprintten bağımsız bir değerlendirme dönemi yok."
            : "Bu katılımcının dahil olduğu bir sprint değerlendirme dönemi yok."
        }
      />
    );
  }

  const period = data.selectedPeriod;
  const isStandalone = params.viewTab === "bagimsiz";
  const periodLabel = isStandalone
    ? period.title
    : (period.sprintName ?? period.title);

  const summaryHref = buildParticipantPageHref(data.participant.id, {
    directoryFilters: params.directoryFilters,
    viewTab: params.viewTab,
    periodId: period.id,
    subTab: "ozet",
  });
  const detailHref = buildParticipantPageHref(data.participant.id, {
    directoryFilters: params.directoryFilters,
    viewTab: params.viewTab,
    periodId: period.id,
    subTab: "ayrinti",
  });

  return (
    <div className="space-y-6">
      <SoftGetForm
        action={`/katilimcilar/${encodeURIComponent(data.participant.id)}`}
        className="flex flex-wrap items-end gap-3"
      >
        {isStandalone ? (
          <input type="hidden" name="gorunum" value="bagimsiz" />
        ) : null}
        {params.directoryFilters.iterationId ? (
          <input
            type="hidden"
            name="donem"
            value={params.directoryFilters.iterationId}
          />
        ) : null}
        {params.directoryFilters.sprintId ? (
          <input
            type="hidden"
            name="sprint"
            value={params.directoryFilters.sprintId}
          />
        ) : null}
        {params.directoryFilters.teamId ? (
          <input
            type="hidden"
            name="ekip"
            value={params.directoryFilters.teamId}
          />
        ) : null}
        {params.directoryFilters.query ? (
          <input type="hidden" name="ara" value={params.directoryFilters.query} />
        ) : null}
        {params.subTab === "ayrinti" ? (
          <input type="hidden" name="sekme" value="ayrinti" />
        ) : null}

        <div className="min-w-60 space-y-1.5">
          <label htmlFor="participant-period-select" className="block text-sm font-semibold">
            Değerlendirme dönemi
          </label>
          <select
            key={`${params.viewTab}-${period.id}`}
            id="participant-period-select"
            name="degerlendirme"
            defaultValue={period.id}
            className={selectClassName}
          >
            {data.periods.map((item) => (
              <option key={item.id} value={item.id}>
                {isStandalone ? item.title : (item.sprintName ?? item.title)}
                {item.resultStatus === "published" ? " (Yayımlandı)" : " (Yayımlanmadı)"}
              </option>
            ))}
          </select>
        </div>

        <Button type="submit" variant="secondary">
          Göster
        </Button>
      </SoftGetForm>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <InfoCard label="Dönemdeki squad" value={period.teamName ?? "—"} />
        <InfoCard label="Değerlendirme dönemi" value={periodLabel} />
        <InfoCard
          label="Sonuç durumu"
          value={
            <Badge variant={data.isPublished ? "success" : "warning"}>
              {data.isPublished ? "Yayımlandı" : "Yayımlanmadı"}
            </Badge>
          }
        />
        <Card className="border-[var(--accent-default)] bg-[var(--accent-subtle)]">
          <CardContent className="space-y-1">
            <p className="text-xs font-semibold text-[var(--accent-text)]">
              Kişisel seviye
            </p>
            {data.isPublished && data.level ? (
              <>
                <p className="font-heading text-h3 font-semibold text-[var(--text-primary)]">
                  {data.level.ordinal !== null
                    ? `Seviye ${data.level.ordinal}`
                    : data.level.label}
                </p>
                <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                  {data.level.ordinal !== null
                    ? `${data.level.label} · ${data.level.rangeLabel}`
                    : data.level.rangeLabel}
                </p>
              </>
            ) : (
              <p className="font-heading text-h3 font-semibold text-[var(--text-secondary)]">
                —
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {!data.isPublished ? (
        <EmptyState
          icon={<Lock />}
          titleAs="h2"
          title="Bu dönemin sonucu henüz yayımlanmadı."
          description="Sonuçlar yayımlandığında puan özeti ve ayrıntılar burada görünür."
        />
      ) : (
        <>
          <nav
            aria-label={isStandalone ? "Bağımsız sonuç bölümü" : "Sprint sonuç bölümü"}
            className={SEGMENTED_RAIL_CLASS}
          >
            <Link
              href={summaryHref}
              scroll={false}
              aria-current={params.subTab === "ozet" ? "page" : undefined}
              className={segmentedButtonClass(params.subTab === "ozet")}
            >
              Sonuç özeti
            </Link>
            <Link
              href={detailHref}
              scroll={false}
              aria-current={params.subTab === "ayrinti" ? "page" : undefined}
              className={segmentedButtonClass(params.subTab === "ayrinti")}
            >
              Puan ayrıntısı
            </Link>
          </nav>

          {data.isInventory ? (
            params.subTab === "ayrinti" ? (
              <InventoryDetailsTable
                sections={data.inventorySections}
                overall={data.overall}
              />
            ) : (
              <InventorySummaryContent
                overall={data.overall}
                sections={data.inventorySections}
              />
            )
          ) : params.subTab === "ayrinti" ? (
            <CompetencyDetailsTable
              rows={data.competencyDetails}
              relationCards={data.relationCards}
              overall={data.overall}
            />
          ) : (
            <div className="space-y-6">
              <OverallScoreCard
                overall={data.overall}
                levelBand={data.levelBand}
              />

              <section aria-labelledby="relation-cards-heading" className="space-y-3">
                <h2 id="relation-cards-heading">Değerlendirme türü puanları</h2>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {data.relationCards.map((card) => (
                    <Card key={card.relation}>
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
                              ? SYSTEM_MESSAGES.insufficientResponses
                              : SYSTEM_MESSAGES.noEvaluation}
                          </p>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </section>

              <Card>
                <CardHeader>
                  <CardTitle as="h2">Yetkinlik puanları</CardTitle>
                  <CardDescription>
                    Tür ağırlıkları uygulanmış kişisel yetkinlik sonuçları
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {data.competencies.length === 0 ? (
                    <p className="text-sm text-[var(--text-secondary)]">
                      {SYSTEM_MESSAGES.noEvaluation}
                    </p>
                  ) : (
                    <ul className="space-y-4">
                      {data.competencies.map((item) => (
                        <li key={item.competencyId} className="space-y-1.5">
                          <div className="flex items-center justify-between gap-3">
                            <span className="font-medium text-[var(--text-primary)]">
                              {item.competencyName}
                            </span>
                            {item.hidden ? (
                              <span className="text-sm text-[var(--text-secondary)]">
                                {SYSTEM_MESSAGES.insufficientResponses}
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
            </div>
          )}
        </>
      )}
    </div>
  );
}

function InventorySummaryContent({
  overall,
  sections,
}: {
  overall: ParticipantSprintResultsData["overall"];
  sections: readonly ParticipantInventorySectionItem[];
}) {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle as="h2">Envanter genel puanı</CardTitle>
          <CardDescription>
            Bu envanter dönemine ait kişisel genel puan.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {overall.status === "scored" ? (
            <p className="font-heading text-display font-semibold text-[var(--text-primary)] tabular-nums">
              {formatScore(overall.score)}
              <span className="ml-1.5 text-base font-normal text-[var(--text-secondary)]">
                / 5
              </span>
            </p>
          ) : (
            <p className="text-sm text-[var(--text-secondary)]">
              {SYSTEM_MESSAGES.noEvaluation}
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle as="h2">Bölüm puanları</CardTitle>
          <CardDescription>
            Envanter bölümleri bazında kişisel puanlar
          </CardDescription>
        </CardHeader>
        <CardContent>
          {sections.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">
              {SYSTEM_MESSAGES.noEvaluation}
            </p>
          ) : (
            <ul className="space-y-4">
              {sections.map((item) => (
                <li key={item.section} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-medium text-[var(--text-primary)]">
                      {item.section}
                    </span>
                    {item.score !== null ? (
                      <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                        {formatScore(item.score)} / 5
                      </span>
                    ) : (
                      <span className="text-sm text-[var(--text-secondary)]">—</span>
                    )}
                  </div>
                  {item.score !== null ? (
                    <MeterBar size="md" percent={(item.score / 5) * 100} />
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function InventoryDetailsTable({
  sections,
  overall,
}: {
  sections: readonly ParticipantInventorySectionItem[];
  overall: ParticipantSprintResultsData["overall"];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">Puan ayrıntısı</CardTitle>
        <CardDescription>
          Envanter bölümleri bazında puanlar.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {sections.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">
            {SYSTEM_MESSAGES.noEvaluation}
          </p>
        ) : (
          <Table>
            <TableCaption className="sr-only">
              Envanter bölüm bazında puan ayrıntısı
            </TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Bölüm</TableHead>
                <TableHead scope="col" numeric>
                  Puan (1–5)
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sections.map((item) => (
                <TableRow key={item.section}>
                  <TableHead scope="row" className="font-medium">
                    {item.section}
                  </TableHead>
                  <TableCell numeric className="tabular-nums">
                    {item.score !== null ? formatScore(item.score) : "—"}
                  </TableCell>
                </TableRow>
              ))}
              <TableRow className="border-t-2 border-[var(--border-card)] bg-[var(--bg-card)] font-semibold">
                <TableHead scope="row" className="font-semibold">
                  Toplam
                </TableHead>
                <TableCell numeric className="font-semibold tabular-nums">
                  {overall.status === "scored" ? formatScore(overall.score) : "—"}
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

function CompetencyDetailsTable({
  rows,
  relationCards,
  overall,
}: {
  rows: readonly ParticipantCompetencyDetailRow[];
  relationCards: readonly ParticipantRelationCard[];
  overall: ParticipantSprintResultsData["overall"];
}) {
  const cardByRelation = new Map(relationCards.map((card) => [card.relation, card]));

  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">Puan ayrıntısı</CardTitle>
        <CardDescription>
          Yetkinlik ve değerlendirme türü bazında puanlar. Akran eşiğinin altındaki
          satırlar anonimlik gereği gizlenir.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">
            {SYSTEM_MESSAGES.noEvaluation}
          </p>
        ) : (
          <Table>
            <TableCaption className="sr-only">
              Yetkinlik ve değerlendirme türü bazında puan ayrıntısı
            </TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Yetkinlik</TableHead>
                {RELATIONS.map((relation) => (
                  <TableHead key={relation} scope="col" numeric>
                    {RELATION_CARD_META[relation].label}
                  </TableHead>
                ))}
                <TableHead scope="col" numeric>
                  Ağırlıklı
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.competencyId}>
                  <TableHead scope="row" className="font-medium">
                    {row.competencyName}
                  </TableHead>
                  {row.cells.map((cell) => (
                    <TableCell key={cell.relation} numeric className="tabular-nums">
                      {cell.status === "scored" ? (
                        formatScore(cell.score)
                      ) : (
                        <span className="text-sm text-[var(--text-secondary)]">
                          {cell.status === "hidden"
                            ? SYSTEM_MESSAGES.insufficientResponses
                            : "—"}
                        </span>
                      )}
                    </TableCell>
                  ))}
                  <TableCell numeric className="font-semibold tabular-nums">
                    {row.hidden ? (
                      <span className="text-sm font-normal text-[var(--text-secondary)]">
                        {SYSTEM_MESSAGES.insufficientResponses}
                      </span>
                    ) : row.weightedScore !== null ? (
                      formatScore(row.weightedScore)
                    ) : (
                      "—"
                    )}
                  </TableCell>
                </TableRow>
              ))}
              <TableRow className="border-t-2 border-[var(--border-card)] bg-[var(--bg-card)] font-semibold">
                <TableHead scope="row" className="font-semibold">
                  Toplam
                </TableHead>
                {RELATIONS.map((relation) => {
                  const card = cardByRelation.get(relation);
                  const value =
                    card && card.status === "scored" && card.score !== null
                      ? formatScore(card.score)
                      : "—";
                  return (
                    <TableCell
                      key={relation}
                      numeric
                      className="font-semibold tabular-nums"
                    >
                      {value}
                    </TableCell>
                  );
                })}
                <TableCell numeric className="font-semibold tabular-nums">
                  {overall.status === "scored" ? formatScore(overall.score) : "—"}
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

function InfoCard({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <Card>
      <CardContent className="space-y-1">
        <p className="text-xs font-semibold text-[var(--text-secondary)]">{label}</p>
        <div className="font-heading text-h3 font-semibold text-[var(--text-primary)]">
          {value}
        </div>
      </CardContent>
    </Card>
  );
}

function OverallScoreCard({
  overall,
  levelBand,
}: {
  overall: ParticipantSprintResultsData["overall"];
  levelBand: readonly ParticipantLevelBandItem[];
}) {
  const markerLeft =
    overall.status === "scored"
      ? levelBandMarkerPercent(overall.score, levelBand)
      : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">Genel 360° puanı</CardTitle>
        <CardDescription>
          Dönem türü ağırlıklarıyla hesaplanan kişisel değerlendirme özeti.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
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
              ? SYSTEM_MESSAGES.insufficientResponses
              : "Genel puan yok: ağırlığı olan türlerden en az birinin puanı eksik."}
          </p>
        )}

        {levelBand.length > 0 ? (
          <div className="space-y-2">
            <div className="relative pt-3">
              <div
                className="grid gap-1"
                style={{
                  gridTemplateColumns: `repeat(${levelBand.length}, minmax(0, 1fr))`,
                }}
              >
                {levelBand.map((item) => (
                  <div
                    key={item.id}
                    className={cn(
                      "rounded-[var(--radius-card)] border px-2 py-2 text-center text-xs transition-colors",
                      item.isCurrent
                        ? "border-[var(--accent-default)] bg-[var(--accent-subtle)] font-semibold text-[var(--text-primary)]"
                        : "border-[var(--border-default)] bg-[var(--bg-card)] text-[var(--text-secondary)]",
                    )}
                  >
                    <span className="block font-semibold">{item.shortCode}</span>
                    <span className="block truncate">{item.label}</span>
                  </div>
                ))}
              </div>
              {markerLeft !== null ? (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 size-3 -translate-x-1/2 rounded-full border-2 border-[var(--bg-surface)] bg-[var(--accent-default)]"
                  style={{ left: `${markerLeft}%` }}
                />
              ) : null}
            </div>
            <div className="flex justify-between text-xs text-[var(--text-secondary)] tabular-nums">
              <span>{formatScore(levelBand[0].minScore)}</span>
              <span>{formatScore(levelBand[levelBand.length - 1].maxScore)}</span>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
