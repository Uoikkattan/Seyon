"use client";

import { createContext, useContext, type ReactNode } from "react";
import { DEFAULT_SETTINGS, type SiteSettings } from "@/lib/site-settings-schema";

const Context = createContext<SiteSettings>(DEFAULT_SETTINGS);

export function SettingsProvider({ value, children }: { value: SiteSettings; children: ReactNode }) {
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export const useSettings = () => useContext(Context);
