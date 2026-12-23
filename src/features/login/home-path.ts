import type { Role } from "@/lib/auth/roles";

const LOGIN_PATH = "/giris";

// Each target is a page in that role's own menu (nav-items.ts).
// Efe (21 Ara): the program team opens on "Genel bakış" (was /donemler).
const HOME_PATH_BY_ROLE: Record<Role, string> = {
  program_ekibi: "/genel-bakis",
  direktor: "/sonuclar/ekipler",
  // Efe (23 Ara): the mentor opens on their own "Genel bakış".
  mentor: "/mentor-genel-bakis",
  katilimci: "/ozetim",
};

export type HomeRoleState =
  | { status: "signed-out" }
  | { status: "no-role" }
  | { status: "ok"; role: Role };

/**
 * Where "/" sends a person. Signed-out and no-role both go to the login
 * page, which already shows the no-role message.
 */
export function getHomePath(state: HomeRoleState): string {
  if (state.status === "ok") return HOME_PATH_BY_ROLE[state.role];
  return LOGIN_PATH;
}
