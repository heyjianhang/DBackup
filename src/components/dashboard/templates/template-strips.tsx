"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import { Asterisk, CalendarClock, CircleDashed, Clock, Copy, FileText, Folder, HardDrive, Infinity as InfinityIcon, MessageSquare, Star, Timer, TrendingUp } from "lucide-react";
import { useMemo } from "react";
import { ExplorerStrip } from "@/components/dashboard/storage/explorer/explorer-strip";
import { RelativeTime } from "@/components/dashboard/widgets/relative-time";
import { readCron } from "@/lib/core/cron";
import { resolveExcludePatterns } from "@/lib/exclude-groups";
import type { TemplatesModel } from "@/services/templates/templates-types";
import { clashingJobs } from "./template-attention";
import { count, listed } from "./template-format";

type Model = TemplatesModel | null;

function unusedCell<T extends { name: string }>(rows: T[] | undefined, inUse: (row: T) => boolean, noun: string, t = english) {
    const unused = rows?.filter((row) => !inUse(row)) ?? [];
    return {
        label: t("common.unused"),
        icon: CircleDashed,
        value: rows ? unused.length.toLocaleString() : "-",
        extra: unused.length > 0 ? listed(unused.map((row) => row.name), t) : t("templates.everyIsInUse", { noun }),
    };
}

/** The numbers above the retention policies. */
export function RetentionStrip({ model }: { model: Model }) {
    const t = useTranslations();
    const rows = model?.retention;
    const totals = model?.retentionTotals;
    const fallback = rows?.find((row) => row.isDefault);
    const builtIn = rows?.filter((row) => row.isSystem).length ?? 0;
    const keepAll = (rows ?? []).filter((row) => row.config.mode === "NONE").reduce((sum, row) => sum + row.uses.length, 0) + (!fallback && totals ? totals.followDefault : 0);
    return (
        <ExplorerStrip joined
            cells={[
                { label: t("templates.policies"), icon: Timer, value: rows ? rows.length.toLocaleString() : "-", extra: rows ? t("common.builtInOfYours", { builtIn, value: rows.length - builtIn }) : " " },
                {
                    label: t("common.default"),
                    icon: Star,
                    value: rows ? (fallback?.name ?? "None") : "-",
                    tone: rows && !fallback && (totals?.followDefault ?? 0) > 0 ? "warning" : undefined,
                    extra: !totals ? " " : fallback ? t("templates.it", { count: count(totals.followDefault, "destination", undefined, t), inflection: totals.followDefault === 1 ? "follows" : "follow" }) : t("templates.destinationsWithoutAPolicyKeepEvery"),
                },
                {
                    label: t("jobs.destinations"),
                    icon: HardDrive,
                    value: totals ? totals.destinations.toLocaleString() : "-",
                    extra: totals ? [t("templates.pickedAPolicy", { picked: totals.picked }), t("templates.followTheDefault", { follow: totals.followDefault }), ...(totals.own > 0 ? [t("templates.theirOwn", { own: totals.own })] : [])].join(", ") : " ",
                },
                { label: t("templates.keepEverything"), icon: InfinityIcon, value: rows ? keepAll.toLocaleString() : "-", extra: keepAll > 0 ? t("templates.destinationsNeverRemoveABackup") : t("templates.everyDestinationRemovesOldBackups") },
                unusedCell(rows, (row) => row.uses.length + row.prefills.length > 0, "policy", t),
            ]}
        />
    );
}

/** The numbers above the file names. */
export function NamingStrip({ model }: { model: Model }) {
    const t = useTranslations();
    const rows = model?.naming;
    const totals = model?.namingTotals;
    const fallback = rows?.find((row) => row.isDefault);
    const clashing = useMemo(() => (model ? clashingJobs(model) : []), [model]);
    return (
        <ExplorerStrip joined
            cells={[
                { label: t("nav.templates"), icon: FileText, value: rows ? rows.length.toLocaleString() : "-", extra: rows ? t("templates.builtIn", { count: rows.filter((row) => row.isSystem).length }) : " " },
                {
                    label: t("common.default"),
                    icon: Star,
                    value: rows ? (fallback?.name ?? "None") : "-",
                    extra: totals ? t("templates.withoutOwnIt", { count: count(totals.followDefault, "job", undefined, t), inflection: totals.followDefault === 1 ? "its" : "their", inflection3: totals.followDefault === 1 ? "follows" : "follow" }) : " ",
                },
                { label: t("nav.jobs"), icon: CalendarClock, value: totals ? totals.jobs.toLocaleString() : "-", extra: totals ? t("templates.pickedATemplateFollowTheDefault", { picked: totals.picked, followDefault: totals.followDefault }) : " " },
                {
                    label: t("templates.namesRepeat"),
                    icon: Copy,
                    value: model ? clashing.length.toLocaleString() : "-",
                    tone: clashing.length > 0 ? "warning" : undefined,
                    extra: clashing.length > 0 ? t("templates.runsReplaceEachOtherTemplateStrips", { listed: listed(clashing.map((job) => job.name), t) }) : t("templates.everyRunGetsANameOf"),
                },
                unusedCell(rows, (row) => row.uses.length > 0, "template", t),
            ]}
        />
    );
}

