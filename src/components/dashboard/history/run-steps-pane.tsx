"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import { CircleCheck, CircleDashed, CircleX, Database, Folder, TriangleAlert } from "lucide-react";
import { AdapterIcon } from "@/components/adapter/adapter-icon";
import { stageLabel } from "@/lib/core/logs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn, formatBytes, formatDuration } from "@/lib/utils";
import type { RunDetail, RunDump, RunStep, RunStepState, RunSummaryItem, RunUpload } from "@/services/history/run-types";
import { LiveBar } from "./run-cells";
import { RunningIcon } from "./run-live";
import { AIR_GAP_SKIP } from "@/lib/core/air-gap";

export function StepIcon({ state, className }: { state: RunStepState; className?: string }) {
    if (state === "running") return <RunningIcon className={className} />;
    const Icon = state === "done" ? CircleCheck : state === "warning" ? TriangleAlert : state === "failed" ? CircleX : CircleDashed;
    const tone = state === "done" ? "text-success" : state === "warning" ? "text-warning" : state === "failed" ? "text-destructive" : "text-muted-foreground/60";
    return <Icon className={cn("size-4 shrink-0", tone, className)} aria-hidden="true" />;
}

export function ProblemBadges({ errors, warnings }: { errors: number; warnings: number }) {
    const t = useTranslations();
    return (
        <>
            {errors > 0 && (
                <span className="inline-flex h-4.5 items-center gap-1 rounded-full bg-destructive/12 px-1.5 text-[11px] font-semibold text-destructive">
                    <CircleX className="size-3" aria-hidden="true" />{errors}<span className="sr-only">{t.unit(errors, "error", "errors")}</span>
                </span>
            )}
            {warnings > 0 && (
                <span className="inline-flex h-4.5 items-center gap-1 rounded-full bg-warning/12 px-1.5 text-[11px] font-semibold text-warning">
                    <TriangleAlert className="size-3" aria-hidden="true" />{warnings}<span className="sr-only">{t.unit(warnings, "warning", "warnings")}</span>
                </span>
            )}
        </>
    );
}

function counted(count: number, one: string, t = english): string {
    return t.count(count, one);
}

/** What a step of a restore went through: how much it read, how many databases and folders it restored. */
function restoreNote(step: RunStep, run: RunDetail, t = english): string | null {
    const summary = run.summary.find((entry) => entry.step === step.name);
    if (step.name === "Downloading" && run.restore && run.restore.bytes > 0) {
        return `${run.restore.ranged ? t("history.readBytes") : t("history.fetchedBytes")} ${formatBytes(run.restore.bytes)}${run.restore.ranged ? t("history.withRangedReads") : t("history.inFull")}`;
    }
    if (step.name === "Restoring Databases" && summary && summary.dumps.length > 0) {
        const done = summary.dumps.filter((dump) => dump.state === "done").length;
        return done === summary.dumps.length ? counted(done, "database", t) : t("history.ofRestored", { done, count: summary.dumps.length });
    }
    if (step.name === "Restoring Files" && summary && summary.items.length > 0) return counted(summary.items.length, "folder", t);
    return null;
}

function noteOf(step: RunStep, run: RunDetail, t = english): string | null {
    if (step.state === "skipped") return t("common.skipped");
    if (step.state === "pending") return t("history.pendingStep");
    if (run.type === "Restore") return restoreNote(step, run, t);
    if (step.name === "Dumping Databases" && run.databases.length > 0) return `${run.databases.length} ${t.unit(run.databases.length, "database", "databases")}`;
    if (step.name === "Uploading" && run.uploads.length > 0) {
        // An air-gapped destination that was away is no copy that should be there.
        const expected = run.uploads.filter((upload) => !(upload.state === "skipped" && upload.error === AIR_GAP_SKIP)).length;
        return t("history.ofStored", { count: run.uploads.filter((upload) => upload.state === "done").length, expected });
    }
    if (step.name === "Sending Notifications" && run.notifications.length > 0) return t("history.ofSent", { count: run.notifications.filter((entry) => entry.status === "Success").length, count2: run.notifications.length });
    return null;
}

