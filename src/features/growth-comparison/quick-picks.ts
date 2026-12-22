// Ready-made choices above the picker. Pure: only offers what the published results allow.
import type { GrowthOptions } from "./load-growth-comparison";
import type { Selection } from "./selection";

export type QuickPick = { label: string; selection: Selection };

export function quickPicks(current: Selection, options: GrowthOptions): QuickPick[] {
  const { sprints, teams, people } = options;
  const [first, previous, last] = [sprints.at(0), sprints.at(-2), sprints.at(-1)];

  if (current.kind === "sprint") {
    if (!first || !previous || !last) return [];
    const side = (sprintId: number, teamId: number | null = null) => ({ kind: "sprint" as const, sprintId, teamId });
    return [
      { label: "Son iki sprint", selection: { kind: "sprint", first: side(previous.id), second: side(last.id) } },
      ...(first.id === previous.id
        ? []
        : [{ label: "İlk ve son sprint", selection: { kind: "sprint" as const, first: side(first.id), second: side(last.id) } }]),
      ...(teams.length < 2
        ? []
        : [
            {
              label: "İki farklı ekip",
              selection: { kind: "sprint" as const, first: side(last.id, teams[0].id), second: side(last.id, teams[1].id) },
            },
          ]),
    ];
  }

  if (current.first.kind === "katilimci") {
    const { participantId } = current.first;
    const person = people.find((row) => row.id === participantId);
    if (!person) return [];
    const side = (id: string, sprintId: number) => ({ kind: "katilimci" as const, participantId: id, sprintId });
    const [start, end] = [person.sprintIds.at(0), person.sprintIds.at(-1)];
    if (start === undefined || end === undefined) return [];
    const other = people.find((row) => row.id !== person.id && row.sprintIds.includes(end));
    return [
      ...(start === end
        ? []
        : [
            {
              label: "Aynı kişi, ilk ve son sprint",
              selection: { kind: "katilimci" as const, first: side(person.id, start), second: side(person.id, end) },
            },
          ]),
      ...(other
        ? [
            {
              label: "İki farklı kişi, aynı sprint",
              selection: { kind: "katilimci" as const, first: side(person.id, end), second: side(other.id, end) },
            },
          ]
        : []),
    ];
  }
  return [];
}
