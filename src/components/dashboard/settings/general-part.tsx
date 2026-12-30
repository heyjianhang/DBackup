"use client";

import { useTranslations } from "@/i18n/client";
import { english, localized } from "@/i18n/translate";
import { saveGeneralSettingsAction } from "@/app/actions/settings/settings";
import { SwitchList, SwitchRow } from "@/components/adapter/setting-switches";
import { Input } from "@/components/ui/input";
import { NumberStepper } from "@/components/ui/number-stepper";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DEFAULT_HEALTHY_INTERVAL_MINUTES, HEALTH_INTERVAL_CHOICES } from "@/lib/core/health-pacing";
import type { GeneralSettings } from "@/services/system/settings-types";
import { Field, PartFrame, SaveBar, useSettingsFrame, usePartSave, usePartValues } from "./settings-frame";
import { MAX_RUN_CHOICES, STUCK_CHOICES, changesOf, minutesText, withSaved, zoneExample } from "./settings-values";
import { TimezoneField } from "./timezone-field";

export const MAX_RUNS = 10;

/** The words of the save bar for this part. */
export const localizedGeneralFields = localized((t) => ({
    instanceName: { label: t("common.name") },
    timezone: { label: t("common.timeZone") },
    maxConcurrentJobs: { label: t("settings.runsAtTheSameTime") },
    stuckTimeoutMinutes: { label: t("settings.failARunThatStopsReporting"), show: (item: number) => minutesText(item, t) },
    maxRunMinutes: { label: t("settings.failARunThatTakesLonger"), show: (minutes: number) => (minutes === 0 ? t("common.noLimit") : minutesText(minutes, t)) },
    checkForUpdates: { label: t("settings.lookForNewVersions") },
    showQuickSetup: { label: t("settings.showQuickSetupInTheSidebar") },
    healthyCheckMinutes: { label: t("settings.checkHealthyConnectionsEvery"), show: (item: number) => minutesText(item, t) },
    healthCheckSpread: { label: t("settings.spreadTheHealthChecksOverThe") },
    healthCheckWindowStart: { label: t("settings.healthChecksStartFromSecond"), show: (second: number) => String(second) },
    healthCheckWindowEnd: { label: t("settings.healthChecksStartUntilSecond"), show: (second: number) => String(second) },
} as const));
export const GENERAL_FIELDS = localizedGeneralFields(english);

