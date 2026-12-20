// A participant's role in their squad (Efe rev41): Product Owner, Tech Lead, QA, DevOps, Engineering.
// Read from `ortak.users.squad_role`, which exists only in the local database for now: it is not in
// the shared database nor in `src/types/database.ts` (never edited by hand), so the rows are checked
// with the local schema below. Without the column every role is simply unknown and no badge shows.
import { z } from "zod";

export const SQUAD_ROLES = ["product_owner", "tech_lead", "qa", "devops", "engineering"] as const;

export type SquadRole = (typeof SQUAD_ROLES)[number];

export const SQUAD_ROLE_LABELS: Record<SquadRole, string> = {
  product_owner: "Product Owner",
  tech_lead: "Tech Lead",
  qa: "QA",
  devops: "DevOps",
  engineering: "Engineering",
};

export function isSquadRole(value: unknown): value is SquadRole {
  return typeof value === "string" && (SQUAD_ROLES as readonly string[]).includes(value);
}

/** Rows of `select id, squad_role` on `ortak.users`. */
export const squadRoleRowsSchema = z.array(
  z.object({ id: z.string(), squad_role: z.string().nullable().optional() }),
);

/** User id → role; unknown or empty values are left out. Malformed data gives an empty map. */
export function toSquadRoleMap(data: unknown): Record<string, SquadRole> {
  const parsed = squadRoleRowsSchema.safeParse(data ?? []);
  if (!parsed.success) return {};
  const roles: Record<string, SquadRole> = {};
  for (const row of parsed.data) {
    if (isSquadRole(row.squad_role)) roles[row.id] = row.squad_role;
  }
  return roles;
}
