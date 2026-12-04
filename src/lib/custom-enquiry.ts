/**
 * Saves a custom-stitching enquiry together with its private reference photo. Only the
 * server can attach a file to an enquiry (see migration 12), so this runs with the
 * service client; the storage and database calls are injected to keep it testable.
 */
import { REFERENCE_BUCKET, type ImageKind } from "./reference-image";

export interface EnquiryStore {
  upload(bucket: string, path: string, bytes: Uint8Array, contentType: string): Promise<{ error: unknown }>;
  remove(bucket: string, path: string): Promise<{ error: unknown }>;
  insert(row: Record<string, unknown>): Promise<{ error: { message: string } | null }>;
}

export type SaveResult =
  | { saved: true }
  | { saved: false; reason: "upload" }
  | { saved: false; reason: "insert"; message: string };

export async function saveEnquiryWithImage(
  store: EnquiryStore,
  row: Record<string, unknown>,
  image: { bytes: Uint8Array; kind: ImageKind },
  newId: () => string = () => crypto.randomUUID()
): Promise<SaveResult> {
  const path = `${newId()}.${image.kind.ext}`;
  const uploaded = await store.upload(REFERENCE_BUCKET, path, image.bytes, image.kind.mime);
  if (uploaded.error) return { saved: false, reason: "upload" };

  const { error } = await store.insert({ ...row, reference_image_path: path });
  if (!error) return { saved: true };

  // Do not leave an orphaned private photo behind.
  const removed = await store.remove(REFERENCE_BUCKET, path);
  if (removed.error) console.error("[enquiry] could not remove an unused reference image", path);
  return { saved: false, reason: "insert", message: error.message };
}
