"use client";

import { useTranslations } from "@/i18n/client";
import { localized } from "@/i18n/translate";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Lock, LockOpen } from "lucide-react";
import { toast } from "sonner";
import { ChoiceCards, type ModeOption } from "@/components/adapter/connection-mode-choice";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDateFormatter } from "@/hooks/use-date-formatter";
import { DatabaseChecklist } from "@/components/adapter/database-checklist";
import { localizedJobSchema, jobDefaults, type JobDraft, type JobValues } from "./job-values";
import {
    KEEP_COUNT, NOTIFY_ON, SCHEDULES, canPickDatabases, compressesItself, jobRequest, nextRun,
    type SetupJob, type SetupState, type SetupStep,
} from "./setup-model";
import { OpenSection } from "./setup-sections";

/** The schedule cards. Their times are when the scheduler fires, read in the time zone of the user. */
function useScheduleOptions(schedulerTimezone: string): ModeOption[] {
    const t = useTranslations();
    const { formatDate } = useDateFormatter();
    const at = (schedule: string, format: string) => {
        const next = nextRun(schedule, schedulerTimezone);
        return next ? formatDate(next, format) : "";
    };
    return [
        { value: "hourly", title: t("common.everyHour"), description: t("setup.onTheHour") },
        { value: "nightly", title: t("setup.everyNight"), description: t("setup.at", { at: at(SCHEDULES.nightly, "p") }) },
        { value: "weekly", title: t("setup.everyWeek"), description: t("common.at", { detail: at(SCHEDULES.weekly, "EEEE"), time: at(SCHEDULES.weekly, "p") }) },
        { value: "custom", title: t("common.custom"), description: t("setup.aCronExpression") },
    ];
}

const localizedScopes = localized<ModeOption[]>((t) => [
    { value: "all", title: t("jobs.allDb"), description: t("setup.alsoTheOnesAddedLater") },
    { value: "some", title: t("jobs.someDb"), description: t("setup.pickThemFromTheServer") },
]);

interface JobStepProps {
    number: number;
    step: SetupStep;
    state: SetupState;
    draft: JobDraft | null;
    /** Follows every change, so the preview beside the parts shows the schedule while it is picked. */
    onDraftChange: (draft: JobDraft) => void;
    schedulerTimezone: string;
    onDone: (job: SetupJob) => void;
}

