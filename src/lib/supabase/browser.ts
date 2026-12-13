// Browser client. Use only on the sign-in / sign-out screens.
// Reading and writing data goes through the server client.
import { createBrowserClient } from "@supabase/ssr";

import { getSupabaseEnv } from "./env";

export function createClient() {
  const { url, publishableKey } = getSupabaseEnv();
  return createBrowserClient(url, publishableKey);
}
