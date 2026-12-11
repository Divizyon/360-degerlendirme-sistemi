// Roles of the 360 app, as defined in divizyon-veri
// (ortak.roles where app_id = 'degerlendirme'). Each person has one role
// (ADR-0005). The catalog is a draft until the PO approves it; if a key
// changes there, change it here too.
import { z } from "zod";

/** ortak.apps.id of this app. */
export const APP_ID = "degerlendirme";

export const ROLES = ["program_ekibi", "direktor", "mentor", "katilimci"] as const;

export type Role = (typeof ROLES)[number];

export function isRole(value: string): value is Role {
  return (ROLES as readonly string[]).includes(value);
}

export const AUTH_MESSAGES = {
  notSignedIn: "Oturum açmanız gerekiyor.",
  noRole: "Hesabınıza bu uygulama için rol atanmamış. Program ekibiyle görüşün.",
  forbidden: "Bu işlem için yetkiniz yok.",
  invalidCredentials: "E-posta veya şifre hatalı. Bilgilerinizi kontrol edip tekrar deneyin.",
  signInFailed: "Giriş yapılamadı. Lütfen tekrar deneyin.",
} as const;

/** A row of ortak.user_roles with its role, as the role query returns it. */
const userRoleRowSchema = z.object({
  expires_at: z.string().nullable(),
  roles: z.object({ key: z.string(), app_id: z.string() }).nullable(),
});

export type UserRoleRow = z.infer<typeof userRoleRowSchema>;

export const userRoleRowsSchema = z.array(userRoleRowSchema);

export type ActiveRole =
  | { ok: true; role: Role }
  | { ok: false; reason: "none" | "several" };

/**
 * True when the row gives `role` in this app and has not expired.
 * Rows of other apps (e.g. marketplace's `program_team`) never match.
 */
export function rowHoldsRole(row: UserRoleRow, role: Role, now: Date): boolean {
  if (row.roles === null || row.roles.app_id !== APP_ID) return false;
  if (row.expires_at !== null && new Date(row.expires_at) <= now) return false;
  return row.roles.key === role;
}

/**
 * Picks the person's role in this app from their role rows.
 * Rows of other apps, expired rows and unknown keys are ignored.
 * More than one role breaks the one-role rule, so no role is chosen.
 */
export function pickActiveRole(rows: UserRoleRow[], now: Date): ActiveRole {
  const roles = new Set<Role>();

  for (const row of rows) {
    if (row.roles === null || row.roles.app_id !== APP_ID) continue;
    if (row.expires_at !== null && new Date(row.expires_at) <= now) continue;
    if (isRole(row.roles.key)) roles.add(row.roles.key);
  }

  if (roles.size === 0) return { ok: false, reason: "none" };
  if (roles.size > 1) return { ok: false, reason: "several" };
  return { ok: true, role: [...roles][0] };
}
