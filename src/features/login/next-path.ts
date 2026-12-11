const LOGIN_PATH = "/giris";
const DEFAULT_NEXT_PATH = "/";
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

/**
 * Validates a post-login redirect target so open redirects (e.g. `//evil.com`,
 * `https://evil.com`, `/\evil.com`) are rejected. Only internal paths starting
 * with a single `/` are allowed; everything else falls back to `/`.
 */
export function sanitizeNextPath(
  value: string | string[] | null | undefined,
): string {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== "string") return DEFAULT_NEXT_PATH;

  const trimmed = raw.trim();
  if (
    trimmed.length === 0 ||
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    CONTROL_CHARS.test(trimmed)
  ) {
    return DEFAULT_NEXT_PATH;
  }

  try {
    const parsed = new URL(trimmed, "http://localhost");
    if (parsed.origin !== "http://localhost") {
      return DEFAULT_NEXT_PATH;
    }
    // Dot segments can normalize to a protocol-relative path
    // ("/..//evil.com" → "//evil.com"), so check the result again.
    if (parsed.pathname.startsWith("//")) {
      return DEFAULT_NEXT_PATH;
    }
    if (parsed.pathname === LOGIN_PATH || parsed.pathname.startsWith(`${LOGIN_PATH}/`)) {
      return DEFAULT_NEXT_PATH;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return DEFAULT_NEXT_PATH;
  }
}
