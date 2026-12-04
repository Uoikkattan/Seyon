import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { getSupabasePublicEnv } from "@/lib/supabase/env";
import { createPublicClient } from "@/lib/supabase/public";
import { DEFAULT_SETTINGS, mergeSettings, STORE_KEY, STOREFRONT_KEY, type SiteSettings } from "@/lib/site-settings-schema";

export const SETTINGS_TAG = "site-settings";

/** Public settings for the storefront; environment defaults when none can be read. */
export async function getSiteSettings(): Promise<SiteSettings> {
  "use cache";
  cacheTag(SETTINGS_TAG);
  cacheLife("minutes");

  if (!getSupabasePublicEnv()) return DEFAULT_SETTINGS;
  try {
    const { data, error } = await createPublicClient()
      .from("site_settings")
      .select("key, value")
      .in("key", [STORE_KEY, STOREFRONT_KEY]);
    if (error || !data) {
      console.error("[settings] Supabase read failed, using defaults");
      return DEFAULT_SETTINGS;
    }
    return mergeSettings(data);
  } catch {
    console.error("[settings] Supabase error, using defaults");
    return DEFAULT_SETTINGS;
  }
}
