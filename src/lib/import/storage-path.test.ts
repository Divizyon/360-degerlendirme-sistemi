import { describe, expect, it } from "vitest";

import { buildImportPath, parseImportPath } from "./storage-path";

const id = "3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e";

describe("buildImportPath", () => {
  it("puts the file in its kind's folder under a random id, without the original name", () => {
    expect(buildImportPath("peer_import", "Ayşe Yılmaz akran.XLSX", id)).toBe(`peer_import/${id}.xlsx`);
  });

  it("uses a fresh UUID when no id is given", () => {
    const first = buildImportPath("baseline_inventory", "envanter.csv");
    const second = buildImportPath("baseline_inventory", "envanter.csv");
    expect(parseImportPath(first)).not.toBeNull();
    expect(first).not.toBe(second);
  });

  it.each(["rapor.pdf", "envanter", "envanter.csv.exe"])("refuses an unsupported file: %s", (fileName) => {
    expect(() => buildImportPath("peer_import", fileName, id)).toThrow(RangeError);
  });

  it("refuses an id that is not a UUID", () => {
    expect(() => buildImportPath("peer_import", "a.csv", "../questions/x")).toThrow(RangeError);
  });
});

describe("parseImportPath", () => {
  it("reads a path the server built", () => {
    expect(parseImportPath(`questions/${id}.csv`)).toEqual({ kind: "questions", id, extension: ".csv" });
  });

  it.each([
    `../peer_import/${id}.csv`,
    `peer_import/../questions/${id}.csv`,
    `gunluk/${id}.csv`,
    `peer_import/${id}.pdf`,
    `peer_import/${id}.csv/extra`,
    `peer_import/not-a-uuid.csv`,
    `/peer_import/${id}.csv`,
    "",
  ])("rejects a path the server did not build: %j", (path) => {
    expect(parseImportPath(path)).toBeNull();
  });
});
