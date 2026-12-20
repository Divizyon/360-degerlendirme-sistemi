import { describe, expect, it, vi } from "vitest";

import { UNIQUE_VIOLATION } from "./create-sprint";
import { SPRINT_MESSAGES } from "./schemas";
import { updateSprint, type UpdateSprintDeps } from "./update-sprint";

const SPRINT = { id: 21, iterationId: 11, name: "360 deneme", startsOn: "2026-12-14", endsOn: "2026-12-27" };
const VALID = { iterationId: 11, name: "360 deneme", startsOn: "2026-12-15", endsOn: "2026-12-28" };

function fakeDeps(overrides: Partial<UpdateSprintDeps> = {}) {
  return {
    authorize: vi.fn<UpdateSprintDeps["authorize"]>(async () => ({ ok: true, userId: "u1" })),
    getSprint: vi.fn<UpdateSprintDeps["getSprint"]>(async (id) => (id === 21 ? SPRINT : null)),
    getIteration: vi.fn<UpdateSprintDeps["getIteration"]>(async () => ({ id: 11, startsOn: "2026-09-01", endsOn: "2027-01-31" })),
    listSprints: vi.fn<UpdateSprintDeps["listSprints"]>(async () => [
      { id: 21, name: "360 deneme", startsOn: "2026-12-14", endsOn: "2026-12-27" },
      { id: 22, name: "Sonraki", startsOn: "2027-01-04", endsOn: "2027-01-17" },
    ]),
    listSquads: vi.fn<UpdateSprintDeps["listSquads"]>(async () => [
      { id: 9, key: "sprint-21", name: "360 deneme" },
      { id: 3, key: "x", name: "Başka" },
    ]),
    updateSprint: vi.fn<UpdateSprintDeps["updateSprint"]>(async () => undefined),
    renameSquad: vi.fn<UpdateSprintDeps["renameSquad"]>(async () => undefined),
    logError: vi.fn(),
    ...overrides,
  };
}

describe("updateSprint", () => {
  it("saves new dates; overlapping with itself is fine and the squad is left alone", async () => {
    const deps = fakeDeps();
    expect(await updateSprint(21, VALID, deps)).toEqual({ ok: true, data: { id: 21, iterationId: 11 } });
    expect(deps.updateSprint).toHaveBeenCalledWith(21, { name: "360 deneme", starts_on: "2026-12-15", ends_on: "2026-12-28" });
    expect(deps.renameSquad).not.toHaveBeenCalled();
  });

  it("renames the sprint's squad when the name changes", async () => {
    const deps = fakeDeps();
    expect((await updateSprint(21, { ...VALID, name: "Yeni ad" }, deps)).ok).toBe(true);
    expect(deps.renameSquad).toHaveBeenCalledWith(9, "Yeni ad");
  });

  it("refuses without permission before reading anything", async () => {
    const deps = fakeDeps({ authorize: async () => ({ ok: false, message: "Bu işlem için yetkiniz yok." }) });
    expect(await updateSprint(21, VALID, deps)).toEqual({ ok: false, message: "Bu işlem için yetkiniz yok." });
    expect(deps.getSprint).not.toHaveBeenCalled();
    expect(deps.updateSprint).not.toHaveBeenCalled();
  });

  it("refuses an overlap with another sprint, a taken name and an unknown sprint", async () => {
    expect(await updateSprint(21, { ...VALID, endsOn: "2027-01-05" }, fakeDeps())).toMatchObject({
      ok: false,
      fieldErrors: { startsOn: [SPRINT_MESSAGES.overlap] },
    });
    expect(await updateSprint(21, { ...VALID, name: "sonraki" }, fakeDeps())).toMatchObject({
      ok: false,
      fieldErrors: { name: [SPRINT_MESSAGES.duplicateName] },
    });
    expect(await updateSprint(99, VALID, fakeDeps())).toEqual({ ok: false, message: SPRINT_MESSAGES.sprintNotFound });
    expect(await updateSprint("x", VALID, fakeDeps())).toEqual({ ok: false, message: SPRINT_MESSAGES.sprintNotFound });
  });

  it("turns database refusals into messages", async () => {
    const taken = fakeDeps({ updateSprint: async () => Promise.reject({ code: UNIQUE_VIOLATION }) });
    expect(await updateSprint(21, VALID, taken)).toMatchObject({ ok: false, fieldErrors: { name: [SPRINT_MESSAGES.duplicateName] } });

    const squadFails = fakeDeps({ renameSquad: async () => Promise.reject(new Error("rls")) });
    expect(await updateSprint(21, { ...VALID, name: "Yeni ad" }, squadFails)).toEqual({
      ok: false,
      message: SPRINT_MESSAGES.squadRenameFailed,
    });
  });
});
