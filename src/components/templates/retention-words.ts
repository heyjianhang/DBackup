import { english, localized } from "@/i18n/translate";
import type { RetentionConfiguration, RetentionMode } from "@/lib/core/retention";

/** What each way of keeping backups is called, in the words of the policy dialog. */
export const localizedRetentionModes = localized<Record<RetentionMode, string>>((t) => ({
    NONE: t("common.everything"),
    SIMPLE: t("common.theLastFew"),
    SMART: t("common.smartRotation"),
}));
export const RETENTION_MODES = localizedRetentionModes(english);

/** The tiers of a smart policy, finest first, with what each keeps one of. */
export const localizedRetentionTiers = localized((t) => [
    { key: "hourly", label: t("common.hourly"), unit: "hour" },
    { key: "daily", label: t("common.daily"), unit: "day" },
    { key: "weekly", label: t("common.weekly"), unit: "week" },
    { key: "monthly", label: t("common.monthly"), unit: "month" },
    { key: "yearly", label: t("templates.yearly"), unit: "year" },
] as const);
export const RETENTION_TIERS = localizedRetentionTiers(english);

/** What a policy keeps, in a few words: "Keeps the last 14" or "7 daily, 4 weekly, 12 monthly". */
export function describeConfig(config: RetentionConfiguration, t = english): string {
    if (config.mode === "SIMPLE" && config.simple) return t("templates.keepsTheLast", { keepCount: config.simple.keepCount });
    if (config.mode === "SMART" && config.smart) {
        const smart = config.smart;
        const tiers = localizedRetentionTiers(t).filter((tier) => (smart[tier.key] ?? 0) > 0).map((tier) => `${smart[tier.key]} ${tier.label.toLowerCase()}`);
        return tiers.length > 0 ? tiers.join(", ") : t("templates.smartWithoutATier");
    }
    return t("common.keepsEverything");
}

/** What a policy keeps, to go into a sentence: "the last 14", "7 daily, 4 weekly and 2 yearly" or "every backup". */
export function keepsPhrase(config: RetentionConfiguration, t = english): string {
    if (config.mode === "SIMPLE" && config.simple) return t("templates.theLast", { keepCount: config.simple.keepCount });
    if (config.mode === "SMART" && config.smart) {
        const smart = config.smart;
        const tiers = localizedRetentionTiers(t).filter((tier) => (smart[tier.key] ?? 0) > 0).map((tier) => `${smart[tier.key]} ${tier.label.toLowerCase()}`);
        if (tiers.length === 0) return t("common.noBackup");
        return tiers.length === 1 ? tiers[0] : t("common.andConnectionDeleteDialog", { value: tiers.slice(0, -1).join(", "), value2: tiers[tiers.length - 1] });
    }
    return t("templates.everyBackup");
}

/** The same for a policy stored as JSON. */
export function describeRetention(config: string, t = english): string {
    try {
        return describeConfig(JSON.parse(config) as RetentionConfiguration, t);
    } catch {
        // A policy that cannot be read keeps everything, like the retention step does.
        return t("common.keepsEverything");
    }
}
