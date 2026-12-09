import { describe, expect, it } from "vitest";

import { pickActiveRole, rowHoldsRole, type UserRoleRow } from "./roles";

const now = new Date("2026-12-05T12:00:00Z");

function row(key: string, app_id = "degerlendirme", expires_at: string | null = null): UserRoleRow {
  return { expires_at, roles: { key, app_id } };
}

describe("pickActiveRole", () => {
  it("returns the person's role in this app", () => {
    expect(pickActiveRole([row("mentor")], now)).toEqual({ ok: true, role: "mentor" });
  });

  it("ignores other apps, expired roles and unknown keys", () => {
    expect(
      pickActiveRole(
        [
          row("admin", "gunluk"),
          row("program_ekibi", "degerlendirme", "2026-12-01T00:00:00Z"),
          row("yonetici"),
          { expires_at: null, roles: null },
          row("katilimci", "degerlendirme", "2027-01-01T00:00:00Z"),
        ],
        now,
      ),
    ).toEqual({ ok: true, role: "katilimci" });
  });

  it("treats a role that expires right now as expired", () => {
    expect(pickActiveRole([row("mentor", "degerlendirme", now.toISOString())], now)).toEqual({
      ok: false,
      reason: "none",
    });
  });

  it("chooses nothing when there is no role", () => {
    expect(pickActiveRole([], now)).toEqual({ ok: false, reason: "none" });
  });

  it("chooses nothing when the person has two roles", () => {
    expect(pickActiveRole([row("mentor"), row("katilimci")], now)).toEqual({
      ok: false,
      reason: "several",
    });
  });

  it("counts the same role twice as one role", () => {
    expect(pickActiveRole([row("mentor"), row("mentor")], now)).toEqual({ ok: true, role: "mentor" });
  });
});

describe("rowHoldsRole", () => {
  it("matches the role in this app", () => {
    expect(rowHoldsRole(row("program_ekibi"), "program_ekibi", now)).toBe(true);
  });

  it("does not match the same idea under another app's key", () => {
    expect(rowHoldsRole(row("program_team", "marketplace"), "program_ekibi", now)).toBe(false);
    expect(rowHoldsRole(row("program_ekibi", "marketplace"), "program_ekibi", now)).toBe(false);
  });

  it("does not match another role, a missing role or an expired row", () => {
    expect(rowHoldsRole(row("mentor"), "program_ekibi", now)).toBe(false);
    expect(rowHoldsRole({ expires_at: null, roles: null }, "program_ekibi", now)).toBe(false);
    expect(
      rowHoldsRole(row("program_ekibi", "degerlendirme", now.toISOString()), "program_ekibi", now),
    ).toBe(false);
  });

  it("matches a row that expires later", () => {
    expect(
      rowHoldsRole(row("program_ekibi", "degerlendirme", "2027-01-01T00:00:00Z"), "program_ekibi", now),
    ).toBe(true);
  });
});
