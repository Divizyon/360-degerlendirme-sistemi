// Seviye listesinin salt okunur hâli (direktör): soluk form alanları yerine sade bir tablo.
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusMessage } from "@/components/ui/status-message";
import { SectionCard } from "@/components/ui-kit/section-card";

import { formatBound } from "./iteration-level-card";
import { findGaps, type IterationLevel, ITERATION_LEVEL_MESSAGES } from "./iteration-levels-rules";

/** Hiçbir seviyenin kapsamadığı aralıklar; düzenleyicide ve salt okunur tabloda aynı uyarı. */
export function LevelGapsWarning({ levels }: { levels: readonly IterationLevel[] }) {
  const gaps = levels.length > 0 ? findGaps(levels) : [];
  if (gaps.length === 0) return null;
  return (
    <StatusMessage variant="warning">
      Hiçbir seviyenin kapsamadığı puanlar var:{" "}
      {gaps.map((gap) => `${formatBound(gap.from)} – ${formatBound(gap.to)}`).join(", ")}. Bu aralığa düşen sprint
      puanında kartta &quot;{ITERATION_LEVEL_MESSAGES.outOfRange}&quot; yazar.
    </StatusMessage>
  );
}

export function IterationLevelsTable({ levels }: { levels: readonly IterationLevel[] }) {
  return (
    <SectionCard title="Seviyeler" description="Seviyeleri program ekibi düzenler.">
      {levels.length === 0 ? (
        <p className="text-sm text-[var(--text-secondary)]">{ITERATION_LEVEL_MESSAGES.noLevels}</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Seviye</TableHead>
              <TableHead numeric>Puan aralığı</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {levels.map((level) => (
              <TableRow key={level.label}>
                <TableCell className="font-semibold wrap-anywhere">{level.label}</TableCell>
                <TableCell numeric className="whitespace-nowrap">
                  {formatBound(level.minScore)} – {formatBound(level.maxScore)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <LevelGapsWarning levels={levels} />
    </SectionCard>
  );
}
