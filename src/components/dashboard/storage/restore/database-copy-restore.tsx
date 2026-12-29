"use client";

import { useTranslations } from "@/i18n/client";
import { useCallback, useEffect, useState } from "react";
import { Loader2, RotateCw } from "lucide-react";
import { RestartWait } from "@/components/config-restore/restart-wait";
import { RestoreContents } from "@/components/config-restore/restore-contents";
import { EncryptionKeyResolutionDialog, type KeyResolutionResult } from "@/components/common/encryption-key-resolution-dialog";
import { localizedWrongKey } from "@/hooks/use-encryption-key-recovery";
import type { FileInfo } from "@/components/dashboard/storage/file-info";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { wrapError } from "@/lib/logging/errors";
import { logger } from "@/lib/logging/logger";
import type { RestorePreview } from "@/lib/types/config-backup";
import { RestoreBar } from "./restore-frame";
import { Notice, Section } from "./restore-parts";

const log = logger.child({ component: "database-copy-restore" });

/** A configuration backup that is a copy of the whole database, not a file of an older version with parts. */
export function isDatabaseCopyFile(name: string): boolean {
    return /\.db(\.|$)/.test(name);
}

interface Checked {
    token: string;
    fileName: string;
    preview: RestorePreview;
}

interface Answer<T> {
    success: boolean;
    error?: string;
    code?: string;
    profileId?: string;
    data?: T;
}

interface DatabaseCopyRestoreProps {
    file: FileInfo;
    destinationId: string;
    /** Only a platform admin restores a configuration, since it could make anyone a platform admin. */
    canRestore: boolean;
    canManageVault: boolean;
    onCancel: () => void;
}

async function post<T>(url: string, body: object): Promise<Answer<T>> {
    const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return (await response.json().catch(() => ({ success: false }))) as Answer<T>;
}

/**
 * A copy of the whole database at a destination, read on the server and shown with what it holds.
 * Replace and restart makes it the database of this DBackup, which restarts with it.
 */
export function DatabaseCopyRestore({ file, destinationId, canRestore, canManageVault, onCancel }: DatabaseCopyRestoreProps) {
    const t = useTranslations();
    const [checked, setChecked] = useState<Checked | null>(null);
    const [reading, setReading] = useState(false);
    const [problem, setProblem] = useState<string | null>(null);
    const [confirming, setConfirming] = useState(false);
    const [restoring, setRestoring] = useState(false);
    const [restarting, setRestarting] = useState(false);
    const [keyDialog, setKeyDialog] = useState<{ open: boolean; profileId: string; error?: string }>({ open: false, profileId: "" });

    const read = useCallback(async (key?: { keyHex?: string; profileId?: string }) => {
        setReading(true);
        setProblem(null);
        const closeKeyDialog = () => setKeyDialog({ open: false, profileId: "" });
        try {
            const answer = await post<Checked>("/api/settings/config-backup/restore/destination", { destinationId, file: file.path, ...key });
            if (answer.success && answer.data) {
                closeKeyDialog();
                setChecked(answer.data);
            } else if (answer.code === "ENCRYPTION_KEY_REQUIRED") {
                // A key that was tried and does not fit keeps the dialog open and says so. The first
                // answer says why the key of the configuration backup did not open it.
                setKeyDialog({ open: true, profileId: answer.profileId ?? "", error: key ? answer.error || localizedWrongKey(t) : answer.error });
            } else {
                closeKeyDialog();
                setProblem(answer.error ?? t("common.theBackupCouldNotBeRead"));
            }
        } catch (error: unknown) {
            log.warn("Reading a configuration backup failed", { destinationId }, wrapError(error));
            closeKeyDialog();
            setProblem(t("common.theBackupCouldNotBeRead"));
        } finally {
            setReading(false);
        }
    }, [destinationId, file.path, t]);

    useEffect(() => {
        if (canRestore) void read();
    }, [canRestore, read]);

    const restore = async () => {
        if (!checked) return;
        setRestoring(true);
        try {
            const answer = await post<{ restarting?: boolean }>("/api/settings/config-backup/restore/apply", { token: checked.token });
            if (answer.success && answer.data?.restarting) {
                setRestarting(true);
                return;
            }
            setProblem(answer.error ?? t("common.theRestoreFailed"));
        } catch (error: unknown) {
            log.warn("Restoring a configuration failed", { destinationId }, wrapError(error));
            setProblem(t("common.theRestoreFailed"));
        } finally {
            setRestoring(false);
            setConfirming(false);
        }
    };

    // The dialog stays open with its spinner until the backup opens with the key or says why not.
    const withKey = (result: KeyResolutionResult) => {
        void read(result.type === "rawKey" ? { keyHex: result.keyHex } : { profileId: result.profileId });
    };

    if (restarting) {
        return (
            <Section title={t("restore.restoringTheConfiguration")}>
                <RestartWait />
            </Section>
        );
    }

    const blocker = !canRestore
        ? t("restore.onlyAPlatformAdminRestoresThe")
        : reading
            ? t("restore.readingTheBackup")
            : !checked
                ? t("restore.theBackupCouldNotBeRead")
                : null;

    return (
        <div className="space-y-4 md:space-y-6">
            <Notice tone="destructive" title={t("restore.thisReplacesEverythingInThisDBackup")}>
                {t("restore.connectionsJobsUsersTheSettingsAnd")}
            </Notice>
            <Section title={t("restore.whatComesBack")} note={t("common.aCopyOfTheWholeDatabase")}>
                {!canRestore ? (
                    <p className="text-sm text-muted-foreground">{t("restore.onlyAPlatformAdminRestoresTheDatabaseCopyRestore")}</p>
                ) : reading ? (
                    <p className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                        {t("restore.readingTheBackup")}
                    </p>
                ) : problem ? (
                    <Notice tone="destructive" title={t("common.thisBackupCouldNotBeRead")}>
                        {problem}{" "}
                        <Button variant="link" className="h-auto p-0" onClick={() => void read()}>{t("common.tryAgain")}</Button>
                    </Notice>
                ) : checked ? (
                    <RestoreContents preview={checked.preview} fileName={checked.fileName} />
                ) : null}
            </Section>
            <RestoreBar
                title={t("restore.replacesTheConfigurationOfThisDBackup")}
                detail={checked ? t("restore.everyoneSignsInAgainAfterwardsWith") : ""}
                blocker={blocker}
                onCancel={onCancel}
                action={{ label: t("common.replaceAndRestart"), onClick: () => setConfirming(true), pending: restoring, tone: "destructive" }}
            />
            <ConfirmDialog
                open={confirming}
                onOpenChange={setConfirming}
                title={t("restore.replaceTheConfigurationAndRestart")}
                note={t("restore.everythingHereBecomesTheBackup")}
                destructive
                icon={RotateCw}
                confirmLabel={t("common.replaceAndRestart")}
                isPending={restoring}
                onConfirm={() => void restore()}
            >
                <p className="text-sm text-muted-foreground">
                    {t("restore.dBackupIsGoneForAboutA")}
                </p>
            </ConfirmDialog>
            <EncryptionKeyResolutionDialog
                open={keyDialog.open}
                onOpenChange={(open) => setKeyDialog((current) => ({ ...current, open }))}
                profileIdHint={keyDialog.profileId}
                backup={{ storageConfigId: destinationId, file: file.path }}
                canManageVault={canManageVault}
                platformKeys
                onConfirm={withKey}
                loading={reading}
                error={keyDialog.error}
            />
        </div>
    );
}
