"use server";

import { requireOwner } from "@/lib/auth/dal";
import {
  deleteProductAction,
  deleteProductImageAction,
  makePrimaryImageAction,
  moveImageAction,
  registerProductImageAction,
  saveProductAction,
  setPublishedAction,
} from "@/app/admin/actions";

// Delegated actions keep the existing validation, RLS checks and cache invalidation.
// The owner allowlist is checked first on every Owner Studio mutation.
export async function ownerSaveProductAction(fd: FormData) { await requireOwner(); return saveProductAction(fd); }
export async function ownerDeleteProductAction(fd: FormData) { await requireOwner(); return deleteProductAction(fd); }
export async function ownerSetPublishedAction(fd: FormData) { await requireOwner(); return setPublishedAction(fd); }
export async function ownerDeleteProductImageAction(fd: FormData) { await requireOwner(); return deleteProductImageAction(fd); }
export async function ownerMakePrimaryImageAction(fd: FormData) { await requireOwner(); return makePrimaryImageAction(fd); }
export async function ownerMoveImageAction(fd: FormData) { await requireOwner(); return moveImageAction(fd); }
export async function ownerRegisterProductImageAction(productId: string, storagePath: string, altText: string) {
  await requireOwner();
  return registerProductImageAction(productId, storagePath, altText);
}
