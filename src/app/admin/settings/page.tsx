import { saveSettingsAction } from "@/app/admin/actions";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { LogoField } from "@/components/admin/LogoField";
import { LoadError } from "@/components/admin/ListControls";
import { Field, fieldClass, Flash, PageHeader, primaryBtn } from "@/components/admin/ui";
import { FIELDS, mergeSettings, STORE_KEY, STOREFRONT_KEY, type SiteSettings } from "@/lib/site-settings-schema";

// Signed-in admin page, rendered per request (see admin/layout.tsx).
export const instant = false;

const HINTS: Partial<Record<keyof SiteSettings, string>> = {
  whatsappNumber: "International digits, e.g. 91XXXXXXXXXX. Leave blank to hide WhatsApp links.",
  promoLinkHref: "A page on this site (/collections) or an https address.",
  instagramUrl: "Must start with https://",
};

export default async function AdminSettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  await requireAdmin();
  const { saved, error } = await searchParams;
  const supabase = await createClient();
  const res = await supabase.from("site_settings").select("key, value").in("key", [STORE_KEY, STOREFRONT_KEY]);
  const settings = mergeSettings(res.data ?? []);
  const keys = Object.keys(FIELDS) as (keyof SiteSettings)[];

  return (
    <>
      <PageHeader eyebrow="Storefront" title="Settings" />
      <Flash saved={saved} error={error} />
      <p className="mb-6 text-sm text-charcoal-muted">Everything on this page is shown publicly on the website. Never enter passwords or keys here.</p>
      {res.error ? (
        <LoadError />
      ) : (
        <form action={saveSettingsAction} className="space-y-8">
          {(["store", "storefront"] as const).map((group) => (
            <fieldset key={group} className="grid gap-5 border border-beige bg-white p-6 sm:grid-cols-2">
              <legend className="px-2 font-serif text-xl text-charcoal">{group === "store" ? "Business details" : "Storefront content"}</legend>
              {keys.filter((k) => FIELDS[k].group === group).map((k) => {
                const f = FIELDS[k];
                if (f.kind === "bool") {
                  return (
                    <label key={k} className="flex items-center gap-2 text-sm text-charcoal sm:col-span-2">
                      <input type="checkbox" name={k} defaultChecked={settings[k] as boolean} className="h-4 w-4 accent-[#482B36]" /> {f.label}
                    </label>
                  );
                }
                if (f.kind === "logo") {
                  return (
                    <div key={k} className="sm:col-span-2">
                      <p className="mb-1.5 text-[10px] font-medium uppercase tracking-[0.2em] text-charcoal">{f.label}</p>
                      <LogoField initialPath={settings.logoPath} />
                    </div>
                  );
                }
                return (
                  <Field key={k} label={f.label} htmlFor={k} hint={HINTS[k]}>
                    <input
                      id={k}
                      name={k}
                      type={f.kind === "email" ? "email" : "text"}
                      maxLength={f.kind === "whatsapp" ? 20 : f.max}
                      defaultValue={settings[k] as string}
                      className={fieldClass}
                    />
                  </Field>
                );
              })}
            </fieldset>
          ))}
          <button type="submit" className={primaryBtn}>Save settings</button>
        </form>
      )}
    </>
  );
}
