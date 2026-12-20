import { describe, expect, it } from "vitest";

import { buildAssignments } from "./assignments";
import { EVALUATION_TYPES } from "./evaluation-types";
import {
  estimatePeerCount,
  estimateSprintAssignments,
  estimateSquadTypeCount,
  orderSelectedTypes,
  type SprintWizardSprint,
} from "./sprint-wizard-assignments";

const ALL_TYPES = EVALUATION_TYPES.map((type) => type.key);

// Local Sprint 3 ("Marketplace") squad periods: counted from deg360.assignments
// (removed_at is null). Per squad: participants (leads included), leads, mentors.
const SPRINT_3: SprintWizardSprint = {
  id: 11,
  name: "Marketplace",
  participantCount: 46,
  leadCount: 5,
  mentorCount: 6,
  squads: [
    { participantCount: 13, leadCount: 2, mentorCount: 2 }, // Divizyon Günlüğü
    { participantCount: 10, leadCount: 1, mentorCount: 1 }, // 360° Değerlendirme
    { participantCount: 9, leadCount: 1, mentorCount: 2 }, // Marketplace
    { participantCount: 14, leadCount: 1, mentorCount: 1 }, // Program İzleme
  ],
};

describe("estimateSquadTypeCount", () => {
  // Real counts of the squad "Divizyon Günlüğü · Sprint 3" (peer_count 4):
  // progress 13, self 13, teammate 52, lead 22 + member_to_lead 22,
  // technical_lead 13 + member_to_technical_lead 13, mentor 26 + member_to_mentor 26.
  const squad = { participantCount: 13, leadCount: 2, mentorCount: 2 };

  it.each([
    ["progress_survey", 13],
    ["self", 13],
    ["teammate", 52],
    ["lead", 44],
    ["technical", 26],
    ["mentor", 52],
  ] as const)("%s → %i", (key, expected) => {
    expect(estimateSquadTypeCount(key, squad, 4)).toBe(expected);
  });

  it("counts no lead pairs when everyone or nobody is a lead", () => {
    expect(estimateSquadTypeCount("lead", { participantCount: 3, leadCount: 0, mentorCount: 0 }, 4)).toBe(0);
    expect(estimateSquadTypeCount("lead", { participantCount: 3, leadCount: 5, mentorCount: 0 }, 4)).toBe(0);
  });

  it("treats bad numbers as zero", () => {
    const bad = { participantCount: Number.NaN, leadCount: -1, mentorCount: 2.7 };
    expect(estimateSquadTypeCount("self", bad, 4)).toBe(0);
    expect(estimateSquadTypeCount("mentor", { ...bad, participantCount: 3 }, 4)).toBe(12);
  });
});

describe("estimatePeerCount", () => {
  it("is n × peerCount in a larger squad", () => {
    expect(estimatePeerCount(10, 2)).toBe(20);
    expect(estimatePeerCount(10, 3)).toBe(30);
    expect(estimatePeerCount(10, 4)).toBe(40);
  });

  it("is all-to-all in a squad of 5 or fewer, or when peerCount ≥ n − 1", () => {
    expect(estimatePeerCount(5, 2)).toBe(20);
    expect(estimatePeerCount(6, 4)).toBe(24);
    expect(estimatePeerCount(6, 5)).toBe(30);
    expect(estimatePeerCount(1, 4)).toBe(0);
  });

  // The period schema accepts peerCount ≥ 3 only (MIN_PEER_COUNT), so 2 is not compared here.
  it("matches buildAssignments", () => {
    for (const size of [2, 5, 6, 9, 14]) {
      for (const peerCount of [3, 4]) {
        const members = Array.from({ length: size }, (_, i) => ({ id: `u${i}`, teamId: "t" }));
        const built = buildAssignments({
          periodId: "p",
          members,
          teamMentors: {},
          settings: {
            self: false,
            peer: true,
            peerCount,
            mentorToMember: false,
            memberToMentor: false,
            directorateToMember: false,
            memberToDirectorate: false,
          },
        });
        expect(estimatePeerCount(size, peerCount)).toBe(built.length);
      }
    }
  });
});

describe("estimateSprintAssignments", () => {
  it("matches the 608 assignments of the local Sprint 3 squad periods", () => {
    const estimate = estimateSprintAssignments({ sprints: [SPRINT_3], types: ALL_TYPES, peerCount: 4 });

    expect(estimate.types).toEqual(ALL_TYPES);
    expect(estimate.rows).toEqual([
      {
        sprintId: 11,
        sprintName: "Marketplace",
        counts: { progress_survey: 46, self: 46, teammate: 184, lead: 104, technical: 92, mentor: 136 },
        total: 608,
      },
    ]);
    expect(estimate.grandTotal).toBe(608);
  });

  it("counts only the selected types, in display order", () => {
    const estimate = estimateSprintAssignments({
      sprints: [SPRINT_3],
      types: ["mentor", "self", "unknown", "self"],
      peerCount: 4,
    });
    expect(estimate.types).toEqual(["self", "mentor"]);
    expect(estimate.rows[0].counts).toEqual({ self: 46, mentor: 136 });
    expect(estimate.grandTotal).toBe(182);
  });

  it("updates the peer column with the segment", () => {
    const at = (peerCount: number) =>
      estimateSprintAssignments({ sprints: [SPRINT_3], types: ["teammate"], peerCount }).grandTotal;
    expect([at(2), at(3), at(4)]).toEqual([92, 138, 184]);
  });

  it("sums rows and types over several sprints", () => {
    const other: SprintWizardSprint = { id: 12, name: "Program İzleme", participantCount: 10, leadCount: 1, mentorCount: 1 };
    const estimate = estimateSprintAssignments({
      sprints: [SPRINT_3, other],
      types: ["self", "lead"],
      peerCount: 3,
    });
    expect(estimate.rows.map((row) => row.total)).toEqual([150, 28]);
    expect(estimate.totalsByType).toEqual({ self: 56, lead: 122 });
    expect(estimate.grandTotal).toBe(178);
  });

  it("uses the sprint's own numbers without squads", () => {
    const flat: SprintWizardSprint = { id: 1, name: "S", participantCount: 10, leadCount: 1, mentorCount: 1 };
    expect(estimateSprintAssignments({ sprints: [flat], types: ALL_TYPES, peerCount: 4 }).grandTotal).toBe(118);
  });

  it("is empty without sprints or types", () => {
    expect(estimateSprintAssignments({ sprints: [], types: ALL_TYPES, peerCount: 4 }).grandTotal).toBe(0);
    const noTypes = estimateSprintAssignments({ sprints: [SPRINT_3], types: [], peerCount: 4 });
    expect(noTypes.types).toEqual([]);
    expect(noTypes.rows[0].total).toBe(0);
  });
});

describe("orderSelectedTypes", () => {
  it("keeps the EVALUATION_TYPES order", () => {
    expect(orderSelectedTypes(["technical", "progress_survey"])).toEqual(["progress_survey", "technical"]);
  });
});
