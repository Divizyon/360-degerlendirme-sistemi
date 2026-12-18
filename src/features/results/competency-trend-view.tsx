"use client";

import { useState } from "react";
import { ArrowDownRight, ArrowUpRight, ChartLine, Minus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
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
import { SYSTEM_MESSAGES } from "@/lib/system-messages";
import { selectClassName } from "@/features/period/form-styles";
import { cn } from "@/lib/utils";

import {
  formatScoreValue,
  formatSignedDelta,
  INCOMPARABLE_LABEL,
} from "./comparison-shared";
import {
  INCOMPARABLE_BELOW_THRESHOLD_LABEL,
  type CompetencyTrendData,
  type TrendSeriesPoint,
} from "./competency-trend";
import { TrendDetailCards, TrendKpis } from "./competency-trend-overview";
import { pairPoints, trendPairs, type TrendPairId } from "./competency-trend-pairs";

// Design Rules Section 7: fixed source colors from theme tokens.
const TREND_CHART_CONFIG = {
  self: {
    label: "Öz değerlendirme",
    color: "var(--chart-self)",
  },
  peer: {
    label: "Ekip arkadaşları (akran)",
    color: "var(--chart-peer)",
  },
  mentor: {
    label: "Mentor",
    color: "var(--chart-mentor)",
  },
  programTeam: {
    label: "Program yürütücüsü",
    color: "var(--chart-lead)",
  },
} satisfies ChartConfig;

type TrendChartKey = keyof typeof TREND_CHART_CONFIG;

const SERIES_ORDER = Object.keys(TREND_CHART_CONFIG) as TrendChartKey[];

export function CompetencyTrendView({ data }: { data: CompetencyTrendData }) {
  const router = useRouter();
  const {
    canSelectParticipant,
    participants,
    selectedParticipant,
    competencies,
    selectedCompetency,
    points,
  } = data;
  // Prototype: compared period pair and legend toggles are view state only (no new query).
  const [pairId, setPairId] = useState<TrendPairId>("first-last");
  const [hiddenSeries, setHiddenSeries] = useState<ReadonlySet<TrendChartKey>>(new Set());
  const pairs = trendPairs(points);
  const pair = pairPoints(points, pairId);

  function toggleSeries(key: TrendChartKey) {
    setHiddenSeries((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function navigate(next: { participantId?: string; competencyId?: string }) {
    const params = new URLSearchParams();
    const pid = next.participantId ?? selectedParticipant.id;
    const cid = next.competencyId ?? selectedCompetency?.id ?? "";
    if (canSelectParticipant && pid) params.set("katilimci", pid);
    if (cid) params.set("yetkinlik", cid);
    const query = params.toString();
    router.push(
      query ? `/karsilastirma/gelisim?${query}` : "/karsilastirma/gelisim",
    );
  }

  const chartData = points.map((point) => ({
    label: `${point.periodTitle} (${point.dateLabel})`,
    shortLabel: point.periodTitle,
    self: point.self.score,
    peer: point.peer.score,
    mentor: point.mentor.score,
    programTeam: point.programTeam.score,
  }));

  return (
    <section
      className="space-y-6"
      aria-labelledby="competency-trend-heading"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 id="competency-trend-heading">
            Dönemsel yetkinlik gelişimi
          </h1>
          <p className="text-sm text-muted-foreground">
            Başlangıç envanteri dahil, dönemler arası yetkinlik değişimi.
          </p>
        </div>

      </div>

      <Card>
        <CardContent className="flex flex-wrap items-end gap-4">
          <p className="text-sm text-[var(--text-secondary)]">
            {selectedParticipant.name} · {points.length} dönem
            {points.length > 0 ? ` · ${points[0].periodTitle} → ${points[points.length - 1].periodTitle}` : ""}
          </p>
          {pairs.length > 1 ? (
            <div
              role="group"
              aria-label="Karşılaştırılan dönemler"
              className="inline-flex gap-0.5 rounded-[var(--radius-card)] bg-[var(--bg-muted)] p-1"
            >
              {pairs.map((option) => {
                const selected = option.id === pairId;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setPairId(option.id)}
                    className={cn(
                      "cursor-pointer rounded-[var(--radius-button)] px-3.5 py-1.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]",
                      selected
                        ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          ) : null}
        <div className="ml-auto flex flex-wrap items-end gap-3">
          {canSelectParticipant && participants.length > 0 && (
            <div className="space-y-1.5">
              <label
                htmlFor="trend-participant-select"
                className="block text-sm font-medium"
              >
                Katılımcı
              </label>
              <select
                id="trend-participant-select"
                value={selectedParticipant.id}
                onChange={(e) => navigate({ participantId: e.target.value })}
                className={cn(selectClassName, "min-w-44")}
              >
                {participants.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {competencies.length > 0 && (
            <div className="space-y-1.5">
              <label
                htmlFor="trend-competency-select"
                className="block text-sm font-medium"
              >
                Yetkinlik
              </label>
              <select
                id="trend-competency-select"
                value={selectedCompetency?.id ?? ""}
                onChange={(e) => navigate({ competencyId: e.target.value })}
                className={cn(selectClassName, "min-w-52")}
              >
                {competencies.map((comp) => (
                  <option key={comp.id} value={comp.id}>
                    {comp.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
        </CardContent>
      </Card>

      {!selectedCompetency || points.length === 0 ? (
        <EmptyState
          icon={<ChartLine />}
          title="Henüz gelişim verisi yok"
          description="Seçilen katılımcı henüz yayımlanmış bir dönemde değerlendirilmedi. İlk sonuçlar yayımlandığında gelişim eğrisi burada oluşacak."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link href="/aktarim/baslangic-envanteri" className={buttonVariants({ variant: "ghost" })}>
                Envanter aktar
              </Link>
              <Link href="/donemler" className={buttonVariants()}>
                Dönemlere git
              </Link>
            </div>
          }
        />
      ) : (
        <>
          <TrendKpis points={pair} />

          <Card>
            <CardHeader>
              <CardTitle as="h2">{selectedCompetency.name}</CardTitle>
              <CardDescription>
                Puan ekseni 0–5 aralığındadır. Eksik veya karşılaştırılamayan dönemlerde çizgi kesilir.
                Kaynakları açıp kapatmak için lejanta tıkla.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {/* Design Rules Section 7: legend visible at the top of the chart; prototype: click toggles a series. */}
              <div role="group" aria-label="Grafikteki kaynaklar" className="mb-3 flex flex-wrap justify-center gap-2">
                {SERIES_ORDER.map((key) => {
                  const shown = !hiddenSeries.has(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={shown}
                      onClick={() => toggleSeries(key)}
                      className={cn(
                        "inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-default)] px-3 py-1 text-xs font-semibold transition-opacity focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]",
                        shown ? "text-[var(--text-primary)]" : "text-[var(--text-secondary)] line-through opacity-50",
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className="size-2.5 rounded-full"
                        style={{ background: TREND_CHART_CONFIG[key].color }}
                      />
                      {TREND_CHART_CONFIG[key].label}
                    </button>
                  );
                })}
              </div>
              <ChartContainer
                config={TREND_CHART_CONFIG}
                className="min-h-[280px] w-full"
              >
                <LineChart
                  data={chartData}
                  margin={{ top: 12, right: 16, left: 0, bottom: 8 }}
                >
                  <CartesianGrid vertical={false} />
                  <XAxis
                    dataKey="shortLabel"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={8}
                  />
                  {/* Design Rules Section 7: score axis starts at 0 and is never clipped. */}
                  <YAxis
                    domain={[0, 5]}
                    ticks={[0, 1, 2, 3, 4, 5]}
                    tickLine={false}
                    axisLine={false}
                    width={32}
                  />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  {/* AC4: connectNulls={false} breaks the line on missing/incomparable periods. */}
                  <Line
                    type="monotone"
                    dataKey="self"
                    hide={hiddenSeries.has("self")}
                    stroke="var(--color-self)"
                    strokeWidth={2}
                    dot={{ r: 4 }}
                    connectNulls={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="peer"
                    hide={hiddenSeries.has("peer")}
                    stroke="var(--color-peer)"
                    strokeWidth={2}
                    dot={{ r: 4 }}
                    connectNulls={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="mentor"
                    hide={hiddenSeries.has("mentor")}
                    stroke="var(--color-mentor)"
                    strokeWidth={2}
                    dot={{ r: 4 }}
                    connectNulls={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="programTeam"
                    hide={hiddenSeries.has("programTeam")}
                    stroke="var(--color-programTeam)"
                    strokeWidth={2}
                    strokeDasharray="5 4"
                    dot={{ r: 4 }}
                    connectNulls={false}
                  />
                </LineChart>
              </ChartContainer>
            </CardContent>
          </Card>

          <TrendDetailCards points={points} pair={pair} />

          <Card>
            <CardHeader>
              <CardTitle as="h2">Dönem bazında puan ve değişimler</CardTitle>
              <CardDescription>
                Tarih sırasıyla tüm dönemler, kaynaklar ve önceki döneme göre değişimler.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableCaption className="sr-only">
                  {selectedCompetency.name} dönemsel puan tablosu
                </TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">Dönem</TableHead>
                    <TableHead scope="col">Kaynak & Tarih</TableHead>
                    <TableHead scope="col" numeric>
                      Öz (1–5)
                    </TableHead>
                    <TableHead scope="col" numeric>
                      Akran (1–5)
                    </TableHead>
                    <TableHead scope="col" numeric>
                      Mentor (1–5)
                    </TableHead>
                    <TableHead scope="col" numeric>
                      Program yürütücüsü (1–5)
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {points.map((point) => (
                    <TableRow key={point.periodId}>
                      <TableCell className="font-medium">
                        {point.periodTitle}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground tabular-nums">
                        {point.sourceLabel} · {point.dateLabel}
                      </TableCell>
                      <TableCell numeric>
                        <TrendSeriesCell point={point.self} />
                      </TableCell>
                      <TableCell numeric>
                        <TrendSeriesCell point={point.peer} />
                      </TableCell>
                      <TableCell numeric>
                        <TrendSeriesCell point={point.mentor} />
                      </TableCell>
                      <TableCell numeric>
                        <TrendSeriesCell point={point.programTeam} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </section>
  );
}

function TrendSeriesCell({ point }: { point: TrendSeriesPoint }) {
  if (point.status === "below_threshold") {
    return (
      <Badge variant="neutral">{INCOMPARABLE_BELOW_THRESHOLD_LABEL}</Badge>
    );
  }
  if (point.status === "hidden") {
    return (
      <Badge variant="neutral">{SYSTEM_MESSAGES.insufficientResponses}</Badge>
    );
  }
  if (point.status === "scale_mismatch") {
    return <Badge variant="warning">{INCOMPARABLE_LABEL}</Badge>;
  }
  if (point.status === "missing" || point.score === null) {
    return <Badge variant="neutral">Veri yok</Badge>;
  }

  return (
    <div className="flex flex-col items-end gap-0.5">
      <span className="font-semibold tabular-nums">
        {formatScoreValue(point.score)}
      </span>
      {point.deltaFromPrevious !== null && (
        <span className="inline-flex items-center gap-0.5 text-xs tabular-nums text-muted-foreground">
          {point.deltaFromPrevious > 0 ? (
            <ArrowUpRight
              className="size-3.5 text-[var(--status-success-fg)]"
              aria-hidden="true"
            />
          ) : point.deltaFromPrevious < 0 ? (
            <ArrowDownRight
              className="size-3.5 text-[var(--status-error-fg)]"
              aria-hidden="true"
            />
          ) : (
            <Minus className="size-3.5" aria-hidden="true" />
          )}
          {formatSignedDelta(point.deltaFromPrevious)}
        </span>
      )}
    </div>
  );
}
