"use client";

import { taskSummary } from "@/i18n/system-task";
import { useTranslations } from "@/i18n/client";
import { english, localized } from "@/i18n/translate";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Database, FileCog, Loader2, LockKeyhole, Play, Upload } from "lucide-react";
import { toast } from "sonner";
import { saveConfigBackupSettingsAction } from "@/app/actions/backup/config-backup-settings";
import { runSystemTaskAction } from "@/app/actions/settings/system-tasks";
import { SwitchList, SwitchRow } from "@/components/adapter/setting-switches";
import { ConnectionPicker } from "@/components/dashboard/jobs/connection-picker";
import { EncryptionKeyPicker } from "@/components/dashboard/jobs/encryption-key-picker";
import { NO_ENCRYPTION } from "@/components/dashboard/jobs/job-form-schema";
import { describeSchedule } from "@/components/dashboard/jobs/job-schedule";
import { SchedulePicker } from "@/components/dashboard/jobs/schedule-picker";
import { RelativeTime } from "@/components/dashboard/widgets/relative-time";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { NumberStepper } from "@/components/ui/number-stepper";
import { wrapError } from "@/lib/logging/errors";
import { logger } from "@/lib/logging/logger";
import { cn } from "@/lib/utils";
import type { ConfigBackupSettings, SettingsModel } from "@/services/system/settings-types";
import { ConfigRestoreDialog } from "./config-restore-dialog";
import { Field, PartFrame, SaveBar, SettingsFrameContext, useSettingsFrame, usePartSave, usePartValues } from "./settings-frame";
import { changesOf } from "./settings-values";

const log = logger.child({ component: "config-backup-part" });

const TASK_ID = "system.config_backup";
export const MAX_KEPT = 365;

/** The words of the save bar, with the destination and the key by their names. */
function fieldsOf(model: SettingsModel["configBackup"], t = english) {
    const destination = (id: string) => model.destinations.find((entry) => entry.id === id)?.name ?? (id ? t("settings.aDestinationThatIsGone") : t("settings.noneValue"));
    const key = (id: string) => model.keys.find((entry) => entry.id === id)?.name ?? (id ? t("settings.aKeyThatIsGone") : t("settings.noneValue"));
    const schedule = (cron: string) => describeSchedule(cron, t)?.text ?? cron;
    return {
        enabled: { label: t("settings.backUpTheConfiguration") },
        storageId: { label: t("job.destination"), show: destination },
        profileId: { label: t("vault.key"), show: key },
        schedule: { label: t("job.schedule"), show: schedule },
        retention: { label: t("common.keeps") },
        includeStatistics: { label: t("settings.includeTheHistory") },
    } satisfies { [K in keyof ConfigBackupSettings]?: { label: string; show?: (value: ConfigBackupSettings[K]) => string } };
}

/** Whether it ran, when and where to, or what went wrong, on top of the part. */
function ConfigStatus({ model, enabled }: { model: SettingsModel["configBackup"]; enabled: boolean }) {
    const t = useTranslations();
    const { lastRun, running } = model;
    const failed = lastRun && !lastRun.ok;
    const never = !lastRun;
    const warn = !enabled || failed || never;
    return (
        <div className="flex items-start gap-3">
            <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", warn ? "bg-warning/12 text-warning" : "bg-success/12 text-success")} aria-hidden="true">
                {running ? <Loader2 className="size-5 animate-spin" /> : <FileCog className="size-5" />}
            </span>
            <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold">
                        {running ? t("settings.backingUpNow") : never ? t("settings.neverBackedUp") : failed ? t("settings.theLastBackupFailed") : <>{t("common.backedUp")} <RelativeTime date={lastRun.at} /></>}
                    </p>
                    <Badge variant="outline" className={enabled ? "border-success/30 bg-success/10 text-success" : "border-warning/30 bg-warning/10 text-warning"}>
                        {enabled ? t("common.onState") : t("common.off")}
                    </Badge>
                </div>
                <p className="mt-0.5 text-sm text-muted-foreground">
                    {failed
                        ? lastRun.summary ?? t("settings.itDidNotFinish")
                        : never || !enabled
                            ? t("settings.withoutItALostServerMeans")
                            : lastRun.summary ? taskSummary(TASK_ID, lastRun.summary, t) : t("settings.theFileWentToItsDestination")}
                </p>
            </div>
        </div>
    );
}

const localizedReadOnlyNote = localized((t) => t("settings.youMayLookAtTheConfiguration"));

interface ConfigBackupPartProps {
    model: SettingsModel["configBackup"];
    isPlatformAdmin: boolean;
}

/**
 * Where the configuration backup goes, the key, the schedule, how many stay and what it holds. Only a
 * platform admin changes or starts it, whatever else the viewer may change of the settings.
 */
export function ConfigBackupPart(props: ConfigBackupPartProps) {
    const t = useTranslations();
    const parent = useSettingsFrame();
    const frame = useMemo(
        () => (props.isPlatformAdmin ? parent : { ...parent, readOnly: true, readOnlyNote: localizedReadOnlyNote(t) }),
        [parent, props.isPlatformAdmin, t]
    );
    return (
        <SettingsFrameContext.Provider value={frame}>
            <ConfigBackupForm {...props} />
        </SettingsFrameContext.Provider>
    );
}

