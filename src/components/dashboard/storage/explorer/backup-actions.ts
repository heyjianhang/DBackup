import { english } from "@/i18n/translate";
import type * as React from "react";
import { Building2, Database, Download, FolderInput, Layers, Lock, LockOpen, RotateCcw, ShieldCheck, Trash2 } from "lucide-react";
import { needsRestoreScopeChoice, type RestoreMode } from "@/components/dashboard/storage/restore-scope";
import type { Tone } from "@/components/ui/tone";
import type { ExplorerFile } from "@/services/storage/explorer-types";

export interface BackupAction {
    id: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    onSelect: () => void;
    disabled?: boolean;
    /** The task of what the action opens, which colors its entry in the menus. */
    tone: Tone;
    /** A short line under the label, like what a restore of a shared database leaves alone. */
    note?: string;
}

export interface BackupActionGroup {
    label?: string;
    actions: BackupAction[];
}

export interface BackupActionHandlers {
    /** In All tenants: opens the backup in the tenant of its destination, where it can be restored and changed. */
    openInTenant?: { label: string; onSelect: () => void };
    onRestore?: (mode?: RestoreMode) => void;
    /** Opens the download dialog, which holds every download of a backup and the commands for a server. */
    onDownload?: () => void;
    onVerify?: () => void;
    onToggleLock?: () => void;
    onDelete?: () => void;
}

const ARCHIVED_STORAGE_CLASSES = ["GLACIER", "DEEP_ARCHIVE"];

/** A backup in S3 Glacier or Deep Archive, which has to be restored in AWS before anything can read it. */
export function isArchived(file: Pick<ExplorerFile, "storageClass">): boolean {
    return ARCHIVED_STORAGE_CLASSES.includes(file.storageClass ?? "");
}

/**
 * Everything one backup can do, as data.
 *
 * The button at the end of a row, the right click menu and the menu of the details render the same
 * list, so they never drift apart. Actions the user may not take have no handler and are left out.
 */
export function backupActions(file: ExplorerFile, handlers: BackupActionHandlers, t = english): BackupActionGroup[] {
    const archived = isArchived(file);
    const open: BackupAction[] = handlers.openInTenant
        ? [{ id: "open-in-tenant", label: handlers.openInTenant.label, icon: Building2, onSelect: handlers.openInTenant.onSelect, tone: "neutral" }]
        : [];
    const restore: BackupAction[] = [];
    if (handlers.onRestore) {
        const onRestore = handlers.onRestore;
        if (needsRestoreScopeChoice(file.combined)) {
            // The backup holds databases and folders, so the menu asks what to bring back.
            restore.push(
                { id: "restore-all", label: t("backups.restoreEverything"), icon: Layers, onSelect: () => onRestore("all"), disabled: archived, tone: "warning" },
                { id: "restore-databases", label: t("backups.restoreDatabasesOnly"), icon: Database, onSelect: () => onRestore("databases"), disabled: archived, tone: "warning" },
                { id: "restore-files", label: t("backups.restoreFilesOnly"), icon: FolderInput, onSelect: () => onRestore("files"), disabled: archived, tone: "warning" },
            );
        } else {
            restore.push({ id: "restore", label: t("restore.data"), icon: RotateCcw, onSelect: () => onRestore(), disabled: archived, tone: "warning" });
        }
    }

    const download: BackupAction[] = handlers.onDownload
        ? [{ id: "download", label: t("backups.download"), icon: Download, onSelect: handlers.onDownload, disabled: archived, tone: "neutral" }]
        : [];

    const manage: BackupAction[] = [
        ...(handlers.onVerify ? [{ id: "verify", label: t("backups.verifyIntegrity"), icon: ShieldCheck, onSelect: handlers.onVerify, tone: "neutral" as const }] : []),
        ...(handlers.onToggleLock
            ? [{ id: "lock", label: file.locked ? t("backups.unlock") : t("backups.lock"), icon: file.locked ? LockOpen : Lock, onSelect: handlers.onToggleLock, tone: "neutral" as const }]
            : []),
    ];
    const remove: BackupAction[] = handlers.onDelete
        ? [{ id: "delete", label: t("common.delete"), icon: Trash2, onSelect: handlers.onDelete, disabled: file.locked, tone: "destructive" }]
        : [];

    return [
        ...(open.length > 0 ? [{ actions: open }] : []),
        ...(restore.length > 0 ? [{ label: t("restore.data"), actions: restore }] : []),
        ...(download.length > 0 ? [{ label: t("common.download"), actions: download }] : []),
        ...(manage.length > 0 ? [{ label: t("common.manage"), actions: manage }] : []),
        ...(remove.length > 0 ? [{ actions: remove }] : []),
    ];
}
