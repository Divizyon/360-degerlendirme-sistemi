import { describe, expect, it, vi } from "vitest";

import { fetchAllPages } from "./fetch-all-pages";

/** max_rows'u taklit eden sahte sunucu: istenen aralığı verir ama en fazla `maxRows` satır döner. */
function server(total: number, maxRows: number) {
  const data = Array.from({ length: total }, (_, i) => i);
  return vi.fn(async (from: number, to: number) => data.slice(from, Math.min(to + 1, from + maxRows)));
}

describe("fetchAllPages", () => {
  it("sınırdan fazla satırı eksiksiz okur", async () => {
    const fetchPage = server(2500, 1000);

    const rows = await fetchAllPages(fetchPage, 1000);

    expect(rows).toHaveLength(2500);
    expect(rows[2499]).toBe(2499);
    expect(fetchPage.mock.calls).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
      [2500, 3499],
    ]);
  });

  it("sunucunun sınırı sayfa boyutundan küçükse satır atlamaz", async () => {
    const rows = await fetchAllPages(server(1200, 500), 1000);

    expect(rows).toEqual(Array.from({ length: 1200 }, (_, i) => i));
  });

  it("satır yoksa boş liste döner", async () => {
    expect(await fetchAllPages(server(0, 1000))).toEqual([]);
  });

  it("okuma hatasını yukarı taşır", async () => {
    const error = new Error("db down");

    await expect(fetchAllPages(async () => Promise.reject(error))).rejects.toBe(error);
  });
});
