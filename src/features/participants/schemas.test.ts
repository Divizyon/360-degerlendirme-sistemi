import { describe, expect, it } from "vitest";

import { todayInIstanbul } from "./paths";
import { addButtonLabel, PARTICIPANT_MESSAGES as M, participantFormSchema, personEditSchema } from "./schemas";

const base = { name: "Deniz", surname: "Örnek", email: "deniz@example.com", squadId: "", squadRole: "", joinedOn: "" };
const participant = { ...base, kind: "katilimci", squadId: "1", squadRole: "qa", joinedOn: "2026-12-20" };

function errorsOf(input: Record<string, string>) {
  const result = participantFormSchema.safeParse(input);
  return result.success ? {} : Object.fromEntries(result.error.issues.map((i) => [i.path[0], i.message]));
}

describe("participantFormSchema", () => {
  it("accepts a full participant and parses again unchanged (form → action)", () => {
    const once = participantFormSchema.parse(participant);
    expect(participantFormSchema.parse(once)).toEqual(once);
  });

  it("needs squad, role and joining day only for a participant", () => {
    expect(errorsOf({ ...base, kind: "katilimci" })).toEqual({
      squadId: M.squadRequired,
      squadRole: M.roleRequired,
      joinedOn: M.joinedOnRequired,
    });
    expect(errorsOf({ ...base, kind: "program_ekibi" })).toEqual({});
    expect(errorsOf({ ...base, kind: "direktor" })).toEqual({});
  });

  it("lets a mentor have no squad, but checks a chosen one", () => {
    expect(errorsOf({ ...base, kind: "mentor" })).toEqual({});
    expect(errorsOf({ ...base, kind: "mentor", squadId: "2" })).toEqual({});
    expect(errorsOf({ ...base, kind: "mentor", squadId: "x" })).toEqual({ squadId: M.squadRequired });
  });

  it("gives Turkish messages for kind, names and email", () => {
    expect(errorsOf({ ...base, kind: "", name: " ", surname: "", email: "" })).toEqual({
      kind: M.kindRequired,
      name: M.nameRequired,
      surname: M.surnameRequired,
      email: M.emailRequired,
    });
    expect(errorsOf({ ...participant, email: "deniz@" })).toEqual({ email: M.emailInvalid });
    expect(errorsOf({ ...participant, joinedOn: "2026-02-30" })).toEqual({ joinedOn: M.joinedOnRequired });
  });

  it("labels the submit button per kind", () => {
    expect(addButtonLabel("katilimci")).toBe("Katılımcı ekle");
    expect(addButtonLabel("program_ekibi")).toBe("Program ekibi ekle");
    expect(addButtonLabel("direktor")).toBe("Direktör ekle");
    expect(addButtonLabel("mentor")).toBe("Mentor ekle");
  });
});

describe("todayInIstanbul", () => {
  it("uses Turkey's day, not UTC", () => {
    expect(todayInIstanbul(new Date("2026-12-20T22:30:00Z"))).toBe("2026-12-21");
  });
});

describe("personEditSchema", () => {
  it("allows empty squad and role (no change) and checks chosen ones", () => {
    const base = { name: "Deniz", surname: "Örnek", email: "d@example.com", squadId: "", squadRole: "" };
    expect(personEditSchema.safeParse(base).success).toBe(true);
    expect(personEditSchema.safeParse({ ...base, squadId: "2", squadRole: "devops" }).success).toBe(true);
    const bad = personEditSchema.safeParse({ ...base, squadId: "x", squadRole: "boss" });
    expect(bad.success ? [] : bad.error.issues.map((i) => i.message)).toEqual([M.squadRequired, M.roleRequired]);
  });
});
