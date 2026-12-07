import { describe, expect, it } from "vitest";

import { hashFileContent } from "./file-hash";

const encode = (text: string) => new TextEncoder().encode(text);

describe("hashFileContent", () => {
  it("returns the SHA-256 digest as lowercase hex", async () => {
    // Known test vector: SHA-256("abc").
    expect(await hashFileContent(encode("abc"))).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("gives the same digest for an ArrayBuffer and a Uint8Array", async () => {
    const bytes = encode("Ad;E-posta\nAyşe;ayse@example.com");
    expect(await hashFileContent(bytes.buffer)).toBe(await hashFileContent(bytes));
  });

  it("changes when a single byte changes", async () => {
    expect(await hashFileContent(encode("puan;4"))).not.toBe(await hashFileContent(encode("puan;5")));
  });
});
