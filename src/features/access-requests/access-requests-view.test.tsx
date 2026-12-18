import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { AccessRequestsSection } from "./access-requests-section";
import { RequestAccessCard } from "./request-access-card";
import type { AccessRequestRow } from "./rpc-types";

const ME = "11111111-1111-4111-8111-111111111111";

function row(over: Partial<AccessRequestRow>): AccessRequestRow {
  return {
    id: "r1",
    requester_id: "other",
    requester_name: "Deniz Test",
    kind: "peer_review",
    note: "Kayıtlara bakmam gerek",
    status: "pending",
    created_at: "2026-12-18T10:00:00Z",
    decided_by_name: null,
    decided_at: null,
    decision_note: null,
    ...over,
  };
}

function text(html: string): string {
  return html.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
}

describe("RequestAccessCard", () => {
  it("shows an active Yetki iste button when there is no pending request", () => {
    const html = renderToStaticMarkup(<RequestAccessCard latest={null} onRequest={vi.fn()} onCancel={vi.fn()} />);
    expect(text(html)).toContain("Yetki iste");
    expect(html).not.toContain(" disabled=\"\"");
  });

  it("shows the pending status with date and a cancel button instead", () => {
    const html = renderToStaticMarkup(
      <RequestAccessCard latest={row({ requester_id: ME })} onRequest={vi.fn()} onCancel={vi.fn()} />,
    );
    expect(text(html)).toContain("Bekliyor");
    expect(text(html)).toContain("18 Ara 2026");
    expect(text(html)).toContain("İptal et");
    expect(text(html)).not.toContain("Yetki iste");
  });

  it("explains a rejection with its note and allows a new request", () => {
    const html = renderToStaticMarkup(
      <RequestAccessCard
        latest={row({ status: "rejected", decided_at: "2026-12-18T12:00:00Z", decision_note: "Şimdilik gerek yok" })}
        onRequest={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(text(html)).toContain("reddedildi: “Şimdilik gerek yok”");
    expect(text(html)).toContain("Yetki iste");
  });
});

describe("AccessRequestsSection", () => {
  it("lists pending requests with approve and reject, but not on one's own", () => {
    const html = renderToStaticMarkup(
      <AccessRequestsSection
        pending={[row({}), row({ id: "r2", requester_id: ME, requester_name: "Ben Test", note: null })]}
        decided={[row({ id: "r3", status: "approved", decided_by_name: "Yeliz Test", decided_at: "2026-12-17T10:00:00Z" })]}
        currentUserId={ME}
        onDecide={vi.fn()}
      />,
    );
    const t = text(html);
    expect(t).toContain("Bekleyen talepler 2");
    expect(t).toContain("“Kayıtlara bakmam gerek”");
    expect(t.match(/Onayla(?!n)/g)).toHaveLength(1);
    expect(t).toContain("Kendi talebine karar veremezsin.");
    expect(t).toContain("Karar verilen talepler (1)");
    expect(t).toContain("Onaylandı");
  });

  it("shows an empty message when nothing is pending", () => {
    const html = renderToStaticMarkup(
      <AccessRequestsSection pending={[]} decided={[]} currentUserId={ME} onDecide={vi.fn()} />,
    );
    expect(text(html)).toContain("Bekleyen yetki talebi yok.");
  });
});
