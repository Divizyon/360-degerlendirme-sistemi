import { describe, expect, it } from "vitest";

import { parseParticipantParam, PARTICIPANT_PARAM } from "./params";

describe("parseParticipantParam", () => {
  const id = "11111111-1111-4111-8111-111111111111";

  it("reads a participant id from the URL", () => {
    expect(parseParticipantParam({ [PARTICIPANT_PARAM]: id })).toBe(id);
  });

  it("ignores a missing, repeated or invalid value", () => {
    expect(parseParticipantParam({})).toBeNull();
    expect(parseParticipantParam({ [PARTICIPANT_PARAM]: [id, id] })).toBeNull();
    expect(parseParticipantParam({ [PARTICIPANT_PARAM]: "abc" })).toBeNull();
  });
});
