// Session refresh and optimistic sign-in redirect, called from src/proxy.ts
// on every matched request. Real access control (role and permission checks)
// lives in each page, Server Action, and database RLS — proxy is not the only gate.
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { sanitizeNextPath } from "@/features/login/next-path";

import { getSupabaseEnv } from "./env";

const LOGIN_PATH = "/giris";

export async function updateSession(request: NextRequest) {
  const { url, publishableKey } = getSupabaseEnv();
  let response = NextResponse.next({ request });
  let authHeaders: Record<string, string> = {};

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
        authHeaders = headers;
        Object.entries(headers).forEach(([key, value]) =>
          response.headers.set(key, value),
        );
      },
    },
  });

  // Do not add code between createServerClient and getClaims().
  // getClaims() verifies the JWT and refreshes the session if needed.
  const { data, error } = await supabase.auth.getClaims();

  const sub =
    !error && typeof data?.claims.sub === "string"
      ? data.claims.sub.trim()
      : "";
  const isSignedIn = sub.length > 0;
  const isLoginRoute =
    request.nextUrl.pathname === LOGIN_PATH ||
    request.nextUrl.pathname.startsWith(`${LOGIN_PATH}/`);

  if (!isSignedIn && !isLoginRoute) {
    const loginUrl = request.nextUrl.clone();
    const requestedPath = `${request.nextUrl.pathname}${request.nextUrl.search}`;
    const safeNext = sanitizeNextPath(requestedPath);

    loginUrl.pathname = LOGIN_PATH;
    loginUrl.search = "";
    if (safeNext !== "/") {
      loginUrl.searchParams.set("next", safeNext);
    }

    const redirectResponse = NextResponse.redirect(loginUrl);
    // Preserve any cookies and no-cache headers refreshed by Supabase above.
    for (const cookie of response.cookies.getAll()) {
      redirectResponse.cookies.set(cookie);
    }
    Object.entries(authHeaders).forEach(([key, value]) => {
      redirectResponse.headers.set(key, value);
    });
    return redirectResponse;
  }

  // Return this exact response so the refreshed cookies reach the browser.
  return response;
}
