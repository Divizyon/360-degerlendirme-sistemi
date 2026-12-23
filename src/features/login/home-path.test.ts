import { describe, expect, it } from "vitest";

import { ROLES } from "@/lib/auth/roles";

import { getHomePath } from "./home-path";
import { getNavItemsForRole } from "./nav-items";

describe("getHomePath", () => {
  it("sends program team to the overview", () => {
    // Efe (21 Ara): the program team opens on "Genel bakış".
    expect(getHomePath({ status: "ok", role: "program_ekibi" })).toBe("/genel-bakis");
  });

  it("sends director to team results", () => {
    expect(getHomePath({ status: "ok", role: "direktor" })).toBe("/sonuclar/ekipler");
  });

  it("sends mentor to the evaluations and participant to their overview", () => {
    expect(getHomePath({ status: "ok", role: "mentor" })).toBe("/degerlendirmelerim");
    expect(getHomePath({ status: "ok", role: "katilimci" })).toBe("/ozetim");
  });

  it("sends signed-out people to login", () => {
    expect(getHomePath({ status: "signed-out" })).toBe("/giris");
  });

  it("sends people without a role to login, where the role message is shown", () => {
    expect(getHomePath({ status: "no-role" })).toBe("/giris");
  });

  it.each(ROLES)("targets a page in the %s menu", (role) => {
    const hrefs = getNavItemsForRole(role).map((item) => item.href);
    expect(hrefs).toContain(getHomePath({ status: "ok", role }));
  });
});
