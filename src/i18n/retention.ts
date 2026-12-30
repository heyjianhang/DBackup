import { DATA_RETENTION_SETTINGS, EXECUTION_HISTORY_KEEP_LATEST, RETENTION_NEVER, type DataRetentionId } from "@/lib/core/data-retention";
import { localized, type Translate } from "./translate";

/** The rows, search index and change summary all describe the same retention settings. */
export const retentionSettings = localized((t) =>
    DATA_RETENTION_SETTINGS.map((setting) => ({
        ...setting,
        label: t.schema(setting.label),
        description: setting.id === "executionHistory"
            ? t("settings.retentionHistoryDetail", { count: EXECUTION_HISTORY_KEEP_LATEST })
            : t.schema(setting.description),
    }))
);

export function retentionDuration(days: number, t: Translate): string {
    if (days === RETENTION_NEVER) return t("settings.retainForever");
    return days % 365 === 0 ? t.count(days / 365, "year") : t.count(days, "day");
}

export function retentionCount(id: DataRetentionId, count: number, t: Translate): string {
    switch (id) {
        case "executionLogs": return t.count(count, "run with logs", "runs with logs");
        case "executionHistory": return t.count(count, "run");
        case "auditLog": return t.count(count, "entry", "entries");
        case "notificationHistory": return t.count(count, "notification");
        case "storageUsage": return t.count(count, "measurement");
        case "healthChecks": return t.count(count, "check");
        case "deletedItems": return t.count(count, "item");
    }
}
