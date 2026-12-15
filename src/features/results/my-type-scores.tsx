// US 3.3.2 – one score per evaluation type (self, peer, mentor, technical,
// inventories). A hidden peer score shows no number; no level label.
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SYSTEM_MESSAGES } from "@/lib/system-messages";

import { formatScore } from "./calculate-results";
import { EVALUATION_TYPE_LABELS } from "./load-results";
import type { MyTypeScore } from "./my-period-scores";

type MyTypeScoresProps =
  | { typeScores: readonly MyTypeScore[]; errorMessage?: undefined }
  | { typeScores?: undefined; errorMessage: string };

export function MyTypeScores({ typeScores, errorMessage }: MyTypeScoresProps) {
  return (
    <section aria-labelledby="type-scores-heading">
      <Card>
        <CardHeader>
          <h2 id="type-scores-heading" className="text-lg font-semibold">
            Değerlendirme türlerine göre puanlar
          </h2>
        </CardHeader>
        <CardContent>
          {errorMessage !== undefined ? (
            <StatusMessage variant="error">
              {errorMessage}
            </StatusMessage>
          ) : typeScores.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">{SYSTEM_MESSAGES.noEvaluation}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Tür</TableHead>
                  <TableHead scope="col" className="text-right">
                    Puan (1–5)
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {typeScores.map((item) => (
                  <TableRow key={item.type}>
                    <TableHead scope="row" className="font-normal">
                      {EVALUATION_TYPE_LABELS[item.type] ?? item.type}
                    </TableHead>
                    <TableCell className="text-right tabular-nums">
                      {item.status === "scored" ? (
                        formatScore(item.score)
                      ) : (
                        <span className="text-[var(--text-secondary)]">{SYSTEM_MESSAGES.insufficientResponses}</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
