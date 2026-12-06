import { describe, expect, it } from "vitest";

import { isDuplicateImportError } from "./duplicate";

describe("isDuplicateImportError", () => {
  it("recognises the duplicate file index", () => {
    expect(
      isDuplicateImportError({
        code: "23505",
        message: 'duplicate key value violates unique constraint "imports_same_file_once"',
      }),
    ).toBe(true);
  });

  it.each([
    [null],
    [{ code: "23505", message: 'duplicate key value violates unique constraint "imports_pkey"' }],
    [{ code: "42501", message: "imports_same_file_once" }],
    [{}],
  ])("does not treat other errors as a duplicate: %j", (error) => {
    expect(isDuplicateImportError(error)).toBe(false);
  });
});
