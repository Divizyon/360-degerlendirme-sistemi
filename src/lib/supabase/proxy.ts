// Session refresh and optimistic sign-in redirect, called from src/proxy.ts
// on every matched request. Real access control (role and permission checks)
// lives in each page, Server Action, and database RLS — proxy is not the only gate.
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { sanitizeNextPath } from "@/features/login/next-path";
import { readUserId } from "@/lib/auth/claims";

import { getSupabaseEnv } from "./env";

const LOGIN_PATH = "/giris";

/**
 * A Server Action is a POST carrying the next-action header. Redirecting it
 * to /giris gives the form an unreadable 307 and loses what was typed; let it
 * through so its own requireRole answers "Oturum açmanız gerekiyor.".
 */
function isServerActionRequest(request: NextRequest): boolean {
  return request.method !== "GET" && request.headers.has("next-action");
}

/** The requested path for ?next=, without Next.js' internal _rsc cache key. */
function requestedPathFor(request: NextRequest): string {
  const params = new URLSearchParams(request.nextUrl.search);
  params.delete("_rsc");
  const search = params.toString();
  return `${request.nextUrl.pathname}${search ? `?${search}` : ""}`;
}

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
  const claims = await supabase.auth.getClaims();

  let isSignedIn: boolean;
  try {
    isSignedIn = readUserId(claims) !== null;
  } catch (error) {
    // Temporary auth failure (network, Supabase 5xx): do not treat a signed-in
    // person as signed out. Let the request through; pages and actions still
    // check the session and role themselves.
    console.error("[proxy] getClaims failed", error);
    return response;
  }

  const isLoginRoute =
    request.nextUrl.pathname === LOGIN_PATH ||
    request.nextUrl.pathname.startsWith(`${LOGIN_PATH}/`);

  if (!isSignedIn && !isLoginRoute && !isServerActionRequest(request)) {
    const loginUrl = request.nextUrl.clone();
    const safeNext = sanitizeNextPath(requestedPathFor(request));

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
