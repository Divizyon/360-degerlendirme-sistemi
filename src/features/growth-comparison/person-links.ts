// Where a person in the people card leads: the same comparison, for that one person. Pure.
import type { GrowthComparison } from "./comparison";
import type { GrowthOptions } from "./load-growth-comparison";
import { buildGrowthHref, type ComparisonSide } from "./selection";

/**
 * Sprint comparison: the same two sprints. Term comparison: the person's last sprint in each term.
 * A person without a result in one of the sprints gets no link.
 */
export function personHrefs({ people, selection }: GrowthComparison, options: GrowthOptions): Record<string, string> {
  const sprintsOf = new Map(options.people.map((person) => [person.id, person.sprintIds]));
  const sprintFor = (side: ComparisonSide, sprintIds: readonly number[]): number | undefined => {
    if (side.kind !== "donem") return sprintIds.find((id) => id === side.sprintId);
    const inTerm = new Set(options.sprints.filter((row) => row.iterationId === side.iterationId).map((row) => row.id));
    return sprintIds.findLast((id) => inTerm.has(id));
  };
  return Object.fromEntries(
    (people?.changes ?? []).flatMap(({ id }) => {
      const sprintIds = sprintsOf.get(id) ?? [];
      const [first, second] = [sprintFor(selection.first, sprintIds), sprintFor(selection.second, sprintIds)];
      if (first === undefined || second === undefined) return [];
      const side = (sprintId: number) => ({ kind: "katilimci" as const, participantId: id, sprintId });
      return [[id, buildGrowthHref({ kind: "katilimci", first: side(first), second: side(second) })]];
    }),
  );
}
