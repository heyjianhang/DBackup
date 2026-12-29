"use client";

import { useTranslations } from "@/i18n/client";
import { english, localized } from "@/i18n/translate";
import { Activity, Archive, Bell, CalendarClock, CircleX, Database, FolderTree, HardDrive, Layers, Send, Timer, type LucideIcon } from "lucide-react";
import { ExplorerStrip, type StripCell } from "@/components/dashboard/storage/explorer/explorer-strip";
import { RelativeTime } from "@/components/dashboard/widgets/relative-time";
import { namesFor } from "@/lib/core/tab-attention";
import { formatBytes } from "@/lib/utils";
import { kindNames, type ConnectionKind } from "./connection-columns";
import type { AdapterConfig } from "./types";
import { isAirGapped } from "@/lib/core/air-gap";

const localizedKind = localized<Record<ConnectionKind, { label: string; icon: LucideIcon }>>((t) => ({
    database: { label: t("common.databases"), icon: Database },
    source: { label: t("adapter.sources"), icon: FolderTree },
    destination: { label: t("jobs.destinations"), icon: HardDrive },
    notification: { label: t("common.channels"), icon: Bell },
}));

/** "MySQL 2, PostgreSQL, Redis": the types of a list, the most used first. */
function typesOf(configs: AdapterConfig[]): string {
    const counts = new Map<string, number>();
    for (const config of configs) counts.set(config.adapterId, (counts.get(config.adapterId) ?? 0) + 1);
    return [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([adapterId, count]) => `${kindNames.get(adapterId) ?? adapterId}${count > 1 ? ` ${count}` : ""}`)
        .join(", ");
}

