"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Locale } from "./locale";
import { translator } from "./translate";

const Language = createContext<Locale>("en");

export function LanguageProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
    return <Language.Provider value={locale}>{children}</Language.Provider>;
}

export function useTranslations() {
    return translator(useContext(Language));
}
