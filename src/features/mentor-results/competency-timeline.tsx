// "Yetkinlikler zaman içinde" (Gelişimim tab of the mentor, Efe 23 Ara): each competency's average per sprint and
// the change from its first to its last score. A sprint without a score shows "—", never 0. Server Component.
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Delta } from "@/components/ui-kit/change-bars";
import { formatScore } from "@/features/results/calculate-results";

import { type MentorJourney, metricValues, shortSprintLabels, totalChange } from "./mentor-journey";

const EMPTY = <span className="text-[var(--text-secondary)]">—</span>;

export function CompetencyTimeline({ journey }: { journey: MentorJourney }) {
  const labels = shortSprintLabels(journey.points.map((point) => point.label));
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle as="h2">Yetkinlikler zaman içinde</CardTitle>
      </CardHeader>
      <CardContent>
        {journey.competencies.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">Puanlı yetkinlik sonucu yok.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Yetkinlik</TableHead>
                {journey.points.map((point, index) => (
                  <TableHead key={point.periodId} numeric title={point.label}>
                    {labels[index]}
                  </TableHead>
                ))}
                <TableHead numeric>Toplam değişim</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {journey.competencies.map(({ id, name }) => {
                const values = metricValues(journey, id);
                const change = totalChange(values);
                return (
                  <TableRow key={id}>
                    <TableCell className="font-semibold">{name}</TableCell>
                    {values.map((value, index) => (
                      <TableCell key={journey.points[index]!.periodId} numeric>
                        {value === null ? EMPTY : formatScore(value)}
                      </TableCell>
                    ))}
                    <TableCell numeric>{change === null ? EMPTY : <Delta value={change} />}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
