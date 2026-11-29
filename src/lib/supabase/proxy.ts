// Session refresh, called from src/proxy.ts on every request.
// It only keeps the session cookie fresh. It does not redirect: access
// control lives in the (app) layout and in each Server Action.
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { getSupabaseEnv } from "./env";

export async function updateSession(request: NextRequest) {
  const { url, publishableKey } = getSupabaseEnv();
  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        // Auth responses must not be cached (one user's session could be
        // served to another), so pass on the no-cache headers.
        Object.entries(headers).forEach(([key, value]) =>
          response.headers.set(key, value),
        );
      },
    },
  });

  // Do not add code between createServerClient and getClaims().
  // getClaims() verifies the JWT and refreshes the session if needed.
  await supabase.auth.getClaims();

  // Return this exact response so the refreshed cookies reach the browser.
  return response;
}