function uploadText(upload: RunUpload, t = english): string {
    if (upload.state === "failed") return upload.error ?? t("run.failed");
    if (upload.state === "skipped" && upload.error === AIR_GAP_SKIP) return t("common.airGappedNotConnectedRunStepsPane");
    if (upload.state === "waiting") return t("common.waiting");
    if (upload.state === "uploading") return upload.bytes !== null && upload.total ? `${Math.round((upload.bytes / upload.total) * 100)} %` : t("history.starting");
    if (upload.startedAt && upload.endedAt) return t("history.storedIn", { duration: formatDuration(Date.parse(upload.endedAt) - Date.parse(upload.startedAt)) });
    return upload.state === "done" ? t("history.storedStep") : t("history.skippedStep");
}

interface SubLineProps {
    /** The adapter whose logo leads the line, or a plain icon for a database or a folder. */
    adapterId?: string | null;
    icon?: typeof Database;
    name: string;
    text: string;
    state: "done" | "failed" | "running" | "waiting" | "skipped" | "warning";
    share?: number | null;
}

function SubLine({ adapterId, icon: Icon, name, text, state, share }: SubLineProps) {
    const icon: RunStepState = state === "done" ? "done" : state === "failed" ? "failed" : state === "running" ? "running" : state === "skipped" ? "skipped" : state === "warning" ? "warning" : "pending";
    return (
        <div className="py-1.5 pr-2.5 pl-9">
            <div className="flex min-w-0 items-center gap-2 text-sm">
                <StepIcon state={icon} className="size-3.5" />
                {adapterId ? <AdapterIcon adapterId={adapterId} className="size-3.5 shrink-0" /> : Icon && <Icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />}
                <span className="min-w-0 truncate">{name}</span>
                <span className={cn("ml-auto max-w-[55%] shrink-0 truncate text-xs", state === "failed" ? "text-destructive" : "text-muted-foreground")} title={text}>{text}</span>
            </div>
            {state === "running" && <LiveBar percent={share ?? null} className="mt-1.5 ml-5.5" />}
        </div>
    );
}

const DUMP_LINE: Record<RunDump["state"], SubLineProps["state"]> = { waiting: "waiting", dumping: "running", done: "done", failed: "failed" };

function dumpLine(dump: RunDump, t = english): string {
    if (dump.state === "failed") return t("history.notRestored");
    if (dump.state === "waiting") return t("common.waiting");
    if (dump.state === "dumping") return dump.progress?.share !== null && dump.progress?.share !== undefined ? `${Math.round(dump.progress.share * 100)} %` : t("history.restoringStep");
    return dump.durationMs !== null ? t("history.restoredIn", { duration: formatDuration(dump.durationMs) }) : t("history.restoredStep");
}

/** The databases and folders of a restore under the step that restored them, like the copies under Uploading. */
function RestoreLines({ step, run }: { step: RunStep; run: RunDetail }) {
    const t = useTranslations();
    const summary = run.summary.find((entry) => entry.step === step.name);
    if (!summary || run.type !== "Restore") return null;
    if (step.name === "Restoring Databases") {
        return summary.dumps.map((dump) => (
            <SubLine
                key={dump.name}
                icon={Database}
                name={dump.target !== undefined && dump.target !== dump.name ? `${dump.name} → ${dump.target}` : dump.name}
                text={dumpLine(dump, t)}
                state={DUMP_LINE[dump.state]}
                share={dump.progress?.share !== null && dump.progress?.share !== undefined ? Math.round(dump.progress.share * 100) : null}
            />
        ));
    }
    if (step.name === "Restoring Files") {
        return summary.items.map((item: RunSummaryItem) => (
            <SubLine key={item.key} adapterId={item.adapterId} icon={Folder} name={item.label} text={item.text} state={item.state} />
        ));
    }
    return null;
}

