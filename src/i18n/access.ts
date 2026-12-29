import { accessLine, accessSentences, type AccessSummary } from "@/lib/auth/access-summary";
import type { Translate } from "./translate";

// Only the built-in phrases from summarizeAccess are translated. Group names stay as entered.
export function permissionSentences(summary: AccessSummary, t: Translate): string[] {
    if (t.locale === "en") return accessSentences(summary);
    if (summary.all) return [t("access.all")];
    const { sees, does, changes } = summary;
    if (!sees.length && !does.length && !changes.length) {
        return [summary.count ? t("access.profileOnly") : t("access.noPermission")];
    }
    const list = (items: string[]) => items.map(t.schema).join("、");
    return [
        ...(sees.length ? [t("access.visible", { areas: list(sees) })] : []),
        ...(does.length ? [t("access.actions", { actions: list(does) })] : []),
        changes.length ? t("access.changes", { areas: list(changes) }) : t("access.noChanges"),
    ];
}

export function permissionLine(summary: AccessSummary, t: Translate): string {
    if (t.locale === "en") return accessLine(summary);
    if (summary.all) return t("common.allPermissions");
    const sentences = permissionSentences(summary, t);
    return (summary.does.length && summary.sees.length ? sentences.slice(1) : sentences).join("");
}
