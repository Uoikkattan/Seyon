"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  deleteProductImageAction,
  makePrimaryImageAction,
  moveImageAction,
  registerProductImageAction,
} from "@/app/admin/actions";
import { dangerBtn, ghostBtn, primaryBtn } from "@/components/admin/ui";

export interface ManagedImage {
  id: string;
  url: string;
  alt: string;
}

const MAX_BYTES = 5 * 1024 * 1024;
const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

export function ProductImageManager({
  productId,
  images,
  actions = { deleteProductImageAction, makePrimaryImageAction, moveImageAction, registerProductImageAction },
}: {
  productId: string;
  images: ManagedImage[];
  actions?: {
    deleteProductImageAction: typeof deleteProductImageAction;
    makePrimaryImageAction: typeof makePrimaryImageAction;
    moveImageAction: typeof moveImageAction;
    registerProductImageAction: typeof registerProductImageAction;
  };
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  async function handleUpload(files: FileList | null) {
    if (!files || files.length === 0) return;
    setBusy(true);
    setMessage(null);
    const supabase = createClient();
    let uploaded = 0;
    const problems: string[] = [];

    for (const file of Array.from(files)) {
      const ext = EXT[file.type];
      if (!ext) { problems.push(`${file.name}: only JPG, PNG, WebP or AVIF`); continue; }
      if (file.size > MAX_BYTES) { problems.push(`${file.name}: larger than 5 MB`); continue; }

      const path = `${productId}/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage
        .from("product-images")
        .upload(path, file, { contentType: file.type, upsert: false });
      if (error) { problems.push(`${file.name}: upload refused (${error.message})`); continue; }

      const res = await actions.registerProductImageAction(productId, path, file.name.replace(/\.[^.]+$/, ""));
      if (!res.ok) { problems.push(`${file.name}: ${res.error}`); continue; }
      uploaded++;
    }

    setBusy(false);
    if (inputRef.current) inputRef.current.value = "";
    setMessage(
      problems.length
        ? { kind: "error", text: `${uploaded} uploaded. ${problems.join("; ")}` }
        : { kind: "ok", text: `${uploaded} image${uploaded === 1 ? "" : "s"} uploaded.` }
    );
    router.refresh();
  }

  return (
    <section aria-labelledby="images-heading" className="mt-10 border border-beige bg-white p-6">
      <h2 id="images-heading" className="font-serif text-2xl text-charcoal">Product images</h2>
      <p className="mt-1 text-xs text-charcoal-muted">
        Upload several photos at once (JPG, PNG, WebP or AVIF, up to 5 MB each). The first image is the primary photo.
      </p>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <input
          ref={inputRef}
          id="image-upload"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          multiple
          disabled={busy}
          onChange={(e) => handleUpload(e.target.files)}
          className="sr-only"
        />
        <label htmlFor="image-upload" className={`${primaryBtn} ${busy ? "opacity-60" : ""}`}>
          {busy ? "Uploading…" : "Choose images"}
        </label>
        <span aria-live="polite" className={`text-xs ${message?.kind === "error" ? "text-wine" : "text-charcoal-muted"}`}>
          {message?.text}
        </span>
      </div>

      {images.length === 0 ? (
        <p className="mt-6 text-sm text-charcoal-muted">No images yet.</p>
      ) : (
        <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {images.map((img, i) => (
            <li key={img.id} className="border border-beige bg-ivory-soft">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.url} alt={img.alt} className="aspect-[4/5] w-full object-cover" />
              <div className="flex flex-wrap items-center gap-2 p-2">
                {i === 0 ? (
                  <span className="text-[10px] uppercase tracking-[0.18em] text-wine">Primary</span>
                ) : (
                  <form action={actions.makePrimaryImageAction}>
                    <input type="hidden" name="id" value={img.id} />
                    <input type="hidden" name="productId" value={productId} />
                    <button type="submit" className={ghostBtn}>Make primary</button>
                  </form>
                )}
                {(["up", "down"] as const).map((direction) =>
                  (direction === "up" ? i > 0 : i < images.length - 1) ? (
                    <form key={direction} action={actions.moveImageAction}>
                      <input type="hidden" name="id" value={img.id} />
                      <input type="hidden" name="productId" value={productId} />
                      <input type="hidden" name="direction" value={direction} />
                      <button type="submit" className={ghostBtn} aria-label={`Move image ${i + 1} ${direction === "up" ? "earlier" : "later"}`}>
                        {direction === "up" ? "←" : "→"}
                      </button>
                    </form>
                  ) : null
                )}
                <form action={actions.deleteProductImageAction}>
                  <input type="hidden" name="id" value={img.id} />
                  <input type="hidden" name="productId" value={productId} />
                  <button type="submit" className={dangerBtn}>Remove</button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
