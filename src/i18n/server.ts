import { cache } from "react";
import { cookies, headers } from "next/headers";
import { LANGUAGE_COOKIE, resolveLocale } from "./locale";
import { translator } from "./translate";

export const getLocale = cache(async () => {
    const [jar, request] = await Promise.all([cookies(), headers()]);
    return resolveLocale(jar.get(LANGUAGE_COOKIE)?.value, request.get("accept-language"));
});

export async function getTranslations() {
    return translator(await getLocale());
}
