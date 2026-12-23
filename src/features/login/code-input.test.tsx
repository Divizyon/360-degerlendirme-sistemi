import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CodeInput, toCodeDigits } from "./code-input";
import { OTP_LENGTH } from "./schemas";

describe("toCodeDigits", () => {
  it("drops spaces and letters of a pasted code", () => {
    expect(toCodeDigits(" 1234 5678 ")).toBe("12345678");
    expect(toCodeDigits("Kod: 12-34")).toBe("1234");
  });

  it("keeps at most the length of the code", () => {
    expect(toCodeDigits("1234567890")).toHaveLength(OTP_LENGTH);
  });
});

describe("CodeInput", () => {
  const html = renderToStaticMarkup(<CodeInput id="login-code" code="4821" />);

  it("is one real field with a box per digit", () => {
    expect(html.match(/<input/g)).toHaveLength(1);
    expect(html).toContain('id="login-code"');
    expect(html).toContain('autoComplete="one-time-code"');
    expect(html.match(/data-code-box=""/g)).toHaveLength(OTP_LENGTH);
  });

  it("shows the typed digits and marks the next box", () => {
    const boxes = [...html.matchAll(/data-code-box="" class="([^"]*)">(\d?)</g)];
    expect(boxes.map((box) => box[2]).join("")).toBe("4821");
    expect(boxes.findIndex((box) => box[1].includes("group-focus-within"))).toBe(4);
  });
});
