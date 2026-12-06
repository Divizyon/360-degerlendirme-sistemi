import { describe, expect, it, vi } from "vitest";

import { MESSAGES } from "./messages";
import { updateOptions, type UpdateOptionsDeps } from "./update-options";

const QUESTION_ID = "5eed3000-0000-4000-8000-0000000000b1";
const YES = "5eed3000-0000-4000-8000-0000000000c1";
const NO = "5eed3000-0000-4000-8000-0000000000c2";
const MAYBE = "5eed3000-0000-4000-8000-0000000000c3";
const NEW = "5eed3000-0000-4000-8000-0000000000c9";

function makeDeps(overrides: Partial<UpdateOptionsDeps> = {}) {
  return {
    getUserId: vi.fn(async () => "user-1"),
    canEditOptions: vi.fn(async () => true),
    getQuestion: vi.fn(async () => ({
      questionType: "multiple_choice" as const,
      periodStatus: "draft" as const,
      optionIds: [YES, NO, MAYBE],
      maxPosition: 3,
    })),
    deleteOptions: vi.fn(async () => undefined),
    saveOptions: vi.fn(async () => undefined),
    newId: () => NEW,
    logError: vi.fn(),
    ...overrides,
  } satisfies UpdateOptionsDeps;
}

const row = (id: string, label: string, position: number) => ({
  id,
  period_question_id: QUESTION_ID,
  label,
  position,
});

