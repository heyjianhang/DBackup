"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import { Fragment } from "react";
import { CalendarClock, TriangleAlert } from "lucide-react";
import { formatInTimeZone } from "date-fns-tz";
import { DateDisplay } from "@/components/utils/date-display";
import type { ScheduleClash } from "@/lib/core/schedule-conflicts";
import { OTHER_TENANT_JOB_NAME } from "@/services/jobs/job-timeline-types";

// Literal patterns on purpose: the times are the scheduler's and 24 hours, like the times the
// picker takes, and the strip has room for a short date only.
const DAY = "EEE d MMM";
const TIME = "HH:mm";

interface ScheduleSummaryProps {
    words: string | null;
    timezone: string | null;
    nextRuns: Date[];
    /** Every run starts at the same time of day, so the time is said once. */
    oneTime: boolean;
}

/** The schedule in words, the time zone its times are in and its next runs. */
export function ScheduleSummary({ words, timezone, nextRuns, oneTime }: ScheduleSummaryProps) {
    const t = useTranslations();
    const dayOf = (date: Date) => (timezone ? formatInTimeZone(date, timezone, "yyyy-MM-dd") : "");
    return (
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t bg-muted/30 px-3 py-2.5 text-xs sm:px-4">
            <CalendarClock className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="font-medium text-foreground">{words ?? t("jobs.doesNotRun")}</span>
            {timezone && <span className="text-muted-foreground">{timezone}</span>}
            {timezone && nextRuns.length > 0 && (
                <span className="text-muted-foreground tabular-nums sm:ml-auto">
                    {t("common.next")}{" "}
                    {nextRuns.map((run, index) => {
                        const sameDay = index > 0 && dayOf(run) === dayOf(nextRuns[index - 1]);
                        const day = t.locale === "zh-CN" ? "M月d日 EEE" : DAY;
                        const stamp = t.locale === "zh-CN" ? `${day} ${TIME}` : `${day}, ${TIME}`;
                        const format = index === 0 ? stamp : sameDay ? TIME : oneTime ? day : stamp;
                        return (
                            <Fragment key={run.toISOString()}>
                                {index > 0 && " · "}
                                <DateDisplay date={run} timezone={timezone} format={format} />
                            </Fragment>
                        );
                    })}
                </span>
            )}
        </div>
    );
}

/**
 * The jobs ahead in the queue, for the start of a sentence. The jobs of other tenants share one
 * name, which goes last and starts the sentence only when nothing else is ahead.
 */
export function clashNames(list: string[], t = english): string {
    const others = list.includes(OTHER_TENANT_JOB_NAME);
    const ordered = others ? [...list.filter((name) => name !== OTHER_TENANT_JOB_NAME), OTHER_TENANT_JOB_NAME] : list;
    const words = ordered.length <= 2 ? ordered.join(t("common.and")) : t("common.andMore", { shown: ordered.slice(0, 2).join(", "), value: ordered.length - 2 });
    return ordered[0] === OTHER_TENANT_JOB_NAME ? words.charAt(0).toUpperCase() + words.slice(1) : words;
}

function about(ms: number, t = english): string {
    const minutes = Math.max(1, Math.round(ms / 60_000));
    if (minutes < 60) return t("common.min", { minutes });
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return rest === 0 ? `${hours} h` : t("common.hMin", { hours, value: rest });
}

interface ClashNoteProps {
    clash: ScheduleClash;
    slots: number;
    timezone: string;
    /** How many jobs start on this schedule together, all that follow a preset. */
    together: number;
    /** A job's own schedule, or a preset's. */
    subject: "job" | "preset";
    action?: React.ReactNode;
}

/**
 * A small amber note when runs on this schedule would wait for a free slot. The queue runs one
 * job after the other, so the run waits until the jobs ahead of it are done. It never shows while
 * the slots are enough.
 */
export function ClashNote({ clash, slots, timezone, together, subject, action }: ClashNoteProps) {
    const t = useTranslations();
    const at = <DateDisplay date={clash.at} timezone={timezone} format={TIME} />;
    const when = clash.everyRun ? <>{t("common.atScheduleSummary")} {at}</> : <>{t("common.on")} <DateDisplay date={clash.at} timezone={timezone} format={DAY} /> {t("common.atScheduleSummary")} {at}</>;
    const room = slots === 1 ? t("jobs.onlyOneJobRunsAtA") : t("jobs.onlyJobsRunAtATime", { slots });
    const who = together > 1 ? t("jobs.theJobsOfThisPresetWait") : subject === "preset" ? t("jobs.aJobOnThisPresetWaits") : t("jobs.thisJobWaits");

    return (
        <div role="status" className="mx-3 mb-3 flex flex-wrap items-center gap-x-2.5 gap-y-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs sm:mx-4">
            <TriangleAlert className="size-4 shrink-0 text-warning" aria-hidden="true" />
            <span className="min-w-0 flex-1">
                {clash.others.length > 0 ? (
                    <>
                        {t("jobs.alsoRun", { names: clashNames(clash.others, t), suffix: clash.others.length === 1 ? "s" : "" })} {when}{t("jobs.and")} {room}{t("jobs.so")}{" "}
                        {t("jobs.queueWait", { subject: who, duration: about(clash.waitMs, t), inflection: clash.others.length === 1 ? "it" : "them" })}
                    </>
                ) : (
                    <>
                        {t("jobs.atSameTime", { count: together })} {when}{t("jobs.and")} {room}{t("jobs.soTheyRunOneAfterAnother")}
                    </>
                )}
            </span>
            {action}
        </div>
    );
}
