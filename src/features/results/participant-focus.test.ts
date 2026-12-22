import { describe, expect, it } from "vitest";

import {
  allResultsHref,
  focusParticipants,
  participantResultsHref,
  readFocusParticipantId,
  readReturnPath,
} from "./participant-focus";

const AYSE = "ab360c1a-0000-4000-8000-000000000001";
const BURAK = "ab360c1a-0000-4000-8000-000000000002";
const people = [
  { id: AYSE, name: "Ayşe Kaya" },
  { id: BURAK, name: "Burak Şahin" },
];

describe("readFocusParticipantId", () => {
  it("reads a valid id from ?kisi=", () => {
    expect(readFocusParticipantId({ kisi: AYSE })).toBe(AYSE);
  });

  it("takes the first value and lower-cases it", () => {
    expect(readFocusParticipantId({ kisi: [AYSE.toUpperCase(), BURAK] })).toBe(AYSE);
  });

  it("ignores a missing or malformed value", () => {
    expect(readFocusParticipantId({})).toBeNull();
    expect(readFocusParticipantId({ kisi: "" })).toBeNull();
    expect(readFocusParticipantId({ kisi: "ayse" })).toBeNull();
  });
});

describe("focusParticipants", () => {
  it("keeps only the chosen participant", () => {
    const result = focusParticipants(people, BURAK);
    expect(result.participants).toEqual([people[1]]);
    expect(result.focused).toEqual(people[1]);
  });

  it("shows everyone when nobody is chosen", () => {
    expect(focusParticipants(people, null)).toEqual({ participants: people, focused: null });
  });

  it("shows everyone when the chosen id is not in the list", () => {
    const result = focusParticipants(people, "ab360c1a-0000-4000-8000-000000000099");
    expect(result.participants).toEqual(people);
    expect(result.focused).toBeNull();
  });
});

describe("readReturnPath", () => {
  it("accepts an in-app period page", () => {
    expect(readReturnPath({ geri: "/donemler/p1/tur/self" })).toBe("/donemler/p1/tur/self");
    expect(readReturnPath({ geri: "/donemler/p1/tur/lead?yon=den" })).toBe("/donemler/p1/tur/lead?yon=den");
  });

  it("rejects missing, outside and tricky addresses", () => {
    expect(readReturnPath({})).toBeNull();
    expect(readReturnPath({ geri: "https://ornek.com" })).toBeNull();
    expect(readReturnPath({ geri: "//ornek.com/donemler" })).toBeNull();
    expect(readReturnPath({ geri: "/donemler//ornek.com" })).toBeNull();
    expect(readReturnPath({ geri: "/donemler\\ornek" })).toBeNull();
    expect(readReturnPath({ geri: "/sonuclarim" })).toBeNull();
  });
});

describe("links", () => {
  it("builds the single participant link and the team link", () => {
    expect(participantResultsHref("/donemler/p1", AYSE)).toBe(`/donemler/p1/sonuclar?kisi=${AYSE}`);
    expect(allResultsHref("p1")).toBe("/donemler/p1/sonuclar");
  });

  it("adds the return page and reads it back", () => {
    const href = participantResultsHref("/donemler/p1", AYSE, "/donemler/p1/tur/self");
    expect(href).toBe(`/donemler/p1/sonuclar?kisi=${AYSE}&geri=%2Fdonemler%2Fp1%2Ftur%2Fself`);
    const params = Object.fromEntries(new URL(href, "http://x").searchParams);
    expect(readFocusParticipantId(params)).toBe(AYSE);
    expect(readReturnPath(params)).toBe("/donemler/p1/tur/self");
  });
});
