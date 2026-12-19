import { prerender } from "react-dom/static";
import { describe, expect, it } from "vitest";

import { ROLE_AVATAR_TONES } from "./app-nav";
import { PendingCountBadge } from "./pending-badge-view";

async function renderAll(node: React.ReactNode): Promise<string> {
  const { prelude } = await prerender(node);
  return new Response(prelude).text();
}

describe("PendingCountBadge sidebar", () => {
  it("shows the open task count as an amber badge on the icon (prototype .cnt)", async () => {
    const html = await renderAll(<PendingCountBadge countPromise={Promise.resolve(3)} variant="sidebar" />);
    expect(html).toContain('data-pending-badge="sidebar"');
    expect(html).toContain("bg-[var(--accent-on-inverse)]");
    expect(html).toContain("group-data-[expanded=true]/side:opacity-0");
    expect(html).toContain("group-data-[expanded=true]/side:opacity-100");
    expect(html).toContain("3");
  });

  it("shows nothing without open tasks", async () => {
    const html = await renderAll(<PendingCountBadge countPromise={Promise.resolve(0)} variant="sidebar" />);
    expect(html).not.toContain("data-pending-badge");
  });

  it("formats unread notification counts with 9+ cap and okunmamış label", async () => {
    const html = await renderAll(
      <PendingCountBadge countPromise={Promise.resolve(12)} variant="sidebar" kind="unread" />,
    );
    expect(html).toContain('data-unread-badge="sidebar"');
    expect(html).toContain("9+");
    expect(html).toContain("okunmamış");
  });
});

describe("ROLE_AVATAR_TONES", () => {
  it("gives each role its own avatar colour", () => {
    expect(new Set(Object.values(ROLE_AVATAR_TONES)).size).toBe(4);
  });
});
