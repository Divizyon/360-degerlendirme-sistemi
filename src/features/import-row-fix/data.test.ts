import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ServerClient } from "@/lib/auth/guard";

const mocks = vi.hoisted(() => ({
  checkPermission: vi.fn(),
  createClient: vi.fn(),
  connection: vi.fn(async () => {}),
  loadFixableImport: vi.fn(),
  listFixableRows: vi.fn(),
  loadFixSpec: vi.fn(),
  rowFormColumns: vi.fn(() => []),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: mocks.connection }));
// Only checkPermission: if the code used requirePermission (which logs a denial), the test fails.
vi.mock("@/lib/auth/guard", () => ({ checkPermission: mocks.checkPermission }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("@/lib/import/fix-row-supabase", () => ({ listFixableRows: mocks.listFixableRows }));
vi.mock("./load-import", () => ({ loadFixableImport: mocks.loadFixableImport }));
vi.mock("./fix-spec", () => ({ loadFixSpec: mocks.loadFixSpec }));
vi.mock("./form-columns", () => ({ rowFormColumns: mocks.rowFormColumns }));

import { getFixableRowsData } from "./data";

const IMPORT_ID = "00000000-0000-4000-8000-000000000201";
const client = { fake: true } as unknown as ServerClient;

describe("getFixableRowsData (US 2.4.4, CU-z8r3feamuj)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createClient.mockResolvedValue(client);
  });

  it("asks import_rows:update without logging, and hides the section when the answer is no", async () => {
    mocks.checkPermission.mockResolvedValue(false);

    expect(await getFixableRowsData(IMPORT_ID)).toBeNull();
    expect(mocks.checkPermission).toHaveBeenCalledExactlyOnceWith("import_rows", "update", { supabase: client });
    expect(mocks.loadFixableImport).not.toHaveBeenCalled();
  });

  it("reads the import with the same client when allowed", async () => {
    mocks.checkPermission.mockResolvedValue(true);
    mocks.loadFixableImport.mockResolvedValue({ id: IMPORT_ID, kind: "peer_import", periodId: "p", status: "done" });
    mocks.listFixableRows.mockResolvedValue([]);

    expect(await getFixableRowsData(IMPORT_ID)).toEqual({ rows: [] });
    expect(mocks.loadFixableImport).toHaveBeenCalledWith(client, IMPORT_ID);
    expect(mocks.listFixableRows).toHaveBeenCalledWith(client, IMPORT_ID);
  });
});
