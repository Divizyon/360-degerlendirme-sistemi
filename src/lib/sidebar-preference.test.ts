import { describe, expect, it, vi } from "vitest";

import {
  readSidebarAutoOpen,
  SIDEBAR_AUTO_OPEN_KEY,
  SIDEBAR_PREFERENCE_EVENT,
  writeSidebarAutoOpen,
} from "./sidebar-preference";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

describe("sidebar auto-open preference (Efe rev22)", () => {
  it("is off by default and when storage is missing or broken", () => {
    expect(readSidebarAutoOpen(memoryStorage())).toBe(false);
    expect(readSidebarAutoOpen(null)).toBe(false);
    expect(
      readSidebarAutoOpen({
        getItem: () => {
          throw new Error("blocked");
        },
      }),
    ).toBe(false);
    expect(readSidebarAutoOpen(memoryStorage({ [SIDEBAR_AUTO_OPEN_KEY]: "yes" }))).toBe(false);
  });

  it("saves the choice under divizyon.sidebar.autoOpen and announces it in this tab", () => {
    const storage = memoryStorage();
    const target = { dispatchEvent: vi.fn(() => true) };

    expect(writeSidebarAutoOpen(true, storage, target)).toBe(true);
    expect(storage.getItem(SIDEBAR_AUTO_OPEN_KEY)).toBe("true");
    expect(readSidebarAutoOpen(storage)).toBe(true);
    expect(target.dispatchEvent).toHaveBeenCalledWith(expect.objectContaining({ type: SIDEBAR_PREFERENCE_EVENT }));

    writeSidebarAutoOpen(false, storage, target);
    expect(readSidebarAutoOpen(storage)).toBe(false);
  });

  it("reports a failed save without throwing", () => {
    const broken = {
      setItem: () => {
        throw new Error("quota");
      },
    };
    expect(writeSidebarAutoOpen(true, broken, null)).toBe(false);
  });
});
