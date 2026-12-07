"use client";

import { useRouter } from "next/navigation";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { SYSTEM_MESSAGES } from "@/lib/system-messages";

import type { OverallCompletionData } from "./completion";

export function OverallCompletionView({
  data,
}: {
  data: OverallCompletionData;
}) {
  const router = useRouter();
  const { periods, selectedPeriod, completion } = data;

  if (!selectedPeriod || !completion) {
    return (
      <section className="space-y-6" aria-labelledby="overall-completion-heading">
        <div>
          <h1 id="overall-completion-heading" className="text-2xl font-semibold">
            Değerlendirme İlerlemesi
          </h1>
          <p className="text-sm text-muted-foreground">
            Program genelindeki değerlendirme tamamlanma oranlarını dönem bazında takip edin.
          </p>
        </div>

        <Card>
          <CardContent className="py-8 text-center">
            <p className="text-sm text-muted-foreground">
              Görüntülenecek açık veya geçmiş değerlendirme dönemi bulunmuyor.
            </p>
          </CardContent>
        </Card>
      </section>
    );
  }

  function handlePeriodChange(event: React.ChangeEvent<HTMLSelectElement>) {
    const nextPeriodId = event.target.value;
    router.push(`/ilerleme?donem=${encodeURIComponent(nextPeriodId)}`);
  }

  return (
    <section className="space-y-6" aria-labelledby="overall-completion-heading">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 id="overall-completion-heading" className="text-2xl font-semibold">
            Değerlendirme İlerlemesi
          </h1>
          <p className="text-sm text-muted-foreground">
            Program genelindeki değerlendirme tamamlanma oranlarını dönem bazında takip edin.
          </p>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="period-select" className="block text-sm font-medium">
            Dönem
          </label>
          <select
            id="period-select"
            value={selectedPeriod.id}
            onChange={handlePeriodChange}
            className="h-9 min-w-56 rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {periods.map((period) => (
              <option key={period.id} value={period.id}>
                {period.title} ({period.statusLabel})
              </option>
            ))}
          </select>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{selectedPeriod.title}</CardTitle>
          <CardDescription>
            Durum: {selectedPeriod.statusLabel}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {completion.percent === null ? (
            <p className="text-base font-medium text-muted-foreground">
              {SYSTEM_MESSAGES.noAssignments}
            </p>
          ) : (
            <div className="space-y-3">
              <div className="flex items-baseline justify-between gap-4">
                <p className="text-3xl font-semibold tabular-nums">
                  %{completion.percent}
                </p>
                <p className="text-sm text-muted-foreground tabular-nums">
                  {completion.completed}/{completion.assigned} görev
                </p>
              </div>
              <div
                role="progressbar"
                aria-label="Değerlendirme tamamlama oranı"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={completion.percent}
                className="h-3 w-full overflow-hidden rounded bg-muted"
              >
                <div
                  className="h-full bg-foreground transition-all"
                  style={{ width: `${completion.percent}%` }}
                />
              </div>
            </div>
          )}

          <dl className="grid grid-cols-3 gap-4 border-t pt-4">
            <div>
              <dt className="text-xs text-muted-foreground">Atanan</dt>
              <dd className="text-xl font-semibold tabular-nums">
                {completion.assigned}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Tamamlanan</dt>
              <dd className="text-xl font-semibold tabular-nums">
                {completion.completed}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Kalan</dt>
              <dd className="text-xl font-semibold tabular-nums">
                {completion.remaining}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>
    </section>
  );
}
