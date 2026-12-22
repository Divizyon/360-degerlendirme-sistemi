import { describe, expect, it } from "vitest";

import { isSquadRole, SQUAD_ROLE_LABELS, SQUAD_ROLES, toSquadRoleMap } from "./squad-roles";

describe("squad roles (Efe rev41)", () => {
  it("has a label for each of the five roles", () => {
    expect(SQUAD_ROLES.map((role) => SQUAD_ROLE_LABELS[role])).toEqual([
      "Product Owner",
      "Tech Lead",
      "QA",
      "DevOps",
      "Engineering",
    ]);
    expect(isSquadRole("qa")).toBe(true);
    expect(isSquadRole("QA")).toBe(false);
    expect(isSquadRole(null)).toBe(false);
  });

  it("maps user ids to roles and leaves out empty or unknown values", () => {
    expect(
      toSquadRoleMap([
        { id: "u1", squad_role: "tech_lead" },
        { id: "u2", squad_role: null },
        { id: "u3", squad_role: "designer" },
        { id: "u4" },
      ]),
    ).toEqual({ u1: "tech_lead" });
  });

  it("gives no roles for missing or malformed data (column not there)", () => {
    expect(toSquadRoleMap(null)).toEqual({});
    expect(toSquadRoleMap({ message: "column users.squad_role does not exist" })).toEqual({});
    expect(toSquadRoleMap([{ squad_role: "qa" }])).toEqual({});
  });
});
