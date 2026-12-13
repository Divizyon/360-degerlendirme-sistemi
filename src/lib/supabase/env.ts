// Reads the public Supabase settings. Only the publishable key is used here;
// the secret key must never be read in this file or sent to the browser.
//
// NEXT_PUBLIC_* variables are inlined at build time, so they must be
// referenced literally (process.env.NEXT_PUBLIC_...), not via a dynamic key.

export function getSupabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !publishableKey) {
    throw new Error(
      "Missing Supabase env: set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local (see .env.example).",
    );
  }

  return { url, publishableKey };
}