function ConfigBackupForm({ model, isPlatformAdmin }: ConfigBackupPartProps) {
    const t = useTranslations();
    const router = useRouter();
    const { readOnly } = useSettingsFrame();
    const form = usePartValues("config-backup", model.settings);
    const save = usePartSave("config-backup");
    const { values, set } = form;
    // The schedule picker holds what it shows, so a discard mounts it anew.
    const [pickerKey, setPickerKey] = useState(0);
    const [restoring, setRestoring] = useState(false);
    const [starting, setStarting] = useState(false);
    const fields = fieldsOf(model, t);

    const backUpNow = async () => {
        setStarting(true);
        try {
            const result = await runSystemTaskAction(TASK_ID);
            if (!result.success) {
                toast.error(result.error || t("settings.theBackupCouldNotStart"));
                return;
            }
            toast.success(t("settings.theConfigurationBackupStarted"));
            router.refresh();
        } catch (error: unknown) {
            log.warn("Starting the configuration backup failed", {}, wrapError(error));
            toast.error(t("settings.theBackupCouldNotStart"));
        } finally {
            setStarting(false);
        }
    };

    const action = !readOnly && (
        <>
            <Button variant="outline" size="sm" onClick={() => void backUpNow()} disabled={!form.base.enabled || form.dirty || model.running || starting} title={form.base.enabled ? undefined : t("settings.switchItOnAndSaveFirst")}>
                {starting || model.running ? <Loader2 className="animate-spin" /> : <Play />}
                {t("common.backUpNow")}
            </Button>
            {isPlatformAdmin && (
                <Button variant="outline" size="sm" onClick={() => setRestoring(true)} data-setting="config.restore">
                    <Upload />
                    {t("settings.restoreFromAFile")}
                </Button>
            )}
        </>
    );

    return (
        <>
            <PartFrame part="config-backup" action={action}>
                <ConfigStatus model={model} enabled={form.base.enabled} />
                <fieldset disabled={readOnly} className="min-w-0 space-y-6">
                    <div data-setting="config.enabled">
                        <SwitchList>
                            <SwitchRow
                                title={t("settings.backUpTheConfiguration")}
                                description={t("settings.onTheScheduleBelowToThe")}
                                checked={values.enabled}
                                onCheckedChange={(checked) => set("enabled", checked)}
                            />
                        </SwitchList>
                    </div>

                    <p className="flex gap-2.5 rounded-lg border bg-muted/40 px-3 py-2.5 text-xs text-muted-foreground">
                        <Database className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                        <span>
                            <span className="font-medium text-foreground">{t("settings.whatTheFileHolds")}</span> {t("settings.theWholeDatabaseConnectionsJobsEvery")}
                        </span>
                    </p>

                    <Field label={t("job.destination")} setting="config.destination" hint={t("settings.theFileGoesIntoTheFolder")} error={save.errorOf("storageId")}>
                        {(id) => (
                            <ConnectionPicker
                                id={id}
                                kind="destination"
                                options={model.destinations}
                                value={values.storageId}
                                onChange={(storageId) => set("storageId", storageId)}
                                placeholder={t("common.pickADestination")}
                                className="max-w-md"
                            />
                        )}
                    </Field>

                    <Field
                        label={t("vault.key")}
                        setting="config.key"
                        hint={t("settings.theFileHoldsEveryLoginSo")}
                        error={save.errorOf("profileId") ?? (values.enabled && !values.profileId ? t("settings.pickAnEncryptionKeyToBack") : null)}
                    >
                        {(id) => (
                            <EncryptionKeyPicker
                                id={id}
                                keys={model.keys}
                                value={values.profileId || NO_ENCRYPTION}
                                onChange={(profileId) => set("profileId", profileId === NO_ENCRYPTION ? "" : profileId)}
                                className="max-w-md"
                            />
                        )}
                    </Field>

                    <Field label={t("job.schedule")} setting="config.schedule" error={save.errorOf("schedule")}>
                        {() => (
                            <div className="max-w-xl">
                                <SchedulePicker key={pickerKey} value={values.schedule} onChange={(schedule) => set("schedule", schedule)} withClashes={false} />
                            </div>
                        )}
                    </Field>

                    <Field label={t("common.keeps")} setting="config.keeps" hint={t("settings.theOldestFileGoesOnceThere")} error={save.errorOf("retention")}>
                        {(id) => (
                            <NumberStepper
                                id={id}
                                value={values.retention}
                                onValueChange={(retention) => set("retention", retention)}
                                min={1}
                                max={MAX_KEPT}
                                decrementLabel={t("settings.keepFewer")}
                                incrementLabel={t("settings.keepMore")}
                                disabled={readOnly}
                            />
                        )}
                    </Field>

                    <SwitchList>
                        <div data-setting="config.history">
                            <SwitchRow
                                title={t("settings.includeTheHistory")}
                                description={t("settings.runsLogsTheAuditLogAnd")}
                                checked={values.includeStatistics}
                                onCheckedChange={(checked) => set("includeStatistics", checked)}
                            />
                        </div>
                    </SwitchList>
                </fieldset>

                {!isPlatformAdmin && (
                    <p data-setting="config.restore" className="flex items-center gap-2 text-sm text-muted-foreground">
                        <LockKeyhole className="size-4 shrink-0" aria-hidden="true" />
                        {t("settings.onlyAPlatformAdminRestoresA")}
                    </p>
                )}
            </PartFrame>
            <SaveBar
                changes={changesOf(form.base, values, fields, t)}
                saving={save.saving}
                onDiscard={() => {
                    form.discard();
                    save.clearProblem();
                    setPickerKey((key) => key + 1);
                }}
                onSave={() => save.run(() => saveConfigBackupSettingsAction(values), form.commit)}
            />
            {isPlatformAdmin && <ConfigRestoreDialog open={restoring} onOpenChange={setRestoring} />}
        </>
    );
}
