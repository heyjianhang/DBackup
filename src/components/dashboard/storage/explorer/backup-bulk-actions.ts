import { english } from "@/i18n/translate";
import { Lock, LockOpen, Trash2 } from "lucide-react";
import type { BulkAction } from "@/components/ui/data-table";
import type { BulkResult } from "@/lib/core/bulk";
import type { BackupRun } from "@/services/storage/explorer-types";
import { isLocked, runKey, targetsOf } from "./backup-filters";
import { count } from "./explorer-format";
import { isSharedRun, type ListRun } from "./shared-runs";
import { bulkAcross } from "./use-backup-actions";

/** Turns the results per copy into results per backup, which is what the list selected. */
function perRun(result: BulkResult, runs: BackupRun[], at: string[]): BulkResult {
    const failedIds = new Map(result.failed.map((failure) => [failure.id, failure]));
    const merged: BulkResult = { succeeded: [], failed: [] };
    for (const run of runs) {
        const ids = targetsOf(run, at).map((target) => `${target.destinationId}:${target.file.path}`);
        const failure = ids.map((id) => failedIds.get(id)).find((entry) => entry !== undefined);
        if (failure) merged.failed.push({ id: runKey(run), name: run.file.name, error: failure.error });
        else merged.succeeded.push(runKey(run));
    }
    return merged;
}

/**
 * What the selected backups of the list can do together: lock, unlock and delete their copies within
 * the destinations of the filter. `scopeName` names those destinations in the confirmation. A backup
 * of a shared database is its provider's, which keeps lock and delete, so none of them takes it.
 */
export function backupBulkActions(canDelete: boolean, at: string[], scopeName: string, t = english): BulkAction<ListRun>[] {
    if (!canDelete) return [];
    const run = (action: "delete" | "lock" | "unlock") => async (rows: ListRun[]) =>
        perRun(await bulkAcross(action, rows.flatMap((row) => targetsOf(row, at))), rows, at);
    const unreachable = (row: ListRun) => (isSharedRun(row) ? t("backups.keepsIt", { providerName: row.shared.database.providerName }) : targetsOf(row, at).length === 0 ? t("backups.noCopyOfItThere") : null);
    return [
        {
            id: "lock",
            labels: { verb: "lock", verbPast: "locked", noun: "backup" },
            icon: Lock,
            isAvailable: (rows) => rows.some((row) => !isLocked(row, at)),
            itemName: (row) => row.file.name,
            ineligible: (row) => unreachable(row) ?? (isLocked(row, at) ? t("backups.alreadyLocked") : null),
            run: run("lock"),
        },
        {
            id: "unlock",
            labels: { verb: "unlock", verbPast: "unlocked", noun: "backup" },
            icon: LockOpen,
            isAvailable: (rows) => rows.some((row) => isLocked(row, at)),
            itemName: (row) => row.file.name,
            ineligible: (row) => unreachable(row) ?? (isLocked(row, at) ? null : t("backups.notLocked")),
            run: run("unlock"),
        },
        {
            id: "delete",
            labels: { verb: "delete", verbPast: "deleted", noun: "backup" },
            icon: Trash2,
            variant: "destructive",
            itemName: (row) => row.file.name,
            itemDetail: (row) => count(targetsOf(row, at).length, "copy", "copies", t),
            // A locked backup was protected on purpose. The server refuses it as well.
            ineligible: (row) => unreachable(row) ?? (isLocked(row, at) ? t("backups.lockedUnlockItFirst") : null),
            confirm: {
                title: (rows) => t("backups.deleteBackup", { count: rows.length, suffix: rows.length === 1 ? "" : "s" }),
                description: () => (at.length > 0 ? t("backups.thisRemovesThemFrom", { scopeName }) : t("backups.thisRemovesEveryCopyOfThem")),
                confirmLabel: t("common.delete"),
            },
            run: run("delete"),
        },
    ];
}
