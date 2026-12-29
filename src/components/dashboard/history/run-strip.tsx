"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import { starterLabel } from "./starter-label";
import { Archive, Bell, CircleCheck, CircleSlash, CircleX, Copy, Layers, ListChecks, Timer, TriangleAlert, UserRound } from "lucide-react";
import { ExplorerStrip, type StripCell } from "@/components/dashboard/storage/explorer/explorer-strip";
import { stageLabel } from "@/lib/core/logs";
import { formatBytes, formatDuration } from "@/lib/utils";
import type { RunChecks, RunDetail } from "@/services/history/run-types";

function bytes(size: number | null): Pick<StripCell, "value" | "unit"> {
    if (!size) return { value: "-" };
    const [value, unit] = formatBytes(size, 1).split(" ");
    return { value, unit };
}

function time(run: RunDetail, live: boolean, elapsed: number, t = english): StripCell {
    return live
        ? { label: t("history.runningFor"), icon: Timer, value: formatDuration(elapsed), extra: run.usualMs !== null ? t("history.usualInAll", { duration: formatDuration(run.usualMs) }) : run.live?.stage ? t.schema(stageLabel(run.live.stage)) : " " }
        : { label: t("history.took"), icon: Timer, value: run.durationMs !== null ? formatDuration(run.durationMs) : "-", extra: run.usualMs !== null ? t("history.usual", { duration: formatDuration(run.usualMs) }) : t("history.noEarlierRunToCompare") };
}

/** What the bytes a restore read are of: the archive when its size is known, else how it read them. */
function readNote(run: RunDetail, t = english): string {
    const read = run.restore;
    if (!read) return t("history.notRecordedForThisRun");
    if (read.total) return t("history.ofAnArchiveOf", { size: formatBytes(read.total) });
    return read.ranged ? t("history.withRangedReadsNoFullDownload") : t("history.theBackupInFull");
}

/** The numbers of an integrity check or a verification: how many copies it checked and how they came out. */
function checkCells(run: RunDetail, checks: RunChecks, live: boolean, elapsed: number, t = english): StripCell[] {
    const finished = checks.copies.filter((copy) => copy.state !== "checking" && copy.state !== "waiting");
    const passed = finished.filter((copy) => copy.state === "passed").length;
    const differ = finished.filter((copy) => copy.state === "failed");
    const skipped = finished.length - passed - differ.length;
    const folders = [...new Set(differ.map((copy) => copy.file.split("/")[0]))];
    return [
        {
            label: t("common.checkedRunStrip"),
            icon: ListChecks,
            value: finished.length.toLocaleString(),
            unit: t("common.ofConnectionStrip", { count: checks.total.toLocaleString() }),
            extra: checks.backup ? t("history.copiesOf", { name: checks.backup.name }) : t("history.copiesOn", { count: checks.destinations.length, value: t.unit(checks.destinations.length, "destination", "destinations") }),
        },
        { label: t("history.match"), icon: CircleCheck, value: passed.toLocaleString(), extra: passed > 0 && passed === finished.length ? t("history.whatWasWrittenIsThere") : finished.length === 0 ? t("history.noneCheckedYet") : " " },
        { label: t("history.differ"), icon: CircleX, value: differ.length.toLocaleString(), tone: differ.length > 0 ? "destructive" : undefined, extra: differ.length > 0 ? folders.join(", ") : live ? t("history.noneSoFar") : "none" },
        checks.backup
            ? { label: t("backup.result"), icon: Archive, value: checks.backup.name, extra: checks.backup.size !== null ? `${checks.backup.file} · ${formatBytes(checks.backup.size)}` : checks.backup.file }
            : { label: t("common.skipped"), icon: CircleSlash, value: skipped.toLocaleString(), extra: skipped > 0 ? t("history.nothingToCompareWith") : "none" },
        time(run, live, elapsed, t),
    ];
}

/** The numbers of a run: how long it took, what it wrote, where it went, who heard of it and what went wrong. */
export function RunStrip({ run, now }: { run: RunDetail; now: number }) {
    const t = useTranslations();
    const live = run.status === "Running" || run.status === "Pending";
    const elapsed = Math.max(0, now - Date.parse(run.startedAt));
    if (run.checks) return <ExplorerStrip cells={checkCells(run, run.checks, live, elapsed, t)} />;
    const errors = run.problems.filter((problem) => problem.tone === "error").length;
    const warnings = run.problems.length - errors;
    const stored = run.uploads.filter((upload) => upload.state === "done").length;
    const failedCopies = run.uploads.filter((upload) => upload.state === "failed");
    const sent = run.notifications.filter((entry) => entry.status === "Success").length;
    const failedChannels = run.notifications.filter((entry) => entry.status === "Failed");
    const uploading = run.uploads.find((upload) => upload.state === "uploading");

    const cells: StripCell[] = [
        time(run, live, elapsed, t),
        run.type === "Restore"
            ? { label: live ? t("history.readSoFar") : t("common.read"), icon: Layers, ...bytes(run.restore?.bytes ?? null), extra: readNote(run, t) }
            : { label: t("history.written"), icon: Layers, ...bytes(run.size), extra: run.databases.length > 0 ? run.databases.join(", ") : live ? t("history.whenTheRunEnds") : run.size ? " " : t("history.nothingWritten") },
    ];
    // Five cells always, so the strip never ends in an empty one.
    if (run.type === "Backup") {
        cells.push({
            label: t("common.copies"),
            icon: Copy,
            value: run.uploads.length > 0 ? t("common.ofSharedServerActions", { backups: stored, namesFor: run.uploads.length }) : "-",
            tone: failedCopies.length > 0 ? "warning" : undefined,
            extra: failedCopies.length > 0 ? t("common.failed", { failed: failedCopies.map((upload) => upload.name).join(", ") })
                : uploading ? t("history.isUploading", { name: uploading.name })
                    : live ? t("history.waitingToUpload")
                        : run.uploads.length > 0 ? t("common.atEveryDestination") : t("history.notRecordedForThisRun"),
        });
    } else {
        const how = { schedule: t("history.byTheSchedule"), manual: t("common.byHand"), api: t("history.withAnAPIKey"), none: t("history.notRecorded") }[run.starter.kind];
        cells.push({ label: t("history.starter"), icon: UserRound, value: starterLabel(run.starter.key, run.starter.label, t), extra: how });
    }
    cells.push({
        label: t("history.notify"),
        icon: Bell,
        value: run.notifications.length > 0 ? t("common.ofSharedServerActions", { backups: sent, namesFor: run.notifications.length }) : "-",
        tone: failedChannels.length > 0 ? "warning" : undefined,
        extra: failedChannels.length > 0 ? t("common.failed", { failed: failedChannels.map((entry) => entry.channelName).join(", ") }) : live ? t("history.sentWhenItEnds") : run.notifications.length > 0 ? t("history.everyChannelTookIt") : t("history.noneSent"),
    });
    cells.push({
        label: t("history.problems"),
        icon: TriangleAlert,
        value: errors.toLocaleString(),
        unit: t.unit(errors, "error", "errors"),
        tone: errors > 0 ? "destructive" : undefined,
        extra: warnings > 0 ? t("history.andToRead", { warnings, value: t.unit(warnings, "warning", "warnings") }) : errors > 0 ? t("history.toLookAtRunStrip") : live ? t("history.noneSoFar") : t("history.nothingWentWrong"),
    });
    return <ExplorerStrip cells={cells} />;
}
