"use client";

import { useTranslations } from "@/i18n/client";
import { localized } from "@/i18n/translate";
import { useDeferredValue, useMemo, useState } from "react";
import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { isValidCron, nextRunTimes } from "@/lib/core/cron";
import { DEFAULT_RUN_MS, clashAtStarts, clashContext, scheduleStarts, type ScheduleOwners } from "@/lib/core/schedule-conflicts";
import { describeSchedule } from "./job-schedule";
import { PickerRow, Pill, QuickPick, TimeList } from "./schedule-fields";
import {
    localizedWeek,
    DEFAULT_SCHEDULE,
    HOUR_STEPS,
    MINUTE_STEPS,
    WEEKDAYS,
    WEEKEND,
    buildCron,
    parseCron,
    suggestFreeTime,
    type ScheduleMode,
    type SimpleSchedule,
} from "./schedule-model";
import { ClashNote, ScheduleSummary } from "./schedule-summary";
import { useScheduleLoad } from "./use-schedule-load";
import { useSchedulerTimezone } from "./use-scheduler-timezone";

const localizedModes = localized<{ value: ScheduleMode; label: string }[]>((t) => [
    { value: "hourly", label: t("common.hourly") },
    { value: "daily", label: t("common.daily") },
    { value: "weekly", label: t("common.weekly") },
    { value: "monthly", label: t("common.monthly") },
    { value: "cron", label: "Cron" },
]);
const DAYS_OF_MONTH = Array.from({ length: 31 }, (_, index) => index + 1);
const sameDays = (days: number[], set: number[]) => days.length === set.length && set.every((day) => days.includes(day));

interface SchedulePickerProps {
    value: string;
    onChange: (cron: string) => void;
    /** The job being edited. It is left out of the jobs this schedule could meet. */
    jobId?: string;
    /** The preset being edited. The jobs that follow it start together on this schedule. */
    presetId?: string;
    /** What runs on the schedule, which the warning names. */
    subject?: "job" | "preset";
    /**
     * Whether to warn about runs that wait for a free slot. Off for what takes no slot of the
     * queue, like a system task.
     */
    withClashes?: boolean;
}

/**
 * When a job or a preset runs: hourly, daily, weekly or monthly without cron, or cron itself.
 * Below it the schedule in words with its next runs, and a small warning when runs would wait
 * for a free slot of the queue, with a time that has room.
 */
