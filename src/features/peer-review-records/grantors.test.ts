import { describe, expect, it } from "vitest";

import { buildGrantors, grantRequestMailto } from "./grantors";

const now = new Date("2026-12-18T12:00:00Z");

describe("buildGrantors", () => {
  it("lists active program team members except the viewer, sorted by name", () => {
    expect(
      buildGrantors({
        now,
        viewerId: "me",
        roleRows: [
          { userId: "me", expiresAt: null, isActive: true },
          { userId: "b", expiresAt: null, isActive: true },
          { userId: "a", expiresAt: "2027-01-01T00:00:00Z", isActive: null },
          { userId: "expired", expiresAt: "2026-12-01T00:00:00Z", isActive: true },
          { userId: "closed", expiresAt: null, isActive: false },
        ],
        users: [
          { id: "me", name: "Ben", surname: null, email: "me@x.dev" },
          { id: "b", name: "Zeynep", surname: "Ak", email: "z@x.dev" },
          { id: "a", name: "Çağla", surname: "Er", email: null },
          { id: "expired", name: "Eski", surname: null, email: "e@x.dev" },
          { id: "closed", name: "Kapalı", surname: null, email: "k@x.dev" },
        ],
      }),
    ).toEqual([
      { userId: "a", fullName: "Çağla Er", email: null },
      { userId: "b", fullName: "Zeynep Ak", email: "z@x.dev" },
    ]);
  });

  it("falls back to email when the name is empty and drops people with neither", () => {
    expect(
      buildGrantors({
        now,
        viewerId: "me",
        roleRows: [
          { userId: "a", expiresAt: null, isActive: true },
          { userId: "b", expiresAt: null, isActive: true },
        ],
        users: [
          { id: "a", name: " ", surname: null, email: "a@x.dev" },
          { id: "b", name: null, surname: null, email: null },
        ],
      }),
    ).toEqual([{ userId: "a", fullName: "a@x.dev", email: "a@x.dev" }]);
  });
});

describe("grantRequestMailto", () => {
  it("joins the grantors' emails and skips missing ones", () => {
    const link = grantRequestMailto([
      { userId: "a", fullName: "A", email: "a@x.dev" },
      { userId: "b", fullName: "B", email: null },
      { userId: "c", fullName: "C", email: "c@x.dev" },
    ]);
    expect(link).toMatch(/^mailto:a@x\.dev,c@x\.dev\?subject=/);
  });

  it("returns null when nobody has an email", () => {
    expect(grantRequestMailto([{ userId: "a", fullName: "A", email: null }])).toBeNull();
    expect(grantRequestMailto([])).toBeNull();
  });
});
