import type { ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AUTH_MESSAGES, type Role } from "@/lib/auth/roles";

// Direktör dönem sayfalarını açamaz (gizlilik, ADR-0005): ret veri okunmadan gelir. Gerçek requireRole çalışır.
const state = vi.hoisted(() => ({ role: "direktor", logged: [] as unknown[] }));
const getPeriodList = vi.hoisted(() => vi.fn());
const getResultsPageData = vi.hoisted(() => vi.fn());
const getInventoryResultsPageData = vi.hoisted(() => vi.fn());

vi.mock("server-only", () => ({}));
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

describe("dönem sayfaları ve direktör", () => {
  beforeEach(() => {
    state.logged = [];
    getPeriodList.mockReset().mockResolvedValue(STOP);
    getInventoryResultsPageData.mockReset().mockResolvedValue({ ok: true, data: null });
    getResultsPageData.mockReset().mockResolvedValue(STOP);
  });

  it("direktöre dönem listesini göstermez, veri okumaz ve reddi kaydeder", async () => {
    state.role = "direktor";
    const html = await openList();
    expect(html).toContain(AUTH_MESSAGES.forbidden);
    expect(html).not.toContain("Değerlendirme oluştur");
    expect(getPeriodList).not.toHaveBeenCalled();
    expect(state.logged).toHaveLength(1);
  });

  it("direktöre kişi sonuçlarını göstermez ve hiçbir sonuç verisini okumaz", async () => {
    state.role = "direktor";
    expect(await openResults()).toContain(AUTH_MESSAGES.forbidden);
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
