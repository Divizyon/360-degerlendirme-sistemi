import { readdirSync, readFileSync } from "node:fs";

import type { ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Role } from "@/lib/auth/roles";

// Direktör dönem sayfalarını açamaz (gizlilik, ADR-0005): veri okunmadan Sonuçlar'a yönlendirilir. Gerçek rol
// kontrolü (lib/auth/guard) çalışır.
const state = vi.hoisted(() => ({ role: "direktor", logged: [] as unknown[] }));
const getPeriodList = vi.hoisted(() => vi.fn());
const getResultsPageData = vi.hoisted(() => vi.fn());
const getInventoryResultsPageData = vi.hoisted(() => vi.fn());

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getClaims: async () => ({ data: { claims: { sub: "11111111-1111-1111-1111-111111111111" } }, error: null }) },
    schema: () => ({
      from: () => ({
        select: () => ({
          eq: async () => ({ data: [{ expires_at: null, roles: { key: state.role, app_id: "degerlendirme" } }], error: null }),
        }),
      }),
      rpc: async (_name: string, args: unknown) => {
        state.logged.push(args);
        return { data: null, error: null };
      },
    }),
  }),
}));
vi.mock("@/features/period/period-list-data", () => ({ getPeriodList }));
vi.mock("@/features/results/data", () => ({ getResultsPageData }));
vi.mock("@/features/results/inventory-results-data", () => ({ getInventoryResultsPageData }));

import { DIRECTOR_HOME } from "./director-gate";
import PeriodsPage from "@/app/donemler/page";
import PeriodResultsPage from "@/app/donemler/[periodId]/sonuclar/page";

const PERIOD_ID = "22222222-2222-4222-8222-222222222222";
const STOP = { ok: false as const, message: "veri okundu" };

/** Sayfanın Suspense içindeki asenkron içeriğini çalıştırır. */
async function renderContent(page: ReactNode): Promise<string> {
  const suspense = (page as ReactElement<{ children: ReactElement<{ children: ReactElement }> }>).props.children;
  const content = suspense.props.children as ReactElement<object> & { type: (props: object) => Promise<ReactNode> };
  return renderToStaticMarkup(await content.type(content.props));
}

const openList = () => renderContent(PeriodsPage({ params: Promise.resolve({}), searchParams: Promise.resolve({}) }));
const openResults = () =>
  renderContent(PeriodResultsPage({ params: Promise.resolve({ periodId: PERIOD_ID }), searchParams: Promise.resolve({}) }));

/** /donemler altındaki bütün sayfa dosyaları. */
function pageFiles(dir = "src/app/donemler"): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return pageFiles(path);
    return entry.name === "page.tsx" ? [path] : [];
  });
}

describe("dönem sayfaları ve direktör", () => {
  it.each(pageFiles())("%s: ilk async içerik yönlendirmeyle başlar", (path) => {
    const source = readFileSync(path, "utf8").replaceAll("\r\n", "\n");
    const content = source.slice(source.indexOf("\nasync function "));
    // İlk await, başka hiçbir okumadan önce.
    expect(content.slice(content.indexOf("await "))).toMatch(/^await redirectDirector\(\);/);
  });

  beforeEach(() => {
    state.logged = [];
    getPeriodList.mockReset().mockResolvedValue(STOP);
    getInventoryResultsPageData.mockReset().mockResolvedValue({ ok: true, data: null });
    getResultsPageData.mockReset().mockResolvedValue(STOP);
  });

  it("dönem listesinde direktörü Sonuçlar'a yönlendirir, veri okumaz ve reddi kaydeder", async () => {
    state.role = "direktor";
    await expect(openList()).rejects.toThrow(`redirect:${DIRECTOR_HOME}`);
    expect(getPeriodList).not.toHaveBeenCalled();
    expect(state.logged).toHaveLength(1);
  });

  it("kişi sonuçlarında direktörü yönlendirir ve hiçbir sonuç verisini okumaz", async () => {
    state.role = "direktor";
    await expect(openResults()).rejects.toThrow(`redirect:${DIRECTOR_HOME}`);
    expect(getInventoryResultsPageData).not.toHaveBeenCalled();
    expect(getResultsPageData).not.toHaveBeenCalled();
    expect(state.logged).toHaveLength(1);
  });

  it.each<Role>(["program_ekibi", "mentor", "katilimci"])("%s için davranış değişmez: karar sayfanın kendi iznindedir", async (role) => {
    state.role = role;
    expect(await openList()).toContain(STOP.message);
    expect(await openResults()).toContain(STOP.message);
    expect(getPeriodList).toHaveBeenCalledTimes(1);
    expect(getResultsPageData).toHaveBeenCalledWith(PERIOD_ID);
    expect(state.logged).toEqual([]);
  });
});
