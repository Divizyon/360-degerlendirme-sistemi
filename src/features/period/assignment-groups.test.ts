import { describe, expect, it } from "vitest";

import { assignmentGroups } from "./assignment-groups";
import type { RelationProgress } from "./period-detail";

const row = (raterType: RelationProgress["raterType"], label: string, assigned: number, completed: number): RelationProgress => ({
  raterType,
  label,
  assigned,
  completed,
  percent: assigned === 0 ? 0 : Math.round((completed / assigned) * 100),
});

describe("assignmentGroups (Efe 23 Ara)", () => {
  it("keeps Öz and Akran alone and pairs the two-way relations, with share and completion", () => {
    const groups = assignmentGroups([
      row("self", "Öz", 14, 7),
      row("teammate", "Akran", 56, 14),
      row("mentor", "Mentor → Üye", 14, 0),
      row("member_to_mentor", "Üye → Mentor", 14, 14),
      row("program_team", "Program ekibi → Üye", 56, 0),
      row("member_to_program_team", "Üye → Program ekibi", 56, 28),
    ]);
    expect(groups.map((group) => `${group.label} ${group.assigned} %${group.share} ${group.completed}/${group.assigned}`)).toEqual([
      "Öz 14 %7 7/14",
      "Akran 56 %27 14/56",
      "Mentor ↔ Üye 28 %13 14/28",
      "Program ekibi ↔ Üye 112 %53 28/112",
    ]);
    expect(groups[2]?.directions).toEqual([
      { raterType: "mentor", label: "Mentor → Üye", assigned: 14 },
      { raterType: "member_to_mentor", label: "Üye → Mentor", assigned: 14 },
    ]);
  });

  it("leaves out groups without assignments and is empty without any", () => {
    expect(assignmentGroups([row("member_to_mentor", "Üye → Mentor", 3, 1)]).map((group) => group.key)).toEqual(["mentor"]);
    expect(assignmentGroups([])).toEqual([]);
  });
});
