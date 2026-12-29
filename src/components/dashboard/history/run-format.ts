import { english, localized } from "@/i18n/translate";
import { formatDuration } from "@/lib/utils";
import type { RunRow } from "@/services/history/run-types";

/** Small texts the rows, the cards and the page of a run share. */

export const localizedTypeLabels = localized<Record<string, string>>((t) => ({
    Backup: t("backup.result"),
    Restore: t("restore.data"),
    IntegrityCheck: t("check.integrity"),
    Verification: t("history.verification"),
    "System Restore": t("history.configurationRestore"),
}));
export const TYPE_LABELS = localizedTypeLabels(english);

/** The Type filter lists the work of the jobs first and the system tasks under them. */
export const localizedTypeGroups = localized<Record<string, string>>((t) => ({
    Backup: t("nav.jobs"),
    Restore: t("nav.jobs"),
    IntegrityCheck: t("common.systemTasks"),
    Verification: t("common.systemTasks"),
    "System Restore": t("common.systemTasks"),
}));
export const TYPE_GROUPS = localizedTypeGroups(english);

export function typeLabel(type: string, t = english): string {
    return localizedTypeLabels(t)[type] ?? type;
}

export function isLive(row: Pick<RunRow, "status">): boolean {
    return row.status === "Running" || row.status === "Pending";
}

/** How long a run took, or how long it runs so far. */
export function tookOf(row: Pick<RunRow, "status" | "startedAt" | "durationMs">, now: number): string {
    if (row.status === "Pending") return "-";
    if (row.durationMs !== null) return formatDuration(row.durationMs);
    return formatDuration(Math.max(0, now - Date.parse(row.startedAt)));
}

export function usualText(usualMs: number | null, t = english): string | null {
    return usualMs ? t("history.usual", { duration: formatDuration(usualMs) }) : null;
}

/** The quick filters of the runs, as the states they stand for. */
export type RunQuick = "all" | "failed" | "partial" | "running";

export const QUICK_STATUSES: Record<RunQuick, string[]> = {
    all: [],
    failed: ["Failed"],
    partial: ["Partial"],
    running: ["Running", "Pending"],
};