export function SchedulePicker({ value, onChange, jobId, presetId, subject = "job", withClashes = true }: SchedulePickerProps) {
    const t = useTranslations();
    const [schedule, setSchedule] = useState<SimpleSchedule>(() => parseCron(value) ?? DEFAULT_SCHEDULE);
    const [mode, setMode] = useState<ScheduleMode>(() => parseCron(value)?.frequency ?? "cron");
    const [cronText, setCronText] = useState(value);
    const timezone = useSchedulerTimezone();
    const load = useScheduleLoad(withClashes);

    const expression = mode === "cron" ? cronText.trim() : buildCron(schedule);
    const valid = isValidCron(expression);

    const update = (next: SimpleSchedule) => {
        setSchedule(next);
        onChange(buildCron(next));
    };

    const changeMode = (next: ScheduleMode) => {
        if (next === "cron") {
            setCronText(expression);
        } else {
            // Back from cron, the expression is taken over where the picker can show it.
            const base = mode === "cron" ? (parseCron(cronText) ?? schedule) : schedule;
            update({ ...base, frequency: next });
        }
        setMode(next);
    };

    const owners = useMemo<ScheduleOwners>(() => {
        const ids = new Set<string>(jobId ? [jobId] : []);
        for (const job of load?.jobs ?? []) if (presetId && job.presetId === presetId) ids.add(job.id);
        const durations = [...ids].map((id) => load?.jobs.find((job) => job.id === id)?.estimatedMs ?? DEFAULT_RUN_MS);
        return { ids: [...ids], durations: durations.length > 0 ? durations : [DEFAULT_RUN_MS] };
    }, [load, jobId, presetId]);

    // The runs of the other jobs are worked out once. Checking a schedule against them waits for
    // a quiet moment, so switching and typing never wait for it, and a skeleton holds the place
    // of a warning while it is checked again.
    const context = useMemo(() => (load ? clashContext(load, owners) : null), [load, owners]);
    const current = valid ? expression : null;
    const checked = useDeferredValue(current);
    const pending = checked !== current;
    const starts = useMemo(() => (context && checked ? scheduleStarts(checked, context) : null), [context, checked]);
    const clash = useMemo(() => (context && starts ? clashAtStarts(starts, context) : null), [context, starts]);
    const suggestion = useMemo(() => {
        // Moving the time only helps against other jobs, never against the jobs of the preset itself.
        if (!context || !starts || !clash || pending || mode === "cron" || clash.others.length === 0) return null;
        return suggestFreeTime(schedule, (_candidate, shift) => clashAtStarts(starts.map((start) => start + shift * 60_000), context) === null, t);
    }, [context, starts, clash, pending, mode, schedule, t]);
    const nextRuns = useMemo(() => (timezone && valid ? nextRunTimes(expression, timezone, 3) : []), [timezone, valid, expression]);

    const described = valid ? describeSchedule(expression, t) : null;
    const words = described ? (described.described ? described.text : t("jobs.customSchedule")) : null;
    const cronFields = cronText.trim().split(/\s+/).filter(Boolean).length;

    return (
        <div className="overflow-hidden rounded-lg border bg-card">
            <div className="px-3 pt-3 sm:px-4">
                {/* Manual, so arrowing through the kinds does not rewrite the schedule on every step. */}
                <Tabs value={mode} onValueChange={(next) => changeMode(next as ScheduleMode)} activationMode="manual">
                    <TabsList className="h-8 w-full sm:w-fit" aria-label={t("jobs.howOften")}>
                        {localizedModes(t).map((option) => (
                            <TabsTrigger key={option.value} value={option.value} className="px-2 text-xs sm:px-2.5">
                                {option.label}
                            </TabsTrigger>
                        ))}
                    </TabsList>
                </Tabs>
            </div>

            <div className="grid gap-3 p-3 sm:p-4">
                {mode === "hourly" && (
                    <>
                        <PickerRow label={t("jobs.every")}>
                            {HOUR_STEPS.map((step) => (
                                <Pill key={step} picked={schedule.everyHours === step} onClick={() => update({ ...schedule, everyHours: step })}>
                                    {step} h
                                </Pill>
                            ))}
                        </PickerRow>
                        <PickerRow label={t("jobs.atMinute")}>
                            {[...new Set([...MINUTE_STEPS, schedule.minute])].sort((a, b) => a - b).map((minute) => (
                                <Pill key={minute} picked={schedule.minute === minute} onClick={() => update({ ...schedule, minute })}>
                                    :{String(minute).padStart(2, "0")}
                                </Pill>
                            ))}
                        </PickerRow>
                    </>
                )}

                {mode === "weekly" && (
                    <PickerRow
                        label={t("common.onSchedulePicker")}
                        above={
                            <>
                                <QuickPick onClick={() => update({ ...schedule, days: WEEKDAYS })}>{t("jobs.weekdays")}</QuickPick>
                                <QuickPick onClick={() => update({ ...schedule, days: WEEKEND })}>{t("jobs.weekend")}</QuickPick>
                            </>
                        }
                    >
                        {localizedWeek(t).map((day) => {
                            const picked = schedule.days.includes(day.value);
                            return (
                                <Pill
                                    key={day.value}
                                    picked={picked}
                                    label={day.name}
                                    onClick={() => {
                                        const days = picked ? schedule.days.filter((value) => value !== day.value) : [...schedule.days, day.value];
                                        update({ ...schedule, days: days.sort((a, b) => a - b) });
                                    }}
                                >
                                    {day.short}
                                </Pill>
                            );
                        })}
                    </PickerRow>
                )}
                {mode === "weekly" && schedule.days.length === 0 && <p className="text-xs text-destructive">{t("jobs.pickAtLeastOneDay")}</p>}
                {mode === "weekly" && sameDays(schedule.days, [0, 1, 2, 3, 4, 5, 6]) && (
                    <p className="text-xs text-muted-foreground">{t("jobs.everyDayOfTheWeekThe")}</p>
                )}

                {mode === "monthly" && (
                    <PickerRow label={t("jobs.onDay")}>
                        <Select
                            value={String(schedule.dayOfMonth)}
                            onValueChange={(day) => update({ ...schedule, dayOfMonth: day === "L" ? "L" : Number(day) })}
                        >
                            <SelectTrigger className="h-8 w-32" aria-label={t("jobs.dayOfTheMonth")}>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="L">{t("jobs.lastDay")}</SelectItem>
                                {DAYS_OF_MONTH.map((day) => (
                                    <SelectItem key={day} value={String(day)}>
                                        {day}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        {typeof schedule.dayOfMonth === "number" && schedule.dayOfMonth > 28 && (
                            <span className="text-xs text-muted-foreground">{t("jobs.monthsWithoutItAreLeftOut")}</span>
                        )}
                    </PickerRow>
                )}

                {(mode === "daily" || mode === "weekly" || mode === "monthly") && (
                    <PickerRow label={t("common.atSchedulePicker")}>
                        <TimeList hours={schedule.hours} minute={schedule.minute} onChange={(hours, minute) => update({ ...schedule, hours, minute })} />
                    </PickerRow>
                )}

                {mode === "cron" && (
                    <div className="grid gap-1.5">
                        <Input
                            value={cronText}
                            onChange={(event) => {
                                setCronText(event.target.value);
                                onChange(event.target.value.trim());
                            }}
                            placeholder="0 3 * * *"
                            aria-label={t("common.cronExpression")}
                            aria-invalid={!valid || undefined}
                            spellCheck={false}
                            autoComplete="off"
                            className="font-mono"
                        />
                        <p className="text-xs text-muted-foreground">{t("jobs.minuteHourDayOfTheMonth")}</p>
                        {!valid && (
                            <p className="flex items-center gap-1.5 text-xs text-destructive">
                                <CircleAlert className="size-3.5 shrink-0" aria-hidden="true" />
                                {cronFields === 5 || cronFields === 6
                                    ? t("jobs.theSchedulerCannotReadThisExpression")
                                    : t("jobs.needsFivePartsLike03")}
                            </p>
                        )}
                    </div>
                )}
            </div>

            {pending && clash ? (
                <Skeleton className="mx-3 mb-3 h-11 rounded-lg sm:mx-4" />
            ) : (
                clash &&
                context && (
                    <ClashNote
                        clash={clash}
                        slots={context.slots}
                        timezone={context.zone}
                        together={owners.durations.length}
                        subject={subject}
                        action={
                            suggestion && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-7 border-warning/50 bg-card text-xs hover:bg-warning/15 dark:border-warning/50 dark:bg-card dark:hover:bg-warning/20"
                                    onClick={() => update(suggestion.schedule)}
                                >
                                    {suggestion.label}
                                </Button>
                            )
                        }
                    />
                )
            )}
            <ScheduleSummary words={words} timezone={timezone} nextRuns={nextRuns} oneTime={mode !== "hourly" && mode !== "cron" && schedule.hours.length === 1} />
        </div>
    );
}
