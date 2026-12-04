/**
 * Validation for a customer's reference photo. The file type is decided from the bytes
 * themselves; the browser's file name and content type are never trusted.
 */
export const REFERENCE_BUCKET = "custom-references";
export const REFERENCE_MAX_BYTES = 4 * 1024 * 1024;
export const REFERENCE_PATH_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

export interface ImageKind {
  ext: "jpg" | "png" | "webp";
  mime: "image/jpeg" | "image/png" | "image/webp";
}

const startsWith = (bytes: Uint8Array, signature: number[], at = 0) =>
  signature.every((b, i) => bytes[at + i] === b);

export function sniffImage(bytes: Uint8Array): ImageKind | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return { ext: "jpg", mime: "image/jpeg" };
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { ext: "png", mime: "image/png" };
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) {
    return { ext: "webp", mime: "image/webp" };
  }
  return null;
}

export async function readReferenceImage(
  file: Blob
): Promise<{ ok: true; bytes: Uint8Array; kind: ImageKind } | { ok: false; error: string }> {
  if (file.size > REFERENCE_MAX_BYTES) return { ok: false, error: "The reference image must be 4 MB or smaller." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniffImage(bytes);
  if (!kind) return { ok: false, error: "The reference image must be a JPG, PNG or WEBP file." };
  return { ok: true, bytes, kind };
}