/** The numbers above the schedule presets. */
export function ScheduleStrip({ model }: { model: Model }) {
    const t = useTranslations();
    const rows = model?.schedules;
    const following = rows?.reduce((sum, row) => sum + row.jobIds.length, 0) ?? 0;
    const jobs = model?.jobs.length ?? 0;
    const next = useMemo(() => {
        if (!model) return null;
        const now = new Date();
        return model.schedules
            .filter((row) => row.jobIds.length > 0)
            .map((row) => ({ row, at: readCron(row.schedule, model.timezone)?.nextRun(now) ?? null }))
            .filter((entry): entry is { row: (typeof model.schedules)[number]; at: Date } => entry.at !== null)
            .sort((a, b) => a.at.getTime() - b.at.getTime())[0] ?? null;
    }, [model]);
    const busiest = [...(rows ?? [])].sort((a, b) => b.jobIds.length - a.jobIds.length)[0];
    return (
        <ExplorerStrip joined
            cells={[
                { label: t("templates.presets"), icon: CalendarClock, value: rows ? rows.length.toLocaleString() : "-", extra: t("templates.schedulesJobsCanFollow") },
                { label: t("nav.jobs"), icon: CalendarClock, value: model ? t("common.ofSharedServerActions", { backups: following, namesFor: jobs }) : "-", extra: model ? t("templates.followAPresetTheirOwnSchedule", { value: jobs - following }) : " " },
                { label: t("templates.nextStart"), icon: Clock, value: next ? <RelativeTime date={next.at} /> : "-", extra: next ? next.row.name : t("templates.noJobFollowsAPreset") },
                {
                    label: t("templates.mostJobs"),
                    icon: TrendingUp,
                    value: busiest && busiest.jobIds.length > 0 ? busiest.jobIds.length.toLocaleString() : "-",
                    extra: busiest && busiest.jobIds.length > 0 ? t("templates.startWith", { name: busiest.name }) : t("templates.noJobFollowsAPreset"),
                },
                unusedCell(rows, (row) => row.jobIds.length > 0, "preset", t),
            ]}
        />
    );
}

/** The numbers above the notification templates. */
export function NotificationStrip({ model }: { model: Model }) {
    const t = useTranslations();
    const rows = model?.notifications;
    const fallback = rows?.find((row) => row.isDefault);
    const channels = new Map((rows ?? []).flatMap((row) => row.channels.map((channel) => [channel.configId, channel.config.name] as const)));
    const hearing = new Set((rows ?? []).flatMap((row) => row.jobIds)).size;
    return (
        <ExplorerStrip joined
            cells={[
                { label: t("nav.templates"), icon: FileText, value: rows ? rows.length.toLocaleString() : "-", extra: rows ? t("templates.over", { count: count(channels.size, "channel", undefined, t) }) : " " },
                { label: t("common.default"), icon: Star, value: rows ? (fallback?.name ?? "None") : "-", extra: fallback ? t("templates.newJobsStartWithIt") : t("templates.newJobsStartWithoutOne") },
                { label: t("nav.jobs"), icon: CalendarClock, value: model ? t("common.ofSharedServerActions", { backups: hearing, namesFor: model.jobs.length }) : "-", extra: t("templates.hearAboutTheirRunsThroughOne") },
                { label: t("common.channels"), icon: MessageSquare, value: rows ? channels.size.toLocaleString() : "-", extra: channels.size > 0 ? listed([...channels.values()], t) : t("templates.noTemplateSendsYet") },
                unusedCell(rows, (row) => row.jobIds.length > 0, "template", t),
            ]}
        />
    );
}

/** The numbers above the exclude presets. */
export function ExcludeStrip({ model }: { model: Model }) {
    const t = useTranslations();
    const rows = model?.excludes;
    const defaults = rows?.filter((row) => row.isDefault) ?? [];
    const patterns = new Set((rows ?? []).flatMap((row) => resolveExcludePatterns(row)));
    const groups = new Set((rows ?? []).flatMap((row) => row.groups));
    return (
        <ExplorerStrip joined
            cells={[
                { label: t("templates.presets"), icon: CalendarClock, value: rows ? rows.length.toLocaleString() : "-", extra: rows ? t("templates.builtIn", { count: rows.filter((row) => row.isSystem).length }) : " " },
                {
                    label: t("common.default"),
                    icon: Star,
                    value: rows ? (defaults.length === 1 ? defaults[0].name : defaults.length.toLocaleString()) : "-",
                    extra: defaults.length === 0 ? t("templates.newFoldersStartWithoutOne") : defaults.length === 1 ? t("templates.newFoldersStartWithIt") : t("templates.newFoldersStartWith", { listed: listed(defaults.map((row) => row.name), t) }),
                },
                { label: t("jobs.folders"), icon: Folder, value: model ? t("common.ofSharedServerActions", { backups: model.folders.withPreset, namesFor: model.folders.total }) : "-", extra: t("templates.skipWhatAPresetNames") },
                { label: t("templates.patterns"), icon: Asterisk, value: rows ? patterns.size.toLocaleString() : "-", extra: t("templates.fromOfDBackupAndTheirOwn", { count: count(groups.size, "group", undefined, t) }) },
                unusedCell(rows, (row) => row.folders.length > 0, "preset", t),
            ]}
        />
    );
}
