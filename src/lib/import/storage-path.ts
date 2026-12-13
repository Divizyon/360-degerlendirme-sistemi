// Where an import file lives in the deg360-imports bucket (ADR-0012).
// The path is "<kind>/<random id><extension>". The original file name is kept
// only in deg360.imports.file_name: file names can contain personal names,
// and a path the server built cannot point outside its own folder.
import "server-only";

import { IMPORT_KINDS, importExtension, type ImportExtension, type ImportKind } from "./schemas";

export type ImportPath = { kind: ImportKind; id: string; extension: ImportExtension };

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const PATH_PATTERN = new RegExp(`^(${IMPORT_KINDS.join("|")})/(${UUID})(\\.csv|\\.xlsx)$`);

/** Builds the path for a new upload. `id` is a fresh random UUID. */
export function buildImportPath(kind: ImportKind, fileName: string, id: string = crypto.randomUUID()): string {
  const extension = importExtension(fileName);
  if (extension === null) throw new RangeError(`Unsupported import file: ${fileName}`);
  const path = `${kind}/${id.toLowerCase()}${extension}`;
  if (!PATH_PATTERN.test(path)) throw new RangeError(`Invalid import id: ${id}`);
  return path;
}

/**
 * Reads a path that came back from the browser. Returns null for anything the
 * server did not build: another folder, "..", a different extension.
 * Storage RLS still decides who may read the file; this only stops a request
 * from pointing the import at an unrelated object.
 */
export function parseImportPath(path: string): ImportPath | null {
  const match = PATH_PATTERN.exec(path);
  if (!match) return null;
  return { kind: match[1] as ImportKind, id: match[2], extension: match[3] as ImportExtension };
}
