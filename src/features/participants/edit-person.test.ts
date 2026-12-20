import { describe, expect, it, vi } from "vitest";

import { INVALID_PARAMETER, UNIQUE_VIOLATION, INSUFFICIENT_PRIVILEGE } from "./add-participant";
import {
  deletePerson,
  NO_DATA_FOUND,
  updatePerson,
  type DeletePersonDeps,
  type UpdatePersonDeps,
} from "./edit-person";
import { PARTICIPANT_MESSAGES as M, PERSON_EDIT_MESSAGES as E } from "./schemas";

const USER_ID = "0b3c1f2e-7a4d-4c8e-9f10-2a3b4c5d6e7f";
const ME = "11111111-2222-4333-8444-555555555555";

const validEdit = { name: " Deniz ", surname: "Örnek", email: "Deniz@Example.com", squadId: "3", squadRole: "qa" };

function dbError(code: string) {
  return Object.assign(new Error("db"), { code });
}

function updateDeps(overrides: Partial<UpdatePersonDeps> = {}) {
  return {
    authorize: vi.fn(async () => ({ ok: true as const, userId: ME })),
    updatePerson: vi.fn(async () => undefined),
    logError: vi.fn(),
    ...overrides,
  };
}

function deleteDeps(overrides: Partial<DeletePersonDeps> = {}) {
  return {
    authorize: vi.fn(async () => ({ ok: true as const, userId: ME })),
    deletePerson: vi.fn(async () => "silindi"),
    logError: vi.fn(),
    ...overrides,
  };
}

describe("updatePerson", () => {
  it("refuses without permission and writes nothing", async () => {
    const deps = updateDeps({ authorize: vi.fn(async () => ({ ok: false as const, message: M.forbidden })) });
    expect(await updatePerson(USER_ID, validEdit, deps)).toEqual({ ok: false, message: M.forbidden });
    expect(deps.updatePerson).not.toHaveBeenCalled();
  });

  it("saves trimmed values; empty squad and role mean no change", async () => {
    const deps = updateDeps();
    expect(await updatePerson(USER_ID, validEdit, deps)).toEqual({ ok: true, data: undefined });
    expect(deps.updatePerson).toHaveBeenCalledWith({
      p_user_id: USER_ID,
      p_name: "Deniz",
      p_surname: "Örnek",
      p_email: "deniz@example.com",
      p_squad_id: 3,
      p_squad_role: "qa",
    });

    const keep = updateDeps();
    await updatePerson(USER_ID, { ...validEdit, squadId: "", squadRole: "" }, keep);
    expect(keep.updatePerson).toHaveBeenCalledWith(expect.objectContaining({ p_squad_id: null, p_squad_role: null }));
  });

  it("returns field errors for a bad form and refuses a bad id", async () => {
    const deps = updateDeps();
    const bad = await updatePerson(USER_ID, { ...validEdit, email: "x@", squadRole: "boss" }, deps);
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.fieldErrors?.email).toEqual([M.emailInvalid]);
      expect(bad.fieldErrors?.squadRole).toEqual([M.roleRequired]);
    }
    expect(await updatePerson("not-an-id", validEdit, deps)).toEqual({ ok: false, message: E.notFound });
    expect(deps.updatePerson).not.toHaveBeenCalled();
  });

  it("turns a taken email into an email field error", async () => {
    const deps = updateDeps({ updatePerson: vi.fn(async () => Promise.reject(dbError(UNIQUE_VIOLATION))) });
    expect(await updatePerson(USER_ID, validEdit, deps)).toEqual({
      ok: false,
      message: M.emailTaken,
      fieldErrors: { email: [M.emailTaken] },
    });
  });

  it("maps permission, not found and invalid data; hides unexpected errors", async () => {
    const run = (code: string) =>
      updatePerson(USER_ID, validEdit, updateDeps({ updatePerson: vi.fn(async () => Promise.reject(dbError(code))) }));
    expect(await run(INSUFFICIENT_PRIVILEGE)).toEqual({ ok: false, message: M.forbidden });
    expect(await run(NO_DATA_FOUND)).toEqual({ ok: false, message: E.notFound });
    expect(await run(INVALID_PARAMETER)).toEqual({ ok: false, message: E.invalidData });
    expect(await run("XX000")).toEqual({ ok: false, message: E.unexpected });
  });
});

describe("deletePerson", () => {
  it("refuses without permission and deletes nothing", async () => {
    const deps = deleteDeps({ authorize: vi.fn(async () => ({ ok: false as const, message: M.forbidden })) });
    expect(await deletePerson(USER_ID, deps)).toEqual({ ok: false, message: M.forbidden });
    expect(deps.deletePerson).not.toHaveBeenCalled();
  });

  it("refuses deleting oneself before calling the database", async () => {
    const deps = deleteDeps();
    expect(await deletePerson(ME, deps)).toEqual({ ok: false, message: E.deleteSelf });
    expect(deps.deletePerson).not.toHaveBeenCalled();
  });

  it("reports removed and made passive", async () => {
    expect(await deletePerson(USER_ID, deleteDeps())).toEqual({
      ok: true,
      data: { outcome: "silindi", message: E.deleted },
    });
    expect(await deletePerson(USER_ID, deleteDeps({ deletePerson: vi.fn(async () => "pasif") }))).toEqual({
      ok: true,
      data: { outcome: "pasif", message: E.deactivated },
    });
  });

  it("maps database refusals and unknown answers", async () => {
    const run = (deletePersonFn: DeletePersonDeps["deletePerson"]) =>
      deletePerson(USER_ID, deleteDeps({ deletePerson: vi.fn(deletePersonFn) }));
    expect(await run(async () => Promise.reject(dbError(INSUFFICIENT_PRIVILEGE)))).toEqual({
      ok: false,
      message: M.forbidden,
    });
    expect(await run(async () => Promise.reject(dbError(NO_DATA_FOUND)))).toEqual({ ok: false, message: E.notFound });
    expect(await run(async () => "başka")).toEqual({ ok: false, message: E.deleteUnexpected });
  });
});