function median(values: number[]): number | null {
    if (values.length === 0) return null;
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 1 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

/**
 * Whether they answer, like the dot of their status: offline in red, a failed check in amber. An
 * air-gapped destination that is not connected is away on purpose and is not counted.
 */
function answeringCell(configs: AdapterConfig[], t = english): StripCell {
    const status = (config: AdapterConfig) => config.lastStatus ?? "ONLINE";
    const isAway = (config: AdapterConfig) => status(config) !== "ONLINE" && isAirGapped(config);
    const away = configs.filter(isAway).map((config) => config.name);
    const expected = configs.filter((config) => !isAway(config));
    const offline = expected.filter((config) => status(config) === "OFFLINE").map((config) => config.name);
    const degraded = expected.filter((config) => status(config) === "DEGRADED").map((config) => config.name);
    const answering = expected.length - offline.length - degraded.length;
    const trouble = [
        ...(offline.length > 0 ? [t("adapter.notAnswer", { namesFor: namesFor(offline), inflection: offline.length === 1 ? "does" : "do" })] : []),
        ...(degraded.length > 0 ? [t("adapter.failedLastCheck", { namesFor: namesFor(degraded), inflection: degraded.length === 1 ? "its" : "their" })] : []),
    ];
    const awayText = away.length > 0 ? t("adapter.airGappedNotConnected", { namesFor: namesFor(away) }) : null;
    return {
        label: t("adapter.answering"),
        icon: Activity,
        value: answering.toLocaleString(),
        unit: t("common.ofConnectionStrip", { count: expected.length.toLocaleString() }),
        tone: offline.length > 0 ? "destructive" : degraded.length > 0 ? "warning" : undefined,
        extra: [trouble.length > 0 ? trouble.join(", ") : t("adapter.everyConnectionAnswers"), awayText].filter(Boolean).join(", "),
    };
}

function responseCell(configs: AdapterConfig[], t = english): StripCell {
    const timed = configs.filter((config) => typeof config.overview?.latencyMs === "number");
    const slowest = [...timed].sort((a, b) => (b.overview?.latencyMs ?? 0) - (a.overview?.latencyMs ?? 0))[0];
    const middle = median(timed.map((config) => config.overview!.latencyMs!));
    return {
        label: t("common.response"),
        icon: Timer,
        value: middle !== null ? middle.toLocaleString() : "-",
        unit: middle !== null ? "ms" : undefined,
        extra: slowest ? t("adapter.theMedianSlowestAtMs", { name: slowest.name, value: slowest.overview!.latencyMs!.toLocaleString() }) : t("adapter.noCheckAnsweredYet"),
    };
}

function inJobCell(configs: AdapterConfig[], t = english): StripCell {
    const idle = configs.filter((config) => (config.overview?.usedBy.jobs ?? 0) === 0).map((config) => config.name);
    return {
        label: t("common.inAJob"),
        icon: CalendarClock,
        value: (configs.length - idle.length).toLocaleString(),
        unit: t("common.ofConnectionStrip", { count: configs.length.toLocaleString() }),
        extra: idle.length > 0 ? t("adapter.inNoJob", { namesFor: namesFor(idle), inflection: idle.length === 1 ? "is" : "are" }) : t("adapter.everyConnectionIsInAJob"),
    };
}

/** When a connection was last backed up: by a job of the tenant, or for a provided server by its provider. */
const lastBackupAt = (config: AdapterConfig) => config.overview?.lastBackup?.at ?? config.sharedServer?.lastBackup?.at ?? null;

function lastBackupCell(configs: AdapterConfig[], t = english): StripCell {
    const newest = configs
        .filter((config) => lastBackupAt(config) !== null)
        .sort((a, b) => Date.parse(lastBackupAt(b)!) - Date.parse(lastBackupAt(a)!))[0];
    return {
        label: t("common.lastBackup"),
        icon: Archive,
        value: newest ? <RelativeTime date={lastBackupAt(newest)!} /> : "-",
        extra: newest ? t("common.ofConnectionStrip", { count: newest.name }) : t("adapter.noBackupYetConnectionStrip"),
    };
}

/** "Shared MySQL and Shared Postgres from Skyfay Hosting", the provided servers by who gives them. */
function sharedText(shared: AdapterConfig[], t = english): string {
    const byProvider = new Map<string, string[]>();
    for (const config of shared) {
        const provider = config.sharedServer!.providerName;
        byProvider.set(provider, [...(byProvider.get(provider) ?? []), config.name]);
    }
    return [...byProvider].map(([provider, names]) => t("adapter.fromConnectionStrip", { namesFor: namesFor(names), provider })).join(", ");
}

function storedCell(configs: AdapterConfig[], t = english): StripCell {
    const stored = configs.filter((config) => config.overview?.stored);
    const size = stored.reduce((sum, config) => sum + (config.overview?.stored?.size ?? 0), 0);
    const backups = stored.reduce((sum, config) => sum + (config.overview?.stored?.count ?? 0), 0);
    const [value, unit] = formatBytes(size, 1).split(" ");
    return {
        label: t("common.stored"),
        icon: Layers,
        value: stored.length > 0 ? value : "-",
        unit: stored.length > 0 ? unit : undefined,
        extra: stored.length > 0 ? t("adapter.backupsAtTheLastScan", { backups: backups.toLocaleString() }) : t("adapter.notScannedYet"),
    };
}

/** Channels have no health check, so their numbers say where they are used and how the last message went. */
function channelCells(configs: AdapterConfig[], t = english): StripCell[] {
    const used = configs.filter((config) => (config.overview?.usedBy.jobs ?? 0) + (config.overview?.usedBy.templates ?? 0) > 0);
    const jobs = configs.reduce((sum, config) => sum + (config.overview?.usedBy.jobs ?? 0), 0);
    const templates = configs.reduce((sum, config) => sum + (config.overview?.usedBy.templates ?? 0), 0);
    const newest = configs
        .filter((config) => config.overview?.lastSent)
        .sort((a, b) => Date.parse(b.overview!.lastSent!.at) - Date.parse(a.overview!.lastSent!.at))[0];
    const failing = configs.filter((config) => config.overview?.lastSent?.status === "Failed").map((config) => config.name);
    return [
        {
            label: t("common.inUse"),
            icon: CalendarClock,
            value: used.length.toLocaleString(),
            unit: t("common.ofConnectionStrip", { count: configs.length.toLocaleString() }),
            extra: t("adapter.byAnd", { jobs: jobs.toLocaleString(), value: t.unit(jobs, "job", "jobs"), templates: templates.toLocaleString(), value4: t.unit(templates, "template", "templates") }),
        },
        {
            label: t("adapter.lastSent"),
            icon: Send,
            value: newest ? <RelativeTime date={newest.overview!.lastSent!.at} /> : "-",
            extra: newest ? t("adapter.through", { name: newest.name }) : t("adapter.nothingSentYet"),
        },
        {
            label: t("run.failed"),
            icon: CircleX,
            value: failing.length.toLocaleString(),
            tone: failing.length > 0 ? "destructive" : undefined,
            extra: failing.length > 0 ? t("adapter.theLastMessageOfFailed", { namesFor: namesFor(failing) }) : t("adapter.everyLastMessageWentOut"),
        },
    ];
}

/**
 * The numbers above a list of connections, worked out from the list itself, for each kind its own.
 * A server of another tenant with databases of this one counts among the connections, while whether
 * it answers and the jobs that back it up stay with its provider, so the other numbers leave it out.
 */
export function ConnectionStrip({ kind, configs }: { kind: ConnectionKind; configs: AdapterConfig[] }) {
    const t = useTranslations();
    const shared = configs.filter((config) => config.sharedServer);
    const own = shared.length > 0 ? configs.filter((config) => !config.sharedServer) : configs;
    const given = shared.reduce((sum, config) => sum + (config.sharedServer?.databases.length ?? 0), 0);
    const count: StripCell = {
        label: shared.length > 0
            ? t("adapter.connectionsProvided", { count: shared.length.toLocaleString(), given: given.toLocaleString(), value: t.unit(given, "database", "databases") })
            : localizedKind(t)[kind].label,
        icon: localizedKind(t)[kind].icon,
        value: configs.length.toLocaleString(),
        extra: configs.length === 0 ? t("common.noneYetConnectionStrip") : [own.length > 0 ? typesOf(own) : null, shared.length > 0 ? sharedText(shared, t) : null].filter(Boolean).join(", "),
    };
    const cells: StripCell[] = kind === "notification"
        ? [count, ...channelCells(configs, t)]
        : kind === "destination"
            ? [count, answeringCell(configs, t), responseCell(configs, t), storedCell(configs, t), inJobCell(configs, t)]
            : [count, answeringCell(own, t), responseCell(own, t), inJobCell(own, t), lastBackupCell(configs, t)];
    return <ExplorerStrip joined cells={cells} />;
}
