// Checks the browser bundle for the Supabase secret key.
//
// The secret / service role key bypasses RLS and can read and write every
// table. If it ends up in a file sent to the browser, anyone who opens the
// site can read it. This script runs in CI after `npm run build` and fails
// when it finds, in the browser bundle (.next/static by default):
//   1. the name of a secret env variable (code that tries to read the key),
//   2. a real secret key value (sb_secret_...),
//   3. a legacy JWT key whose role is service_role,
//   4. the exact value of SUPABASE_SECRET_KEY, if it is set in the env.
// The key value itself is never printed.
//
// Usage: node .github/scripts/check-client-secrets.mjs [dir ...]

import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const SECRET_ENV_NAMES = ["SUPABASE_SECRET_KEY", "SUPABASE_SERVICE_ROLE_KEY"];

// supabase-js itself contains the bare prefix "sb_secret_" (it checks key
// types), so only a prefix followed by a key body counts.
const SECRET_KEY_RE = /sb_secret_[A-Za-z0-9_-]{16,}/;

const JWT_RE = /eyJ[A-Za-z0-9_-]+\.(eyJ[A-Za-z0-9_-]+)\.[A-Za-z0-9_-]+/g;

function isServiceRoleJwt(payload) {
  try {
    const json = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return json?.role === "service_role";
  } catch {
    return false;
  }
}

/**
 * Returns the reasons a text looks like it contains the secret key.
 * @param {string} text
 * @param {string | undefined} secretValue exact key value to look for
 * @returns {string[]}
 */
export function findSecrets(text, secretValue) {
  const reasons = [];
  for (const name of SECRET_ENV_NAMES) {
    if (text.includes(name)) reasons.push(`gizli değişken adı: ${name}`);
  }
  if (SECRET_KEY_RE.test(text)) reasons.push("sb_secret_ ile başlayan anahtar değeri");
  for (const match of text.matchAll(JWT_RE)) {
    if (isServiceRoleJwt(match[1])) {
      reasons.push("service_role yetkili JWT anahtarı");
      break;
    }
  }
  if (secretValue && secretValue.length >= 16 && text.includes(secretValue)) {
    reasons.push("SUPABASE_SECRET_KEY değerinin kendisi");
  }
  return reasons;
}

async function listFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true, recursive: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
}

async function main() {
  const dirs = process.argv.slice(2);
  if (dirs.length === 0) dirs.push(".next/static");
  const secretValue = process.env.SUPABASE_SECRET_KEY || undefined;

  let fileCount = 0;
  const findings = [];
  for (const dir of dirs) {
    let files;
    try {
      files = await listFiles(dir);
    } catch {
      console.error(`::error::${dir} bulunamadı. Önce npm run build çalıştırılmalı.`);
      process.exit(1);
    }
    for (const file of files) {
      fileCount += 1;
      const reasons = findSecrets(await readFile(file, "utf8"), secretValue);
      for (const reason of reasons) findings.push(`${file}: ${reason}`);
    }
  }

  if (findings.length > 0) {
    for (const finding of findings) console.error(`::error::${finding}`);
    console.error(
      "Tarayıcıya giden pakette gizli anahtar ya da onu okuyan kod var. " +
        "Gizli anahtar yalnızca sunucu kodunda okunur (AGENTS.md → Veritabanı kuralları, admin client).",
    );
    process.exit(1);
  }
  console.log(`Tarayıcı paketinde gizli anahtar yok (${fileCount} dosya tarandı).`);
}

// Runs only from the command line, not when a test imports findSecrets.
if (import.meta.main) {
  await main();
}