describe("updateOptions (AC4)", () => {
  it("matches options by id: rename, reorder, add and remove", async () => {
    const deps = makeDeps();
    const result = await updateOptions(
      QUESTION_ID,
      {
        options: [
          { optionId: NO, label: " Hayır " }, // moved to the top
          { optionId: YES, label: "Evet, her zaman" }, // renamed
          { label: "Bazen" }, // new
        ], // MAYBE removed
      },
      deps,
    );

    expect(result).toEqual({
      ok: true,
      data: {
        options: [
          { id: NO, label: "Hayır" },
          { id: YES, label: "Evet, her zaman" },
          { id: NEW, label: "Bazen" },
        ],
      },
    });
    expect(deps.deleteOptions).toHaveBeenCalledWith(QUESTION_ID, [MAYBE]);
    // Parked above the current maximum (3) first, then moved to 1..n.
    expect(deps.saveOptions).toHaveBeenNthCalledWith(1, [
      row(NO, "Hayır", 4),
      row(YES, "Evet, her zaman", 5),
      row(NEW, "Bazen", 6),
    ]);
    expect(deps.saveOptions).toHaveBeenNthCalledWith(2, [
      row(NO, "Hayır", 1),
      row(YES, "Evet, her zaman", 2),
      row(NEW, "Bazen", 3),
    ]);
  });

  it("deletes before moving, so freed positions can be reused", async () => {
    const order: string[] = [];
    const deps = makeDeps({
      deleteOptions: vi.fn(async () => {
        order.push("delete");
      }),
      saveOptions: vi.fn(async () => {
        order.push("save");
      }),
    });
    await updateOptions(
      QUESTION_ID,
      { options: [{ optionId: YES, label: "Evet" }, { optionId: NO, label: "Hayır" }] },
      deps,
    );
    expect(order).toEqual(["delete", "save", "save"]);
  });

  it("parks above leftovers of an earlier save that stopped half way", async () => {
    // A previous save parked YES and NO at 1004 and 1005 and then failed.
    const deps = makeDeps({
      getQuestion: vi.fn(async () => ({
        questionType: "multiple_choice" as const,
        periodStatus: "draft" as const,
        optionIds: [YES, NO],
        maxPosition: 1005,
      })),
    });
    await updateOptions(
      QUESTION_ID,
      { options: [{ optionId: YES, label: "Evet" }, { optionId: NO, label: "Hayır" }] },
      deps,
    );
    expect(deps.saveOptions).toHaveBeenNthCalledWith(1, [row(YES, "Evet", 1006), row(NO, "Hayır", 1007)]);
    expect(deps.saveOptions).toHaveBeenNthCalledWith(2, [row(YES, "Evet", 1), row(NO, "Hayır", 2)]);
  });

  it("does not call delete when nothing was removed", async () => {
    const deps = makeDeps({
      getQuestion: vi.fn(async () => ({
        questionType: "multiple_choice" as const,
        periodStatus: "draft" as const,
        optionIds: [YES, NO],
        maxPosition: 2,
      })),
    });
    await updateOptions(
      QUESTION_ID,
      { options: [{ optionId: YES, label: "Evet" }, { optionId: NO, label: "Hayır" }] },
      deps,
    );
    expect(deps.deleteOptions).not.toHaveBeenCalled();
  });

  it("rejects an option id that does not belong to the question", async () => {
    const deps = makeDeps();
    const other = "5eed3000-0000-4000-8000-0000000000d1";
    expect(
      await updateOptions(
        QUESTION_ID,
        { options: [{ optionId: other, label: "Evet" }, { label: "Hayır" }] },
        deps,
      ),
    ).toEqual({ ok: false, message: MESSAGES.optionsStale });
    expect(deps.saveOptions).not.toHaveBeenCalled();
  });

  it("rejects the same saved option twice", async () => {
    const deps = makeDeps();
    const result = await updateOptions(
      QUESTION_ID,
      { options: [{ optionId: YES, label: "Evet" }, { optionId: YES, label: "Hayır" }] },
      deps,
    );
    expect(result).toMatchObject({ ok: false, message: MESSAGES.invalidForm });
    expect(deps.getQuestion).not.toHaveBeenCalled();
  });

  it("stops without a session or permission", async () => {
    const input = { options: [{ label: "Evet" }, { label: "Hayır" }] };
    expect(
      await updateOptions(QUESTION_ID, input, makeDeps({ getUserId: vi.fn(async () => null) })),
    ).toEqual({ ok: false, message: MESSAGES.notSignedIn });
    expect(
      await updateOptions(QUESTION_ID, input, makeDeps({ canEditOptions: vi.fn(async () => false) })),
    ).toEqual({ ok: false, message: MESSAGES.forbidden });
  });

  it("returns field errors for fewer than two different options", async () => {
    const deps = makeDeps();
    const result = await updateOptions(
      QUESTION_ID,
      { options: [{ label: "Evet" }, { label: "evet" }] },
      deps,
    );
    expect(result).toMatchObject({ ok: false, message: MESSAGES.invalidForm });
    expect(deps.getQuestion).not.toHaveBeenCalled();
  });

  it("rejects a missing question", async () => {
    const deps = makeDeps({ getQuestion: vi.fn(async () => null) });
    expect(
      await updateOptions(QUESTION_ID, { options: [{ label: "A" }, { label: "B" }] }, deps),
    ).toEqual({ ok: false, message: MESSAGES.questionNotFound });
  });

  it.each(["scale", "open_ended", "true_false"] as const)(
    "rejects a %s question (scale options are fixed at 1–5)",
    async (questionType) => {
      const deps = makeDeps({
        getQuestion: vi.fn(async () => ({
          questionType,
          periodStatus: "draft" as const,
          optionIds: [],
          maxPosition: 0,
        })),
      });
      expect(
        await updateOptions(QUESTION_ID, { options: [{ label: "A" }, { label: "B" }] }, deps),
      ).toEqual({ ok: false, message: MESSAGES.notMultipleChoice });
    },
  );

  it("rejects a question of a period that is no longer a draft", async () => {
    const deps = makeDeps({
      getQuestion: vi.fn(async () => ({
        questionType: "multiple_choice" as const,
        periodStatus: "active" as const,
        optionIds: [YES, NO],
        maxPosition: 2,
      })),
    });
    expect(
      await updateOptions(
        QUESTION_ID,
        { options: [{ optionId: YES, label: "Evet" }, { optionId: NO, label: "Hayır" }] },
        deps,
      ),
    ).toEqual({ ok: false, message: MESSAGES.periodNotDraft });
    expect(deps.saveOptions).not.toHaveBeenCalled();
  });

  it("logs a database error and shows a generic message", async () => {
    const deps = makeDeps({
      saveOptions: vi.fn(async () => {
        throw new Error("rls");
      }),
    });
    expect(
      await updateOptions(
        QUESTION_ID,
        { options: [{ optionId: YES, label: "Evet" }, { optionId: NO, label: "Hayır" }] },
        deps,
      ),
    ).toEqual({ ok: false, message: MESSAGES.optionsSaveFailed });
    expect(deps.logError).toHaveBeenCalled();
  });
});
