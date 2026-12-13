import { describe, expect, it } from "vitest";

import { type FixFormSpec, rowFormColumns } from "./form-columns";

const people = [{ value: "a@example.com", label: "a@example.com" }];
const spec: FixFormSpec = {
  headers: ["Değerlendirilen (e-posta)", "Değerlendiren (e-posta)", "Soru 1", "Soru 2"],
  personHeaders: ["Değerlendirilen (e-posta)", "Değerlendiren (e-posta)"],
  personOptions: people,
};

function issue(column: string | null) {
  return { column, message: "Sorun", kind: "error" };
}

describe("rowFormColumns", () => {
  it("shows only the columns with an issue", () => {
    const columns = rowFormColumns({ issues: [issue("Soru 2")] }, spec);
    expect(columns).toEqual([{ header: "Soru 2" }]);
  });

  it("lets a person column be picked from the list", () => {
    const columns = rowFormColumns({ issues: [issue("Değerlendirilen (e-posta)")] }, spec);
    expect(columns).toEqual([{ header: "Değerlendirilen (e-posta)", options: people }]);
  });

  it("matches the issue column regardless of case and spaces", () => {
    const columns = rowFormColumns({ issues: [issue("  soru 1 ")] }, spec);
    expect(columns).toEqual([{ header: "Soru 1" }]);
  });

  it("shows every column, in template order, when an issue is not tied to a known column", () => {
    for (const issues of [[issue(null)], [issue("Bilinmeyen")], []]) {
      const columns = rowFormColumns({ issues }, spec);
      expect(columns.map((column) => column.header)).toEqual(spec.headers);
      expect(columns[0]).toEqual({ header: "Değerlendirilen (e-posta)", options: people });
    }
  });
});
