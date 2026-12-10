// Inventory of access checks that do not go through requirePermission or
// requireRole (CU-z8r3feamuj). Those two log every denial; a check written
// another way is not logged. The lists below are the known ones (to be moved
// in a later task); a new file in either list fails this test.
//
// A third check keeps checkPermission (no log, no message) out of Server
// Actions, where it would be a silent gate.
//
// It does not find an action with no check at all: that is the rule in
// AGENTS.md (every Server Action checks the session and role first) and review.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const SRC = fileURLToPath(new URL("../..", import.meta.url));

/** Files that call ortak.has_permission themselves and deny on false. */
const KNOWN_OWN_PERMISSION_CHECK = [
  "features/evaluation-weights/supabase-deps.ts",
  "features/import-correction/supabase-deps.ts",
  "features/period-question/supabase-deps.ts",
  "features/question-import/data.ts",
  "features/question-scores/supabase-deps.ts",
  "features/results/supabase-deps.ts",
];

/** Files that read the role with getCurrentUser and compare it themselves. */
const KNOWN_OWN_ROLE_CHECK = [
  "features/evaluation/get-assigned-evaluations.ts",
  "features/evaluation/get-my-notifications.ts",
  "features/period/get-evaluation-form.ts",
  "features/results/baseline-comparison-data.ts",
  "features/results/competency-trend-data.ts",
  "features/results/get-overall-completion.ts",
  "features/results/peer-comparison-data.ts",
];

const OWN_PERMISSION_CHECK = /\.rpc\(\s*"has_permission"/;
const SERVER_ACTION = /["']use server["']/;
const UNLOGGED_CHECK = /\bcheckPermission\b/;
const OWN_ROLE_CHECK = /import\s*\{[^}]*\bgetCurrentUser\b[^}]*\}\s*from\s*"@\/lib\/auth\/guard"/;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

function matching(...patterns: RegExp[]): string[] {
  return sourceFiles(SRC)
    .map((path) => relative(SRC, path).replaceAll("\\", "/"))
    .filter((path) => !path.startsWith("lib/auth/"))
    .filter((path) => {
      const text = readFileSync(join(SRC, path), "utf8");
      return patterns.every((pattern) => pattern.test(text));
    })
    .sort();
}

const HINT =
  "Use requirePermission/requireRole for a gate (a denial is logged there), " +
  "or checkPermission when it only decides what to show.";

describe("access checks outside lib/auth", () => {
  it(`no new file calls has_permission itself. ${HINT}`, () => {
    expect(matching(OWN_PERMISSION_CHECK)).toEqual([...KNOWN_OWN_PERMISSION_CHECK].sort());
  });

  it(`no new file checks the role with getCurrentUser. ${HINT}`, () => {
    expect(matching(OWN_ROLE_CHECK)).toEqual([...KNOWN_OWN_ROLE_CHECK].sort());
  });

  it("no Server Action file uses checkPermission", () => {
    expect(
      matching(SERVER_ACTION, UNLOGGED_CHECK),
      "checkPermission only decides what to show: it neither logs the denial nor returns a message. " +
        "A Server Action must gate with requirePermission/requireRole, which log the denial once.",
    ).toEqual([]);
  });
});
