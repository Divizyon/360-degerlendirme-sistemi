// SHA-256 digest of an uploaded file, stored in deg360.imports.file_hash.
// The database refuses the same file twice for the same kind and period
// (unique index imports_same_file_once; a failed import can be retried).
// Computed on the server from the bytes read from Storage, never sent by the browser.
import "server-only";

/** Lowercase hex SHA-256 of the file content. */
export async function hashFileContent(bytes: ArrayBuffer | Uint8Array): Promise<string> {
  // A copy backed by a plain ArrayBuffer: Web Crypto does not take SharedArrayBuffer views.
  const view = new Uint8Array(bytes);
  const digest = await crypto.subtle.digest("SHA-256", view);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
