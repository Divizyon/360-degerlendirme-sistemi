// User-facing messages for period creation (US 1.1.1).
// Kept in a plain module so Client Components can read them without pulling
// server-side creation rules into the browser bundle. Session and permission
// messages come from `AUTH_MESSAGES` (`@/lib/auth/roles`).

export const MESSAGES = {
  invalidForm: "Formdaki hataları düzeltin.",
  conflict: "Bu sprint ve ekip için zaten taslak veya açık bir dönem var.",
  unexpected: "Dönem oluşturulamadı. Lütfen tekrar deneyin.",
} as const;
