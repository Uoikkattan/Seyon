"use client";

import { useState } from "react";
import { dangerBtn, ghostBtn } from "@/components/admin/ui";
import { logoUrl } from "@/lib/site-settings-schema";
import { createClient } from "@/lib/supabase/client";

const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

/** Uploads a logo with the admin's own session (storage policy: admins only). */
export function LogoField({ initialPath }: { initialPath: string }) {
  const [path, setPath] = useState(initialPath);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function upload(file: File | undefined) {
    if (!file) return;
    const ext = EXT[file.type];
    if (!ext) return setMessage("Use a PNG, JPG or WebP image.");
    if (file.size > 1024 * 1024) return setMessage("The logo must be 1 MB or smaller.");
    setBusy(true);
    setMessage("Uploading…");
    const next = `branding/${crypto.randomUUID()}.${ext}`;
    const { error } = await createClient().storage.from("product-images").upload(next, file, { contentType: file.type, upsert: false });
    setBusy(false);
    if (error) return setMessage("The upload was refused.");
    setPath(next);
    setMessage("Uploaded. Save the settings to publish it.");
  }

  return (
    <div>
      <input type="hidden" name="logoPath" value={path} />
      <div className="flex flex-wrap items-center gap-4">
        {logoUrl(path) ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoUrl(path)} alt="Current logo" className="h-12 w-auto border border-beige bg-white object-contain p-1" />
        ) : (
          <span className="text-xs text-charcoal-muted">Using the built-in SEYON mark.</span>
        )}
        <input id="logo-upload" type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={(e) => upload(e.target.files?.[0])} className="sr-only" />
        <label htmlFor="logo-upload" className={ghostBtn}>Choose logo</label>
        {path && <button type="button" onClick={() => { setPath(""); setMessage("Save the settings to remove it."); }} className={dangerBtn}>Remove logo</button>}
      </div>
      <p aria-live="polite" className="mt-2 text-xs text-charcoal-muted">{message}</p>
    </div>
  );
}
