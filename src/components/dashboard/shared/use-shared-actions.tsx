"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, Download, Play, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { downloadSharedBackup, restoreSharedDatabase } from "@/app/actions/tenant/shared-databases";
import { runHref } from "@/components/dashboard/history/run-links";
import type { BackupActionGroup } from "@/components/dashboard/storage/explorer/backup-actions";
import { wrapError } from "@/lib/logging/errors";
import { logger } from "@/lib/logging/logger";
import type { SharedDatabase } from "@/services/tenant/shared-databases";
import { backupRef, formerLabel, isFormer, onDemandLine, restoreStarted, type SharedRow } from "./shared-model";
import { SharedRestoreDialog } from "./shared-restore-dialog";
import { useBackUpNow } from "./use-back-up-now";

const log = logger.child({ component: "shared-actions" });

export interface SharedAccess {
    canDownload: boolean;
    canRestore: boolean;
    /** Whether the run of a restore may be opened, which lives in History. */
    canViewHistory: boolean;
    /** Whether the viewer may start a backup its provider allows, which Run now of a job allows. */
    canBackUp: boolean;
}

/** The line at the foot of the menu of a shared backup: what stays with the provider, or why it only downloads. */
export function sharedMenuFoot(row: SharedRow, t = english): React.ReactNode {
    const { database } = row;
    const text = database.serverGone
        ? t("shared.keepsTheArchiveItsDumpsStill", { formerLabel: formerLabel(database, t), providerName: database.providerName })
        : isFormer(database)
            ? t("shared.isNoLongerYoursItsDumps", { databaseName: database.databaseName })
            : t("shared.keepsTheArchiveVerifyLockAnd", { providerName: database.providerName });
    return (
        <span className="flex items-start gap-2">
            <Building2 className="mt-px size-3.5 shrink-0" aria-hidden="true" />
            <span>{text}</span>
        </span>
    );
}

/**
 * Download and Restore of a shared backup, and Back up now of its database where its provider allows
 * it. Download hands out the dump of the one database, Restore asks first in a dialog and writes it
 * back into the same database, at its place of now when it moved. A database that is no longer the
 * tenant's, or whose server was deleted, only downloads.
 */
export function useSharedActions({ canDownload, canRestore, canViewHistory, canBackUp, databases, onChanged }: SharedAccess & { databases: SharedDatabase[]; onChanged: () => void }) {
    const t = useTranslations();
    const router = useRouter();
    const openRun = useMemo(() => (canViewHistory ? (executionId: string) => router.push(runHref(executionId, "shared")) : undefined), [canViewHistory, router]);
    const backups = useBackUpNow({ databases, canBackUp, onChanged, openRun });
    const [downloading, setDownloading] = useState<string | null>(null);
    const [restoring, setRestoring] = useState<SharedRow | null>(null);
    const [pending, setPending] = useState(false);

    const download = useCallback(async (row: SharedRow) => {
        setDownloading(row.id);
        try {
            const result = await downloadSharedBackup(backupRef(row));
            if (!result.success) {
                toast.error(result.error);
                return;
            }
            toast.success(t("common.theDownloadOfStarts", { fileName: result.data.fileName }));
            window.location.assign(result.data.url);
        } catch (error: unknown) {
            log.warn("Preparing a shared download failed", { sourceId: row.sourceId }, wrapError(error));
            toast.error(t("common.theBackupCouldNotBeDownloaded"));
        } finally {
            setDownloading(null);
        }
    }, [t]);

    const restore = async () => {
        if (!restoring) return;
        setPending(true);
        try {
            const result = await restoreSharedDatabase(backupRef(restoring));
            if (!result.success) {
                // A restore refused before it started has a failed run that says why.
                const refusedRun = "executionId" in result ? result.executionId : undefined;
                toast.error(result.error, refusedRun && canViewHistory ? { action: { label: t("common.openTheRun"), onClick: () => router.push(runHref(refusedRun, "shared")) } } : undefined);
                return;
            }
            const executionId = result.data.executionId;
            toast.success(restoreStarted(restoring, t), {
                description: t("common.itRunsInTheBackground"),
                ...(canViewHistory ? { action: { label: t("common.openTheRun"), onClick: () => router.push(runHref(executionId, "shared")) } } : {}),
            });
            setRestoring(null);
        } catch (error: unknown) {
            log.warn("Starting a shared restore failed", { sourceId: restoring.sourceId }, wrapError(error));
            toast.error(t("common.theRestoreCouldNotBeStarted"));
        } finally {
            setPending(false);
        }
    };

    const restorable = useCallback((row: SharedRow) => canRestore && !isFormer(row.database), [canRestore]);

    // A shared backup offers what the tenant may do with its database alone. Verify, lock and
    // delete stay with the provider, whose archive it is.
    const groupsFor = useCallback((row: SharedRow): BackupActionGroup[] => {
        const { database } = row;
        const name = database.databaseName;
        return [
            ...(restorable(row)
                ? [{
                    label: t("restore.data"),
                    actions: [{ id: "restore", label: t("shared.restoreInto", { name }), note: t("shared.onNothingElseChanges", { serverName: database.serverName }), icon: RotateCcw, onSelect: () => setRestoring(row), tone: "warning" as const }],
                }]
                : []),
            ...(canDownload
                ? [{
                    label: t("common.download"),
                    actions: [{ id: "download", label: t("common.downloadTheDump"), note: t("shared.aloneUnpacked", { databaseName: row.databaseName }), icon: Download, onSelect: () => void download(row), disabled: downloading !== null, tone: "neutral" as const }],
                }]
                : []),
            ...(backups.offered(database) && database.onDemand
                ? [{
                    label: t("backup.action"),
                    actions: [{ id: "back-up", label: t("shared.backUpNow", { name }), note: onDemandLine(database.onDemand, t), icon: Play, onSelect: () => void backups.backUp(database), disabled: !backups.ready(database), tone: "neutral" as const }],
                }]
                : []),
        ];
    }, [restorable, backups, canDownload, download, downloading, t]);

    const dialogs = restoring ? (
        <SharedRestoreDialog
            row={restoring}
            databases={databases}
            pending={pending}
            onClose={() => !pending && setRestoring(null)}
            onConfirm={() => void restore()}
        />
    ) : null;

    return {
        groupsFor,
        footFor: (item: SharedRow) => sharedMenuFoot(item, t),
        download: canDownload ? download : undefined,
        askRestore: (row: SharedRow) => (restorable(row) ? () => setRestoring(row) : undefined),
        downloading,
        dialogs,
        backups,
    };
}
