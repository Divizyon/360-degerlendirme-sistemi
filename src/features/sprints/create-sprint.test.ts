import { describe, expect, it, vi } from "vitest";

import { createSprint, INSUFFICIENT_PRIVILEGE, UNIQUE_VIOLATION, type CreateSprintDeps } from "./create-sprint";
import { SPRINT_MESSAGES } from "./schemas";

const VALID = { iterationId: 7, name: "Yeni Sprint", startsOn: "2026-09-15", endsOn: "2026-09-28" };

function fakeDeps(overrides: Partial<CreateSprintDeps> = {}) {
  const deps = {
    authorize: vi.fn<CreateSprintDeps["authorize"]>(async () => ({ ok: true, userId: "u1" })),
    getIteration: vi.fn<CreateSprintDeps["getIteration"]>(async (id) =>
      id === 7 ? { id: 7, startsOn: "2026-09-01", endsOn: "2027-01-31" } : null,
    ),
    listSprints: vi.fn<CreateSprintDeps["listSprints"]>(async () => [
      { id: 1, name: "Divizyon Günlüğü", startsOn: "2026-09-01", endsOn: "2026-09-14" },
    ]),
    insertSprint: vi.fn<CreateSprintDeps["insertSprint"]>(async () => ({ id: 42 })),
    logError: vi.fn(),
    ...overrides,
  };
  return deps;
}

describe("createSprint", () => {
  it("saves the sprint in the program period and returns its id", async () => {
    const deps = fakeDeps();
    expect(await createSprint({ ...VALID, name: " Yeni Sprint " }, deps)).toEqual({
      ok: true,
      data: { id: 42, iterationId: 7 },
    });
    expect(deps.insertSprint).toHaveBeenCalledWith({
      iteration_id: 7,
      name: "Yeni Sprint",
      starts_on: "2026-09-15",
      ends_on: "2026-09-28",
    });
  });

  it("refuses without permission before reading or writing anything", async () => {
    const deps = fakeDeps({ authorize: async () => ({ ok: false, message: "Bu işlem için yetkiniz yok." }) });
    expect(await createSprint(VALID, deps)).toEqual({ ok: false, message: "Bu işlem için yetkiniz yok." });
    expect(deps.getIteration).not.toHaveBeenCalled();
    expect(deps.insertSprint).not.toHaveBeenCalled();
  });

  it("refuses a sprint overlapping another one in the program period", async () => {
    const deps = fakeDeps();
    const result = await createSprint({ ...VALID, startsOn: "2026-09-10" }, deps);
    expect(result).toMatchObject({
      ok: false,
      message: SPRINT_MESSAGES.invalidForm,
      fieldErrors: { startsOn: [SPRINT_MESSAGES.overlap] },
    });
    expect(deps.insertSprint).not.toHaveBeenCalled();
  });

  it("refuses dates outside the program period and invalid fields", async () => {
    const outside = await createSprint({ ...VALID, endsOn: "2027-03-01" }, fakeDeps());
    expect(outside).toMatchObject({ ok: false, fieldErrors: { startsOn: [SPRINT_MESSAGES.outsideIteration] } });

    const empty = await createSprint({ ...VALID, name: "" }, fakeDeps());
    expect(empty).toMatchObject({ ok: false, fieldErrors: { name: [SPRINT_MESSAGES.nameRequired] } });
  });

  it("refuses an unknown program period", async () => {
    const deps = fakeDeps();
    expect(await createSprint({ ...VALID, iterationId: 99 }, deps)).toMatchObject({
      ok: false,
      message: SPRINT_MESSAGES.iterationNotFound,
    });
    expect(deps.insertSprint).not.toHaveBeenCalled();
  });

  it("turns database refusals into messages", async () => {
    const taken = fakeDeps({ insertSprint: async () => Promise.reject({ code: UNIQUE_VIOLATION }) });
    expect(await createSprint(VALID, taken)).toMatchObject({
      ok: false,
      fieldErrors: { name: [SPRINT_MESSAGES.duplicateName] },
    });

    const rls = fakeDeps({ insertSprint: async () => Promise.reject({ code: INSUFFICIENT_PRIVILEGE }) });
    expect(await createSprint(VALID, rls)).toEqual({ ok: false, message: SPRINT_MESSAGES.forbidden });

    const broken = fakeDeps({ insertSprint: async () => Promise.reject(new Error("boom")) });
    expect(await createSprint(VALID, broken)).toEqual({ ok: false, message: SPRINT_MESSAGES.unexpected });
    expect(broken.logError).toHaveBeenCalled();
  });
});
