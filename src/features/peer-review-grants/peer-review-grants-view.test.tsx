import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { PeerReviewGrantsPageData } from "./load-peer-review-grants";
import { PeerReviewGrantsView } from "./peer-review-grants-view";

const DATA: PeerReviewGrantsPageData = {
  members: [
    { userId: "a", fullName: "Zeynep Ak", isSelf: true, isProgramTeam: true, activeGrant: null },
    { userId: "b", fullName: "—", isSelf: false, isProgramTeam: true, activeGrant: null },
    {
      userId: "c",
      fullName: "—",
      isSelf: false,
      isProgramTeam: true,
      activeGrant: { grantedAt: "2026-12-01T10:00:00Z", grantedByName: "Zeynep Ak" },
    },
  ],
  history: [],
};

function render(data: PeerReviewGrantsPageData = DATA): string {
  return renderToStaticMarkup(<PeerReviewGrantsView data={data} onGrant={vi.fn()} onRevoke={vi.fn()} />);
}

describe("PeerReviewGrantsView · no contact addresses (084 G2)", () => {
  it("writes 'İsim eksik' for a member without a name, nothing in its place", () => {
    const html = render();
    expect(html).toContain("İsim eksik");
    expect(html).toContain("Profil eksik");
    expect(html).toContain('title="Profilde ad soyad tanımlı değil"');
    expect(html).not.toMatch(/e-posta/i);
  });

  it("searches by name only and puts no address in the page", () => {
    const html = render();
    expect(html).toContain('placeholder="İsim ara…"');
    expect(html).toContain('aria-label="İsim ara"');
    // The page source carries no address-like text.
    expect(html).not.toMatch(/[^\s"'<>]+@[^\s"'<>]+\.[a-z]{2,}/i);
  });

  // Efe (23 Ara): "bunları sil": no Tümü / Yetkili / Yetkisiz filter; every member is listed.
  it("has no grant status filter and lists everyone", () => {
    const html = render();
    expect(html).not.toContain('aria-label="Yetki durumu filtresi"');
    expect(html).not.toMatch(/>Tümü<|>Yetkisiz</);
    expect(html).toContain("İsim eksik");
    expect(html).toContain("Profil eksik");
  });
});
