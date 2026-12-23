// US 3.3.1 AC5 – the participant's published overall period score.
// Never shows 0 for a score that could not be computed, and shows no score
// when the peer score is hidden (it could be worked out from the overall).
// No level label (Tech Lead, 2026-12-08).
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { Gauge } from "@/components/ui-kit/gauge";

import { formatScore } from "./calculate-results";
import { MY_PERIOD_SCORE_MESSAGES, type MyOverallScore as MyOverallScoreValue } from "./my-period-scores";
import { WeightBreakdown } from "./weight-breakdown";
import type { WeightBreakdown as WeightBreakdownValue } from "./weight-breakdown-rows";

type MyOverallScoreProps =
  | {
      overall: MyOverallScoreValue;
      /** REV23: types and weights under the gauge; nothing is shown when null or left out. */
      breakdown?: WeightBreakdownValue | null;
      errorMessage?: undefined;
    }
  | { overall?: undefined; breakdown?: undefined; errorMessage: string };

export function MyOverallScore({ overall, breakdown, errorMessage }: MyOverallScoreProps) {
  return (
    <section aria-labelledby="overall-score-heading">
      <Card>
        <CardHeader>
          <CardTitle as="h2" id="overall-score-heading">
            Genel dönem puanı
          </CardTitle>
          {/* Project rule, not the prototype text: the stored score is the period type weights' weighted average. */}
          <p className="text-sm text-[var(--text-secondary)]">Dönemin değerlendirme türü ağırlıklarıyla hesaplanır</p>
        </CardHeader>
        <CardContent>
          {errorMessage !== undefined ? (
            <StatusMessage variant="error">
              {errorMessage}
            </StatusMessage>
          ) : overall.status === "scored" ? (
            <div className="flex flex-col items-center">
              <Gauge value={overall.score} label="Genel dönem puanı" valueText={`${formatScore(overall.score)} / 5`} className="w-full max-w-[260px]" />
              <p className="-mt-3 font-heading text-display font-semibold tabular-nums">
                {formatScore(overall.score)}
                <span className="ml-1 text-base font-normal text-[var(--text-secondary)]">/ 5</span>
              </p>
            </div>
          ) : (
            <p className="text-sm text-[var(--text-secondary)]">
              {overall.status === "hidden"
                ? MY_PERIOD_SCORE_MESSAGES.overallHidden
                : MY_PERIOD_SCORE_MESSAGES.overallNotComputed}
            </p>
          )}
          {errorMessage === undefined && breakdown ? (
            <WeightBreakdown breakdown={breakdown} className="mt-5 border-t border-[var(--border-default)] pt-4" />
          ) : null}
        </CardContent>
      </Card>
    </section>
  );
}
