"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { VisualMotif } from "@/data/catalog";

export interface CartItem {
  key: string;
  productId: string;
  slug: string;
  referenceCode: string;
  name: string;
  categoryName: string;
  priceInr: number | null;
  priceNote: string;
  size: string;
  colorName: string;
  colorHex: string;
  quantity: number;
  customizationNote: string;
  motif: VisualMotif;
  imageUrl: string | null;
}

export interface VerifiedProductUpdate {
  productId: string;
  slug: string;
  referenceCode: string;
  name: string;
  priceInr: number | null;
  priceNote: string;
}

interface CartContextValue {
  items: CartItem[];
  totalQuantity: number;
  pricedSubtotal: number;
  hasUnpricedItems: boolean;
  /** With replaceQuantity, an identical line takes the new quantity instead of adding to it. */
  addItem: (item: Omit<CartItem, "key">, options?: { replaceQuantity?: boolean }) => void;
  removeItem: (key: string) => void;
  updateQuantity: (key: string, quantity: number) => void;
  syncVerifiedItems: (updates: VerifiedProductUpdate[]) => void;
  clearCart: () => void;
}

const STORAGE_KEY = "seyon_cart_v1";
const EMPTY_CART: CartItem[] = [];
const MIN_QTY = 1;
const MAX_QTY = 99;

export function normalizeQuantity(qty: unknown): number {
  const n = Math.floor(Number(qty));
  if (!Number.isFinite(n)) return MIN_QTY;
  return Math.min(MAX_QTY, Math.max(MIN_QTY, n));
}

function sanitizeStoredItems(rawList: unknown): CartItem[] {
  if (!Array.isArray(rawList)) return EMPTY_CART;
  return rawList
    .filter(
      (item): item is CartItem =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as CartItem).key === "string" &&
        typeof (item as CartItem).productId === "string" &&
        typeof (item as CartItem).name === "string"
    )
    .map((item) => ({
      ...item,
      quantity: normalizeQuantity(item.quantity),
      priceInr:
        item.priceInr === null || item.priceInr === undefined
          ? null
          : Number.isFinite(Number(item.priceInr))
            ? Number(item.priceInr)
            : null,
    }));
}

const listeners = new Set<() => void>();
let cachedRaw = "";
let cachedParsed: CartItem[] = EMPTY_CART;

function readStoredCart(): CartItem[] {
  if (typeof window === "undefined") {
    return EMPTY_CART;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) || "";
    if (raw === cachedRaw) {
      return cachedParsed;
    }
    cachedRaw = raw;
    if (!raw) {
      cachedParsed = EMPTY_CART;
      return EMPTY_CART;
    }
    const parsed = JSON.parse(raw);
    cachedParsed = sanitizeStoredItems(parsed);
    return cachedParsed;
  } catch {
    return EMPTY_CART;
  }
}

function writeStoredCart(items: CartItem[]): void {
  if (typeof window === "undefined") return;
  try {
    const serialized = JSON.stringify(items);
    cachedRaw = serialized;
    cachedParsed = items;
    window.localStorage.setItem(STORAGE_KEY, serialized);
    listeners.forEach((listener) => listener());
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function subscribeCart(callback: () => void): () => void {
  listeners.add(callback);
  const handleStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) {
      callback();
    }
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", handleStorage);
  }
  return () => {
    listeners.delete(callback);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", handleStorage);
    }
  };
}

function getServerSnapshot(): CartItem[] {
  return EMPTY_CART;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const items = useSyncExternalStore(
    subscribeCart,
    readStoredCart,
    getServerSnapshot
  );

  const addItem = useCallback((incoming: Omit<CartItem, "key">, options?: { replaceQuantity?: boolean }) => {
    const cleanNote = incoming.customizationNote.trim();
    const safeQty = normalizeQuantity(incoming.quantity);
    const key = `${incoming.productId}__${incoming.size}__${incoming.colorName}__${cleanNote}`;
    const current = readStoredCart();
    const existingIndex = current.findIndex((item) => item.key === key);

    if (existingIndex >= 0) {
      const updated = current.map((item, idx) =>
        idx === existingIndex
          ? { ...item, quantity: normalizeQuantity(options?.replaceQuantity ? safeQty : item.quantity + safeQty) }
          : item
      );
      writeStoredCart(updated);
      return;
    }

    writeStoredCart([
      ...current,
      {
        ...incoming,
        quantity: safeQty,
        customizationNote: cleanNote,
        key,
      },
    ]);
  }, []);

  const removeItem = useCallback((key: string) => {
    const current = readStoredCart();
    writeStoredCart(current.filter((item) => item.key !== key));
  }, []);

  const updateQuantity = useCallback((key: string, quantity: number) => {
    const current = readStoredCart();
    const numeric = Math.floor(Number(quantity));
    if (!Number.isFinite(numeric) || numeric < MIN_QTY) {
      writeStoredCart(current.filter((item) => item.key !== key));
      return;
    }
    const clamped = normalizeQuantity(numeric);
    writeStoredCart(
      current.map((item) =>
        item.key === key ? { ...item, quantity: clamped } : item
      )
    );
  }, []);

  const syncVerifiedItems = useCallback((updates: VerifiedProductUpdate[]) => {
    if (updates.length === 0) return;
    const byId = new Map(updates.map((u) => [u.productId, u]));
    const current = readStoredCart();
    let changed = false;
    const next = current.map((item) => {
      const match = byId.get(item.productId);
      if (!match) return item;
      if (
        item.priceInr === match.priceInr &&
        item.priceNote === match.priceNote &&
        item.name === match.name &&
        item.referenceCode === match.referenceCode &&
        item.slug === match.slug
      ) {
        return item;
      }
      changed = true;
      return {
        ...item,
        name: match.name,
        slug: match.slug,
        referenceCode: match.referenceCode,
        priceInr: match.priceInr,
        priceNote: match.priceNote,
      };
    });
    if (changed) {
      writeStoredCart(next);
    }
  }, []);

  const clearCart = useCallback(() => {
    writeStoredCart([]);
  }, []);

  const value = useMemo<CartContextValue>(() => {
    const totalQuantity = items.reduce((sum, item) => sum + item.quantity, 0);
    const pricedSubtotal = items.reduce(
      (sum, item) => sum + (item.priceInr ?? 0) * item.quantity,
      0
    );
    const hasUnpricedItems = items.some((item) => item.priceInr === null);

    return {
      items,
      totalQuantity,
      pricedSubtotal,
      hasUnpricedItems,
      addItem,
      removeItem,
      updateQuantity,
      syncVerifiedItems,
      clearCart,
    };
  }, [items, addItem, removeItem, updateQuantity, syncVerifiedItems, clearCart]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

const subscribeNever = () => () => {};

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  // Subtrees inside <Suspense> (header, checkout) hydrate after the provider has already
  // switched to the stored cart. Until THIS consumer has hydrated, show the same empty cart
  // the server rendered, so the HTML matches.
  const hydrated = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false
  );
  if (!ctx) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return useMemoCart(ctx, hydrated);
}

function useMemoCart(ctx: CartContextValue, hydrated: boolean): CartContextValue {
  return useMemo(
    () =>
      hydrated
        ? ctx
        : { ...ctx, items: EMPTY_CART, totalQuantity: 0, pricedSubtotal: 0, hasUnpricedItems: false },
    [ctx, hydrated]
  );
}
