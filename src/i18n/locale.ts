export const LANGUAGE_COOKIE = "dbackup_language";
export type Locale = "en" | "zh-CN";

/** A saved choice wins. Match the browser's preferred supported language on a first visit. */
export function resolveLocale(saved?: string, acceptLanguage?: string | null): Locale {
    if (saved === "zh-CN" || saved === "en") return saved;

    let locale: Locale = "en";
    let best = 0;
    for (const entry of acceptLanguage?.split(",") ?? []) {
        const [tag, weight] = entry.trim().toLowerCase().split(/\s*;\s*q=/);
        const priority = weight === undefined ? 1 : Number(weight);
        if (!(priority > best && priority <= 1)) continue;
        if (/^zh(?:$|-)/.test(tag)) locale = "zh-CN";
        else if (/^en(?:$|-)/.test(tag)) locale = "en";
        else continue;
        best = priority;
    }
    return locale;
}