interface StepsPaneProps {
    run: RunDetail;
    now: number;
    picked: string | null;
    onPick: (step: string | null) => void;
    className?: string;
}

/** The steps of a run with their time next to the usual one, every copy and every notification under its step. */
export function StepsPane({ run, now, picked, onPick, className }: StepsPaneProps) {
    const t = useTranslations();
    const shown = run.steps.filter((step) => step.state !== "skipped" || step.lines.length > 0 || run.status !== "Success");
    const took = run.durationMs !== null ? formatDuration(run.durationMs) : null;
    return (
        <section aria-label={t("history.steps")} className={cn("flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border bg-card text-card-foreground shadow-sm", className)}>
            <div className="px-5 pt-4 pb-3">
                <h2 className="font-semibold">{t("history.steps")}</h2>
                <p className="text-sm text-muted-foreground">{took ? t("history.stepsInAClickShowsThe", { count: shown.length, took }) : t("history.timeTakenUsualAClickShows")}</p>
            </div>
            <ScrollArea className="min-h-0 flex-1">
                {shown.length === 0 && (
                    <p className="px-5 pb-5 text-sm text-muted-foreground">
                        {run.logsPurgedAt ? t("history.theStepsWentWithTheLog") : t("history.noStepHasStartedYet")}
                    </p>
                )}
                <div className="space-y-0.5 px-2.5 pb-3">
                    {shown.map((step) => {
                        const duration = step.state === "running" && step.startedAt ? now - Date.parse(step.startedAt) : step.durationMs;
                        const note = noteOf(step, run, t);
                        const active = picked === step.name;
                        return (
                            <div key={step.name}>
                                <button
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() => onPick(active ? null : step.name)}
                                    className={cn(
                                        "flex w-full items-center gap-3 rounded-lg border px-2.5 py-2 text-left outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring/50",
                                        active ? "border-border bg-muted/50" : "border-transparent"
                                    )}
                                >
                                    <StepIcon state={step.state} />
                                    <span className="min-w-0 flex-1">
                                        <span className="flex items-center gap-2">
                                            <span className={cn("truncate text-sm font-medium", (step.state === "pending" || step.state === "skipped") && "text-muted-foreground")}>{t.schema(stageLabel(step.name))}</span>
                                            <ProblemBadges errors={step.errors} warnings={step.warnings} />
                                        </span>
                                        {note && <span className="block truncate text-xs text-muted-foreground">{note}</span>}
                                    </span>
                                    <span className="shrink-0 text-right text-sm tabular-nums">
                                        {duration !== null ? formatDuration(Math.max(0, duration)) : ""}
                                        {step.usualMs !== null && <span className="text-xs text-muted-foreground">{duration !== null ? " / " : t("history.usualRunStepsPane")}{formatDuration(step.usualMs)}</span>}
                                    </span>
                                </button>
                                {step.name === "Uploading" && run.uploads.map((upload) => (
                                    <SubLine
                                        key={upload.configId}
                                        adapterId={upload.adapterId}
                                        name={upload.name}
                                        text={uploadText(upload, t)}
                                        state={upload.state === "uploading" ? "running" : upload.state === "done" || upload.state === "failed" || upload.state === "skipped" ? upload.state : "waiting"}
                                        share={upload.bytes !== null && upload.total ? Math.round((upload.bytes / upload.total) * 100) : null}
                                    />
                                ))}
                                <RestoreLines step={step} run={run} />
                                {step.name === "Sending Notifications" && run.notifications.map((entry) => (
                                    <SubLine key={entry.id} adapterId={entry.adapterId} name={entry.channelName} text={entry.status === "Success" ? t("history.sentRunStepsPane") : entry.error ?? t("run.failed")} state={entry.status === "Success" ? "done" : "failed"} />
                                ))}
                            </div>
                        );
                    })}
                </div>
            </ScrollArea>
        </section>
    );
}