/** The job that ties the steps together: its name, when it runs and what goes in. */
export function JobStep({ number, step, state, draft, onDraftChange, schedulerTimezone, onDone }: JobStepProps) {
    const t = useTranslations();
    const database = state.database;
    const form = useForm<JobValues>({ resolver: zodResolver(localizedJobSchema(t)), defaultValues: jobDefaults(database, draft, t) });
    const scheduleOptions = useScheduleOptions(schedulerTimezone);
    const sourceId = database?.id;
    const adapterId = database?.adapterId;
    const when = form.watch("when");
    const scope = form.watch("scope");
    const { isSubmitting } = form.formState;

    // Opening another part keeps what was typed here, and the preview follows every change.
    useEffect(() => {
        onDraftChange({ values: form.getValues(), source: database });
        const subscription = form.watch(() => onDraftChange({ values: form.getValues(), source: database }));
        return () => subscription.unsubscribe();
    }, [form, onDraftChange, database]);

    const submit = form.handleSubmit(async (values) => {
        const schedule = values.when === "custom" ? values.cron.trim() : SCHEDULES[values.when];
        const request = jobRequest(state, {
            name: values.name,
            schedule,
            databases: values.scope === "some" ? values.databases : [],
            compression: values.compression,
            notifyOn: values.notifyOn,
        });
        try {
            const res = await fetch("/api/jobs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(request) });
            const body = await res.json().catch(() => null);
            if (res.ok && typeof body?.id === "string") {
                toast.success(t("setup.backupJobCreated"));
                onDone({ id: body.id, name: request.name, schedule, notifyOn: values.notifyOn });
                return;
            }
            toast.error(body?.error || t("setup.theJobCouldNotBeCreated"));
        } catch {
            toast.error(t("setup.theJobCouldNotBeCreated"));
        }
    });

    const LockIcon = state.encryption ? Lock : LockOpen;

    return (
        <Form {...form}>
            <OpenSection
                number={number}
                step={step}
                onSubmit={submit}
                actions={
                    <Button type="submit" tone="create" disabled={isSubmitting}>
                        {isSubmitting && <Loader2 className="animate-spin" />}
                        {t("setup.createTheJob")}
                    </Button>
                }
            >
                <div className="space-y-5">
                    <FormField
                        control={form.control}
                        name="name"
                        render={({ field }) => (
                            <FormItem>
                                <div className="flex items-baseline justify-between gap-3">
                                    <FormLabel>{t("common.name")}</FormLabel>
                                    <span className="text-xs text-muted-foreground">{t("setup.shownInTheJobsList")}</span>
                                </div>
                                <FormControl>
                                    <Input autoComplete="off" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />

                    <FormField
                        control={form.control}
                        name="when"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>{t("common.when")}</FormLabel>
                                <FormControl>
                                    <ChoiceCards value={field.value} onValueChange={field.onChange} options={scheduleOptions} aria-label={t("common.when")} className="grid grid-cols-2 gap-2.5 xl:grid-cols-4" />
                                </FormControl>
                            </FormItem>
                        )}
                    />
                    {when === "custom" && (
                        <FormField
                            control={form.control}
                            name="cron"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>{t("common.cronExpression")}</FormLabel>
                                    <FormControl>
                                        <Input placeholder="0 3 * * *" spellCheck={false} autoComplete="off" {...field} />
                                    </FormControl>
                                    <FormDescription>{t("setup.minuteHourDayOfTheMonth")} {schedulerTimezone}.</FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                    )}

                    {canPickDatabases(adapterId) && sourceId && (
                        <>
                            <FormField
                                control={form.control}
                                name="scope"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>{t("common.databases")}</FormLabel>
                                        <FormControl>
                                            <ChoiceCards value={field.value} onValueChange={field.onChange} options={localizedScopes(t)} aria-label={t("common.whichDatabases")} />
                                        </FormControl>
                                    </FormItem>
                                )}
                            />
                            {scope === "some" && (
                                <FormField
                                    control={form.control}
                                    name="databases"
                                    render={({ field }) => (
                                        <FormItem>
                                            <DatabaseChecklist
                                                sourceId={sourceId}
                                                value={field.value}
                                                onChange={field.onChange}
                                                onUseAll={() => {
                                                    form.setValue("scope", "all");
                                                    form.setValue("databases", []);
                                                }}
                                            />
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            )}
                        </>
                    )}

                    <div className="grid gap-4 sm:grid-cols-2">
                        {!compressesItself(adapterId) && (
                            <FormField
                                control={form.control}
                                name="compression"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>{t("backup.compress")}</FormLabel>
                                        <Select value={field.value} onValueChange={field.onChange}>
                                            <FormControl>
                                                <SelectTrigger className="w-full">
                                                    <SelectValue />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                <SelectItem value="NONE">{t("setup.noneFastest")}</SelectItem>
                                                <SelectItem value="GZIP">{t("setup.gzipSmallAndFast")}</SelectItem>
                                                <SelectItem value="BROTLI">{t("setup.brotliSmallestSlower")}</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </FormItem>
                                )}
                            />
                        )}
                        {state.notification && (
                            <FormField
                                control={form.control}
                                name="notifyOn"
                                render={({ field }) => (
                                    <FormItem className="min-w-0">
                                        <FormLabel className="block truncate">{t("setup.tell")} {state.notification?.name}</FormLabel>
                                        <Select value={field.value} onValueChange={field.onChange}>
                                            <FormControl>
                                                <SelectTrigger className="w-full">
                                                    <SelectValue />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                <SelectItem value={NOTIFY_ON.failures}>{t("setup.whenARunFails")}</SelectItem>
                                                <SelectItem value={NOTIFY_ON.always}>{t("common.afterEveryRun")}</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </FormItem>
                                )}
                            />
                        )}
                    </div>

                    <p className="flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-xs text-muted-foreground">
                        <LockIcon className="size-3.5 shrink-0" aria-hidden="true" />
                        <span>
                            {state.encryption ? (
                                <>
                                    {t("setup.encryptedWith")} <span className="font-medium text-foreground">{state.encryption.name}</span>
                                </>
                            ) : (
                                t("common.notEncrypted")
                            )}
                            {t("setup.keepsTheLastBackups", { COUNT: KEEP_COUNT })}
                            {compressesItself(adapterId) && t("setup.postgreSQLCompressesItsOwnDump")}
                        </span>
                    </p>
                </div>
            </OpenSection>
        </Form>
    );
}
