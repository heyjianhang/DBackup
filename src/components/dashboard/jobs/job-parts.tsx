"use client";

import { useTranslations } from "@/i18n/client";
import { useFormContext } from "react-hook-form";
import { KeyRound, Lock, ShieldCheck } from "lucide-react";
import { ChoiceCards } from "@/components/adapter/connection-mode-choice";
import { SwitchList } from "@/components/adapter/setting-switches";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { EncryptionKeyPicker } from "./encryption-key-picker";
import { NO_ENCRYPTION, type EncryptionOption, type JobFormValues } from "./job-form-schema";
import { SchedulePicker } from "./schedule-picker";
import { SchedulePresetField } from "./schedule-preset-field";
import { useSchedulerTimezone } from "./use-scheduler-timezone";

/** The label of the preset field, with the time zone the times of the presets are in. */
function PresetLabel() {
    const t = useTranslations();
    const timezone = useSchedulerTimezone();
    return (
        <div className="flex items-baseline justify-between gap-3">
            <FormLabel>{t("jobs.presetLabel")}</FormLabel>
            {timezone && <span className="text-xs text-muted-foreground">{t("jobs.timesIn")} {timezone}</span>}
        </div>
    );
}

/** Its name, whether it runs on its own and when. The job being edited is left out of the jobs its schedule could meet. */
export function BasicsPart({ jobId }: { jobId?: string }) {
    const t = useTranslations();
    const form = useFormContext<JobFormValues>();
    const mode = form.watch("scheduleMode");

    return (
        <>
            <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel>{t("jobs.name")}</FormLabel>
                        <FormControl>
                            <Input placeholder={t("jobs.shopNightly")} autoComplete="off" {...field} />
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                )}
            />
            <SwitchList>
                <FormField
                    control={form.control}
                    name="enabled"
                    render={({ field }) => (
                        <FormItem className="flex items-center gap-4 px-4 py-3">
                            <div className="grid min-w-0 flex-1 gap-0.5">
                                <FormLabel>{t("jobs.auto")}</FormLabel>
                                <p className="text-xs text-muted-foreground">{t("jobs.pausedHelp")}</p>
                            </div>
                            <FormControl>
                                <Switch checked={field.value} onCheckedChange={field.onChange} />
                            </FormControl>
                        </FormItem>
                    )}
                />
            </SwitchList>
            <FormField
                control={form.control}
                name="scheduleMode"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel>{t("jobs.when")}</FormLabel>
                        <FormControl>
                            <ChoiceCards
                                value={field.value}
                                onValueChange={field.onChange}
                                aria-label={t("jobs.when")}
                                options={[
                                    { value: "own", title: t("jobs.own"), description: t("jobs.ownHelp") },
                                    { value: "preset", title: t("jobs.preset"), description: t("jobs.presetHelp") },
                                ]}
                            />
                        </FormControl>
                    </FormItem>
                )}
            />
            {mode === "own" ? (
                <FormField
                    control={form.control}
                    name="schedule"
                    render={({ field }) => (
                        <FormItem>
                            {/* The picker says itself what is wrong with a schedule, so no message of the form repeats it. */}
                            <SchedulePicker value={field.value} onChange={field.onChange} jobId={jobId} />
                        </FormItem>
                    )}
                />
            ) : (
                <FormField
                    control={form.control}
                    name="schedulePresetId"
                    render={({ field }) => (
                        <FormItem>
                            <PresetLabel />
                            <FormControl>
                                <SchedulePresetField
                                    jobId={jobId}
                                    value={field.value}
                                    onChange={(preset) => {
                                        field.onChange(preset?.id ?? null);
                                        // The job keeps the expression too, so the scheduler has it even without the preset.
                                        if (preset) form.setValue("schedule", preset.schedule, { shouldValidate: true });
                                    }}
                                />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
            )}
        </>
    );
}

/**
 * The key every backup of the job is encrypted with, or none. `strict` names the picked
 * destinations whose provider takes only encrypted backups, which the save checks too.
 */
export function EncryptionPart({ encryptionProfiles, strict = [] }: { encryptionProfiles: EncryptionOption[]; strict?: string[] }) {
    const t = useTranslations();
    const form = useFormContext<JobFormValues>();
    const encrypted = form.watch("encryptionProfileId") !== NO_ENCRYPTION;

    return (
        <>
            <FormField
                control={form.control}
                name="encryptionProfileId"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel>{t("common.key")}</FormLabel>
                        <FormControl>
                            <EncryptionKeyPicker keys={encryptionProfiles} value={field.value} onChange={field.onChange} />
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                )}
            />
            {!encrypted && strict.length > 0 && (
                <p className="flex gap-3 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2.5 text-sm">
                    <Lock className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
                    {strict.join(", ")} {strict.length === 1 ? t("jobs.takes") : t("jobs.take")} {t("jobs.onlyEncryptedBackupsPickAKey")}
                </p>
            )}
            <ul className="grid gap-3 text-sm text-muted-foreground">
                <li className="flex gap-3">
                    <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    {encrypted
                        ? t("jobs.everyBackupIsEncryptedBeforeIt")
                        : t("jobs.withoutAKeyTheBackupsAre")}
                </li>
                {encrypted && (
                    <li className="flex gap-3">
                        <KeyRound className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                        {t("jobs.aRestoreNeedsTheKeyKeep")}
                    </li>
                )}
            </ul>
        </>
    );
}
