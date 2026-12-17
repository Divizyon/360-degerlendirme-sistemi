// US 3.3.1 AC5 – the participant's published overall period score.
// Never shows 0 for a score that could not be computed, and shows no score
// when the peer score is hidden (it could be worked out from the overall).
// No level label (Tech Lead, 2026-12-08).
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";

import { formatScore } from "./calculate-results";
import { MY_PERIOD_SCORE_MESSAGES, type MyOverallScore as MyOverallScoreValue } from "./my-period-scores";

type MyOverallScoreProps =
  | { overall: MyOverallScoreValue; errorMessage?: undefined }
  | { overall?: undefined; errorMessage: string };

export function MyOverallScore({ overall, errorMessage }: MyOverallScoreProps) {
  return (
    <section aria-labelledby="overall-score-heading">
      <Card>
        <CardHeader>
          <CardTitle as="h2" id="overall-score-heading">
            Genel dönem puanı
          </CardTitle>
        </CardHeader>
        <CardContent>
          {errorMessage !== undefined ? (
            <StatusMessage variant="error">
              {errorMessage}
            </StatusMessage>
          ) : overall.status === "scored" ? (
            <p className="font-heading text-display font-semibold tabular-nums">
              {formatScore(overall.score)}
              <span className="ml-1 text-base font-normal text-[var(--text-secondary)]">/ 5</span>
            </p>
          ) : (
            <p className="text-sm text-[var(--text-secondary)]">
              {overall.status === "hidden"
                ? MY_PERIOD_SCORE_MESSAGES.overallHidden
                : MY_PERIOD_SCORE_MESSAGES.overallNotComputed}
            </p>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
