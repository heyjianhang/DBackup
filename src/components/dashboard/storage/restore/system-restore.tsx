"use client";

import { useTranslations } from "@/i18n/client";
import { localized } from "@/i18n/translate";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Settings } from "lucide-react";
import { restoreFromStorageAction } from "@/app/actions/backup/config-management";
import { SwitchList, SwitchRow } from "@/components/adapter/setting-switches";
import type { FileInfo } from "@/components/dashboard/storage/file-info";
import { ConfirmDialog, DialogItemList } from "@/components/ui/confirm-dialog";
import { useUserPreferences } from "@/hooks/use-user-preferences";
import type { RestoreOptions } from "@/lib/types/config-backup";
import { RestoreBar } from "./restore-frame";
import { Notice, Section } from "./restore-parts";
import { runHref } from "@/components/dashboard/history/run-links";

const localizedParts = localized<{ key: keyof RestoreOptions; title: string; description: string }[]>((t) => [
    { key: "settings", title: t("restore.systemSettings"), description: t("restore.timeZoneSystemTasksNotificationsAnd") },
    { key: "adapters", title: t("nav.connections"), description: t("restore.databasesDestinationsDirectorySourcesAndNotification") },
    { key: "jobs", title: t("restore.jobsAndSchedules"), description: t("restore.everyJobWithItsDestinationsAnd") },
    { key: "users", title: t("restore.usersAndGroups"), description: t("restore.usersGroupsAndAPIKeys") },
    { key: "sso", title: t("restore.sSOProviders"), description: t("restore.theOpenIDConnectLogins") },
    { key: "profiles", title: t("restore.vaultProfiles"), description: t("common.encryptionKeysAndSavedLogins") },
    { key: "statistics", title: t("restore.statisticsAndHistory"), description: t("restore.pastRunsAndTheStorageHistory") },
]);

interface SystemRestoreProps {
    file: FileInfo;
    destinationId: string;
    /** Only a platform admin restores a configuration, since it could make anyone a platform admin. */
    canRestore: boolean;
    onCancel: () => void;
}

/**
 * A config backup of DBackup itself comes back as a whole or in parts, picked with switches. It
 * replaces what is set up here, so it asks with a red confirmation first.
 */
export function SystemRestore({ file, destinationId, canRestore, onCancel }: SystemRestoreProps) {
    const t = useTranslations();
    const router = useRouter();
    const { autoRedirectOnJobStart } = useUserPreferences();
    const [options, setOptions] = useState<RestoreOptions>({ settings: true, adapters: true, jobs: true, users: true, sso: true, profiles: true, statistics: false });
    const [confirming, setConfirming] = useState(false);
    const [restoring, setRestoring] = useState(false);
    const picked = localizedParts(t).filter((part) => options[part.key]);

    const start = async () => {
        setRestoring(true);
        try {
            const res = await restoreFromStorageAction(destinationId, file.path, undefined, options);
            if (res.success && res.executionId) {
                toast.success(t("restore.theConfigurationIsRestoredInThe"));
                router.push(autoRedirectOnJobStart ? runHref(res.executionId, "backups") : `/dashboard/backups?at=${encodeURIComponent(destinationId)}`);
                return;
            }
            toast.error(res.error || t("restore.theRestoreCouldNotStart"));
            setConfirming(false);
        } catch {
            toast.error(t("restore.theRestoreCouldNotStart"));
            setConfirming(false);
        } finally {
            setRestoring(false);
        }
    };

    return (
        <div className="space-y-4 md:space-y-6">
            <Notice tone="destructive" title={t("restore.thisReplacesTheConfigurationOfThis")}>
                {t("restore.whatYouPickBelowIsOverwritten")}
            </Notice>
            <Section title={t("restore.whatComesBack")} note={t("restore.thePartsOfTheConfigurationIn")}>
                <SwitchList>
                    {localizedParts(t).map((part) => (
                        <SwitchRow key={part.key} title={part.title} description={part.description} checked={!!options[part.key]} onCheckedChange={(checked) => setOptions((current) => ({ ...current, [part.key]: checked }))} />
                    ))}
                </SwitchList>
            </Section>
            <RestoreBar
                title={t("restore.restoresOfPartsOfTheConfiguration", { count: picked.length, count2: localizedParts(t).length })}
                detail={picked.length > 0 ? picked.map((part) => part.title).join(", ") : ""}
                blocker={!canRestore ? t("restore.onlyAPlatformAdminRestoresThe") : picked.length === 0 ? t("restore.pickAPartOfTheConfiguration") : null}
                onCancel={onCancel}
                action={{ label: t("restore.restoreTheConfiguration"), onClick: () => setConfirming(true), pending: restoring, tone: "destructive" }}
            />
            <ConfirmDialog
                open={confirming}
                onOpenChange={setConfirming}
                title={t("restore.restoreTheConfigurationOfDBackup")}
                note={t("restore.undo")}
                destructive
                icon={Settings}
                confirmLabel={t("restore.restoreTheConfiguration")}
                isPending={restoring}
                onConfirm={() => void start()}
            >
                <DialogItemList items={picked.map((part) => ({ name: part.title, detail: t("restore.replaced"), detailTone: "warning" as const, icon: Settings }))} />
            </ConfirmDialog>
        </div>
    );
}