/** The name of the instance, the clock of the scheduler, how many runs start at once and two switches. */
export function GeneralPart({ saved }: { saved: GeneralSettings }) {
    const t = useTranslations();
    const { readOnly } = useSettingsFrame();
    const form = usePartValues("general", saved);
    const save = usePartSave("general");
    const { values, set } = form;
    const name = values.instanceName.trim();

    return (
        <>
            <PartFrame part="general">
                <fieldset disabled={readOnly} className="min-w-0 space-y-6">
                    <Field label={t("common.name")} setting="general.name" hint={name ? t("settings.theSidebarShowsOnTopThe", { name, name2: name }) : t("settings.emptyShowsDBackupOnTopOf")} error={save.errorOf("instanceName")}>
                        {(id) => (
                            <Input id={id} value={values.instanceName} maxLength={50} placeholder={t("settings.likeProduction")} className="max-w-md" onChange={(event) => set("instanceName", event.target.value)} />
                        )}
                    </Field>

                    <Field label={t("common.timeZone")} setting="general.timezone" hint={t("settings.schedulesFileNamesTheRetentionAnd", { zoneExample: zoneExample(values.timezone, undefined, t) })} error={save.errorOf("timezone")}>
                        {(id) => <TimezoneField id={id} value={values.timezone} onChange={(zone) => set("timezone", zone)} disabled={readOnly} />}
                    </Field>

                    <div className="space-y-2">
                        <div className="grid gap-6 sm:grid-cols-[auto_1fr]">
                            <Field label={t("settings.runsAtTheSameTime")} setting="general.runs">
                                {(id) => (
                                    <NumberStepper
                                        id={id}
                                        value={values.maxConcurrentJobs}
                                        onValueChange={(count) => set("maxConcurrentJobs", count)}
                                        min={1}
                                        max={MAX_RUNS}
                                        decrementLabel={t("settings.fewerRuns")}
                                        incrementLabel={t("settings.moreRuns")}
                                        disabled={readOnly}
                                    />
                                )}
                            </Field>
                            <Field label={t("settings.failARunThatStopsReporting")} setting="general.stuck">
                                {(id) => (
                                    <Select value={String(values.stuckTimeoutMinutes)} onValueChange={(minutes) => set("stuckTimeoutMinutes", Number(minutes))} disabled={readOnly}>
                                        <SelectTrigger id={id} className="w-full sm:w-56">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {withSaved(STUCK_CHOICES, values.stuckTimeoutMinutes).map((minutes) => (
                                                <SelectItem key={minutes} value={String(minutes)}>
                                                    {minutesText(minutes, t)}
                                                    {minutes === 360 ? t("settings.default") : ""}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                )}
                            </Field>
                            <Field label={t("settings.failARunThatTakesLonger")} setting="general.max-run">
                                {(id) => (
                                    <Select value={String(values.maxRunMinutes)} onValueChange={(minutes) => set("maxRunMinutes", Number(minutes))} disabled={readOnly}>
                                        <SelectTrigger id={id} className="w-full sm:w-56">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {withSaved(MAX_RUN_CHOICES, values.maxRunMinutes).map((minutes) => (
                                                <SelectItem key={minutes} value={String(minutes)}>
                                                    {minutes === 0 ? t("common.noLimit") : minutesText(minutes, t)}
                                                    {minutes === 1440 ? t("settings.default") : ""}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                )}
                            </Field>
                        </div>
                        <p className="text-xs text-muted-foreground">
                            {t("settings.backupsWaitForAFreeRun")}
                        </p>
                    </div>

                    <div className="space-y-2">
                        <div className="grid gap-6 sm:grid-cols-[auto_auto_1fr]">
                            <Field label={t("settings.checkHealthyConnectionsEvery")} setting="general.health-interval">
                                {(id) => (
                                    <Select value={String(values.healthyCheckMinutes)} onValueChange={(minutes) => set("healthyCheckMinutes", Number(minutes))} disabled={readOnly}>
                                        <SelectTrigger id={id} className="w-full sm:w-56">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {withSaved(HEALTH_INTERVAL_CHOICES, values.healthyCheckMinutes).map((minutes) => (
                                                <SelectItem key={minutes} value={String(minutes)}>
                                                    {minutes === 1 ? t("settings.1Minute") : minutesText(minutes, t)}
                                                    {minutes === DEFAULT_HEALTHY_INTERVAL_MINUTES ? t("settings.default") : ""}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                )}
                            </Field>
                            <Field label={t("settings.fromSecond")} setting="general.health-window" error={save.errorOf("healthCheckWindowStart")}>
                                {(id) => (
                                    <NumberStepper
                                        id={id}
                                        value={values.healthCheckWindowStart}
                                        onValueChange={(second) => set("healthCheckWindowStart", second)}
                                        min={0}
                                        max={values.healthCheckWindowEnd}
                                        decrementLabel={t("settings.earlierStart")}
                                        incrementLabel={t("settings.laterStart")}
                                        disabled={readOnly || !values.healthCheckSpread}
                                    />
                                )}
                            </Field>
                            <Field label={t("settings.untilSecond")} setting="general.health-window-end" error={save.errorOf("healthCheckWindowEnd")}>
                                {(id) => (
                                    <NumberStepper
                                        id={id}
                                        value={values.healthCheckWindowEnd}
                                        onValueChange={(second) => set("healthCheckWindowEnd", second)}
                                        min={values.healthCheckWindowStart}
                                        max={59}
                                        decrementLabel={t("settings.earlierEnd")}
                                        incrementLabel={t("settings.laterEnd")}
                                        disabled={readOnly || !values.healthCheckSpread}
                                    />
                                )}
                            </Field>
                        </div>
                        <p className="text-xs text-muted-foreground">
                            {t("settings.aConnectionThatFailedItsLast")}
                        </p>
                        <SwitchList>
                            <div data-setting="general.health-spread">
                                <SwitchRow
                                    title={t("settings.spreadTheHealthChecksOverThe")}
                                    description={t("settings.eachConnectionIsCheckedAtA", { healthCheckWindowStart: values.healthCheckWindowStart, healthCheckWindowEnd: values.healthCheckWindowEnd })}
                                    checked={values.healthCheckSpread}
                                    onCheckedChange={(checked) => set("healthCheckSpread", checked)}
                                />
                            </div>
                        </SwitchList>
                    </div>

                    <div className="space-y-2">
                        <div className="space-y-1">
                            <p className="text-sm font-medium">{t("settings.updatesAndSidebar")}</p>
                            <p className="text-xs text-muted-foreground">{t("settings.whatDBackupLooksForByItself")}</p>
                        </div>
                        <SwitchList>
                            <div data-setting="general.updates">
                                <SwitchRow
                                    title={t("settings.lookForNewVersions")}
                                    description={t("settings.dBackupAsksGitHubForItsNewest")}
                                    checked={values.checkForUpdates}
                                    onCheckedChange={(checked) => set("checkForUpdates", checked)}
                                />
                            </div>
                            <div data-setting="general.quick-setup">
                                <SwitchRow
                                    title={t("settings.showQuickSetupInTheSidebar")}
                                    description={t("settings.itShowsByItselfWhileNo")}
                                    checked={values.showQuickSetup}
                                    onCheckedChange={(checked) => set("showQuickSetup", checked)}
                                />
                            </div>
                        </SwitchList>
                    </div>
                </fieldset>
            </PartFrame>
            <SaveBar
                changes={changesOf(form.base, values, localizedGeneralFields(t), t)}
                saving={save.saving}
                onDiscard={() => {
                    form.discard();
                    save.clearProblem();
                }}
                onSave={() => save.run(() => saveGeneralSettingsAction(values), form.commit)}
            />
        </>
    );
}
