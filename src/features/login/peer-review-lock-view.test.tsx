import { prerender } from "react-dom/static";
import { describe, expect, it } from "vitest";

import { PeerReviewLock } from "./peer-review-lock-view";

async function renderAll(node: React.ReactNode): Promise<string> {
  const { prelude } = await prerender(node);
  return new Response(prelude).text();
}

describe("PeerReviewLock", () => {
  it("shows a lock when the user has no peer-review access", async () => {
    const html = await renderAll(<PeerReviewLock accessPromise={Promise.resolve(false)} variant="sidebar" />);
    expect(html).toContain("data-peer-review-lock");
    expect(html).toContain("(yetki gerekli)");
  });

  it("shows nothing when the user has access", async () => {
    const html = await renderAll(<PeerReviewLock accessPromise={Promise.resolve(true)} variant="sidebar" />);
    expect(html).not.toContain("yetki gerekli");
  });
});
