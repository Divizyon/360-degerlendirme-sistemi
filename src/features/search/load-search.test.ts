import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it, vi } from "vitest";

import { loadSearch, type LoadSearchDeps } from "./load-search";
import { SEARCH_MESSAGES } from "./search";

function deps(overrides: Partial<LoadSearchDeps> = {}): LoadSearchDeps {
  return {
    authorize: vi.fn(async () => ({ ok: true as const, role: "mentor" as const })),
    search: vi.fn(async () => [{ kind: "team", id: 7, title: "Demo Ekip", subtitle: "4 üye" }]),
    logError: vi.fn(),
    ...overrides,
  };
}

describe("loadSearch", () => {
  it("checks the session first and never calls the RPC when denied", async () => {
    const d = deps({ authorize: vi.fn(async () => ({ ok: false as const, message: "Giriş yap." })) });
    expect(await loadSearch("demo", 5, d)).toEqual({ ok: false, message: "Giriş yap." });
    expect(d.search).not.toHaveBeenCalled();
  });

  it("does not query the database for a short query", async () => {
    const d = deps();
    const result = await loadSearch("d", 5, d);
    expect(result).toEqual({ ok: true, data: { check: { status: "tooShort", query: "d" }, groups: [] } });
    expect(d.search).not.toHaveBeenCalled();
  });

  it("passes trimmed query and limit, and groups with role links", async () => {
    const d = deps();
    const result = await loadSearch("  demo ", 5, d);
    expect(d.search).toHaveBeenCalledWith("demo", 5);
    expect(result.ok && result.data.groups).toEqual([
      {
        kind: "team",
        label: "Ekipler",
        items: [{ kind: "team", id: "7", title: "Demo Ekip", subtitle: "4 üye", href: "/ekip-sonuclarim" }],
      },
    ]);
  });

  it("returns a plain message (no technical detail) when the RPC fails", async () => {
    const d = deps({ search: vi.fn(async () => Promise.reject(new Error("relation does not exist"))) });
    expect(await loadSearch("demo", 5, d)).toEqual({ ok: false, message: SEARCH_MESSAGES.failed });
    expect(d.logError).toHaveBeenCalled();
  });
});

describe("search access checks (src/lib/auth kapsamı)", () => {
  const read = (name: string) => readFileSync(fileURLToPath(new URL(name, import.meta.url)), "utf8");

  it("the Server Action gates with requireRole before searching, never with checkPermission", () => {
    const source = read("./actions.ts");
    expect(source).toMatch(/requireRole\(ROLES/);
    expect(source).not.toMatch(/\b(?:checkPermission|getCurrentRole)\b/);
  });

  it("the page read gates with requireRole and is server-only", () => {
    const source = read("./data.ts");
    expect(source).toMatch(/import "server-only"/);
    expect(source).toMatch(/requireRole\(ROLES/);
  });
});
