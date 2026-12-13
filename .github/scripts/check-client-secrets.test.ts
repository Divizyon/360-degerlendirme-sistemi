import { describe, expect, it } from "vitest";

import { findSecrets } from "./check-client-secrets.mjs";

// Fake keys are built at runtime so this file never holds a string that
// looks like a real key (GitHub push protection scans commits).
const fakeSecretKey = ["sb", "secret", "AbCdEf0123456789_xyz-KLMN"].join("_");

function fakeJwt(payload: object) {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${part({ alg: "HS256", typ: "JWT" })}.${part(payload)}.signature123`;
}

describe("findSecrets", () => {
  it("passes a normal bundle, including supabase-js' own key prefix check", () => {
    const bundle =
      'sh=e=>e.startsWith("sb_publishable_")||e.startsWith("sb_secret_");' +
      'const key="sb_publishable_ci-example";';
    expect(findSecrets(bundle, undefined)).toEqual([]);
  });

  it("flags code that reads the secret env variable", () => {
    expect(findSecrets("const k=process.env.SUPABASE_SECRET_KEY;", undefined)).toEqual([
      "gizli değişken adı: SUPABASE_SECRET_KEY",
    ]);
    expect(findSecrets("process.env.SUPABASE_SERVICE_ROLE_KEY", undefined)).toEqual([
      "gizli değişken adı: SUPABASE_SERVICE_ROLE_KEY",
    ]);
  });

  it("flags a secret key value", () => {
    expect(findSecrets(`createClient(url,"${fakeSecretKey}")`, undefined)).toEqual([
      "sb_secret_ ile başlayan anahtar değeri",
    ]);
  });

  it("flags a legacy service_role JWT but not the anon JWT", () => {
    expect(findSecrets(`"${fakeJwt({ role: "service_role" })}"`, undefined)).toEqual([
      "service_role yetkili JWT anahtarı",
    ]);
    expect(findSecrets(`"${fakeJwt({ role: "anon" })}"`, undefined)).toEqual([]);
  });

  it("flags the exact secret value when it is given", () => {
    const value = "custom-secret-value-0123456789";
    expect(findSecrets(`x="${value}"`, value)).toEqual(["SUPABASE_SECRET_KEY değerinin kendisi"]);
    expect(findSecrets("x=1", value)).toEqual([]);
  });

  it("ignores a too-short secret value to avoid false alarms", () => {
    expect(findSecrets("abc", "abc")).toEqual([]);
  });
});
