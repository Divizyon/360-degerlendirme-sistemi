import { describe, expect, it, vi } from "vitest";

import {
  addParticipant,
  INSUFFICIENT_PRIVILEGE,
  INVALID_PARAMETER,
  UNIQUE_VIOLATION,
  type AddParticipantDeps,
} from "./add-participant";
import { PARTICIPANT_MESSAGES as M } from "./schemas";

const validInput = {
  kind: "katilimci",
  name: "  Deniz ",
  surname: "Örnek",
  email: "Deniz.Ornek@Example.com",
  squadId: "2",
  squadRole: "engineering",
  joinedOn: "2026-12-20",
};

function fakeDeps(overrides: Partial<AddParticipantDeps> = {}) {
  const deps = {
    authorize: vi.fn(async () => ({ ok: true as const, userId: "admin" })),
    addParticipant: vi.fn(async () => ({ id: "new-user" })),
    logError: vi.fn(),
    ...overrides,
  };
  return deps;
}

function dbError(code: string) {
  return Object.assign(new Error("db"), { code });
}

describe("addParticipant", () => {
  it("refuses without permission and writes nothing", async () => {
    const deps = fakeDeps({
      authorize: vi.fn(async () => ({ ok: false as const, message: "Bu işlem için yetkiniz yok." })),
    });
    const result = await addParticipant(validInput, deps);
    expect(result).toEqual({ ok: false, message: "Bu işlem için yetkiniz yok." });
    expect(deps.addParticipant).not.toHaveBeenCalled();
  });

  it("checks the form after the permission and returns field errors", async () => {
    const deps = fakeDeps();
    const result = await addParticipant({ ...validInput, email: "yanlis", squadRole: "boss" }, deps);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.message).toBe(M.invalidForm);
    expect(result.fieldErrors?.email).toEqual([M.emailInvalid]);
    expect(result.fieldErrors?.squadRole).toEqual([M.roleRequired]);
    expect(deps.addParticipant).not.toHaveBeenCalled();
  });

  it("saves trimmed values with a lower-case email and returns the squad", async () => {
    const deps = fakeDeps();
    const result = await addParticipant(validInput, deps);
    expect(result).toEqual({ ok: true, data: { id: "new-user", kind: "katilimci" } });
    expect(deps.addParticipant).toHaveBeenCalledWith({
      p_kind: "katilimci",
      p_name: "Deniz",
      p_surname: "Örnek",
      p_email: "deniz.ornek@example.com",
      p_squad_id: 2,
      p_squad_role: "engineering",
      p_joined_on: "2026-12-20",
    });
  });

  it("sends a mentor's optional squad but no role or joining day (the database default is used)", async () => {
    const deps = fakeDeps();
    await addParticipant({ ...validInput, kind: "mentor", squadRole: "qa" }, deps);
    expect(deps.addParticipant).toHaveBeenCalledWith({
      p_kind: "mentor",
      p_name: "Deniz",
      p_surname: "Örnek",
      p_email: "deniz.ornek@example.com",
      p_squad_id: 2,
      p_squad_role: null,
    });

    const noSquad = fakeDeps();
    await addParticipant({ ...validInput, kind: "mentor", squadId: "" }, noSquad);
    expect(noSquad.addParticipant).toHaveBeenCalledWith(
      expect.objectContaining({ p_kind: "mentor", p_squad_id: null }),
    );
  });

  it("ignores squad and role for program team and director", async () => {
    for (const kind of ["program_ekibi", "direktor"] as const) {
      const deps = fakeDeps();
      const result = await addParticipant({ ...validInput, kind }, deps);
      expect(result).toEqual({ ok: true, data: { id: "new-user", kind } });
      expect(deps.addParticipant).toHaveBeenCalledWith({
        p_kind: kind,
        p_name: "Deniz",
        p_surname: "Örnek",
        p_email: "deniz.ornek@example.com",
        p_squad_id: null,
        p_squad_role: null,
      });
    }
  });

  it("turns a taken email into an email field error", async () => {
    const deps = fakeDeps({ addParticipant: vi.fn(async () => Promise.reject(dbError(UNIQUE_VIOLATION))) });
    const result = await addParticipant(validInput, deps);
    expect(result).toEqual({ ok: false, message: M.emailTaken, fieldErrors: { email: [M.emailTaken] } });
  });

  it("maps a database permission refusal and invalid data to Turkish messages", async () => {
    const forbidden = await addParticipant(
      validInput,
      fakeDeps({ addParticipant: vi.fn(async () => Promise.reject(dbError(INSUFFICIENT_PRIVILEGE))) }),
    );
    expect(forbidden).toEqual({ ok: false, message: M.forbidden });

    const invalid = await addParticipant(
      validInput,
      fakeDeps({ addParticipant: vi.fn(async () => Promise.reject(dbError(INVALID_PARAMETER))) }),
    );
    expect(invalid).toEqual({ ok: false, message: M.invalidData });
  });

  it("hides unexpected errors behind a general message and logs them", async () => {
    const deps = fakeDeps({ addParticipant: vi.fn(async () => Promise.reject(new Error("boom"))) });
    const result = await addParticipant(validInput, deps);
    expect(result).toEqual({ ok: false, message: M.unexpected });
    expect(deps.logError).toHaveBeenCalled();
  });
});
