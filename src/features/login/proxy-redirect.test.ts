import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createServerClient: vi.fn(),
  getClaims: vi.fn(),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: mocks.createServerClient,
}));

vi.mock("@/lib/supabase/env", () => ({
  getSupabaseEnv: () => ({
    url: "https://example.supabase.co",
    publishableKey: "test-publishable-key",
  }),
}));

import { updateSession } from "@/lib/supabase/proxy";

describe("updateSession", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createServerClient.mockImplementation((_url, _key, options) => ({
      auth: {
        getClaims: async () => {
          const result = await mocks.getClaims(options);
          return result;
        },
      },
    }));
  });

  it("redirects signed-out requests to /giris with next and preserves refreshed cookies", async () => {
    mocks.getClaims.mockImplementation(
      async (options: {
        cookies: {
          setAll: (
            cookies: Array<{ name: string; value: string; options?: Record<string, unknown> }>,
            headers: Record<string, string>,
          ) => void;
        };
      }) => {
        options.cookies.setAll(
          [{ name: "sb-auth-token", value: "", options: { path: "/", maxAge: 0 } }],
          { "Cache-Control": "no-store" },
        );
        return { data: null, error: null };
      },
    );

    const request = new NextRequest("http://localhost:3000/donemler?durum=acik");
    const response = await updateSession(request);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/giris?next=%2Fdonemler%3Fdurum%3Dacik",
    );
    expect(response.cookies.get("sb-auth-token")?.value).toBe("");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("redirects signed-out root requests to /giris without next", async () => {
    mocks.getClaims.mockResolvedValue({ data: null, error: null });

    const request = new NextRequest("http://localhost:3000/");
    const response = await updateSession(request);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost:3000/giris");
  });

  it("allows signed-out requests to /giris without redirecting", async () => {
    mocks.getClaims.mockResolvedValue({ data: null, error: null });

    const request = new NextRequest("http://localhost:3000/giris");
    const response = await updateSession(request);

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  });

  it("allows signed-in requests through", async () => {
    mocks.getClaims.mockResolvedValue({
      data: { claims: { sub: "user-123" } },
      error: null,
    });

    const request = new NextRequest("http://localhost:3000/donemler");
    const response = await updateSession(request);

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  });
});
