import { describe, expect, it } from "vitest";

import { loginFormSchema } from "./schemas";

describe("loginFormSchema", () => {
  it("accepts a valid email and password and trims the email", () => {
    const result = loginFormSchema.safeParse({
      email: "  ornek@divizyon.org  ",
      password: "sifre 123",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({
        email: "ornek@divizyon.org",
        password: "sifre 123",
      });
    }
  });

  it("rejects empty email with Turkish message", () => {
    const result = loginFormSchema.safeParse({
      email: "   ",
      password: "secret",
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe("E-posta zorunludur.");
    }
  });

  it("rejects invalid email format with Turkish message", () => {
    const result = loginFormSchema.safeParse({
      email: "gecersiz-eposta",
      password: "secret",
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe("Geçerli bir e-posta adresi girin.");
    }
  });

  it("rejects empty password with Turkish message", () => {
    const result = loginFormSchema.safeParse({
      email: "ornek@divizyon.org",
      password: "",
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe("Şifre zorunludur.");
    }
  });
});
