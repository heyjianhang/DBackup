"use client";

/**
 * A line over a view that draws the rows of a list at once instead of a page, like a timeline,
 * while it holds only the first of many. Nothing while it holds them all.
 */
import { useTranslations } from "@/i18n/client";
export function ListCap({ shown, total, noun }: { shown: number; total: number; noun: string }) {
    const t = useTranslations();
    if (total <= shown) return null;
    return (
        <p className="border-b px-5 py-2.5 text-sm text-muted-foreground">
            {t("common.firstItems", { shown: shown.toLocaleString(), total: total.toLocaleString(), noun })}
        </p>
    );
}
