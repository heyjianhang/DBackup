"use client";

import { useTranslations } from "@/i18n/client";
import { english, localized } from "@/i18n/translate";
import { Building2, Clock, KeyRound, Lock, MousePointerClick, Unlink, Unplug } from "lucide-react";
import { AdapterIcon } from "@/components/adapter/adapter-icon";
import { TENANT_COLUMN_ID, tenantFilterOptions, type NamedTenant } from "@/components/tenant/tenant-rows";
import type { DataTableFilterableColumn } from "@/components/ui/data-table";
import { cn } from "@/lib/utils";
import type { ExplorerDestination, ExplorerJob, ExplorerJobKind } from "@/services/storage/explorer-types";
import type { SharedDatabase } from "@/services/tenant/shared-databases";
import type { BackupCounts, BackupState, StartedByOption } from "./backup-filters";
import { JobIcon } from "./explorer-cells";
import { count } from "./explorer-format";
import { providerValue, sharedJobKey, type ListRun } from "./shared-runs";

const localizedGroups = localized<Record<ExplorerJobKind, string>>((t) => ({ job: t("nav.jobs"), deleted: t("backups.deletedJobs"), system: t("backups.notFromAJob"), none: t("backups.notFromAJob") }));
/** The heading of what the databases another tenant's server gives to this one add to a filter. */
const localizedSharedGroup = localized((t) => t("backups.sharedWithYouBackupFilterColumns"));
const STARTER_LABELS = {
    System: "common.systemSection",
    "By hand": "backups.byHand",
    "API keys": "common.apiKeys",
    "Shared with you": "backups.sharedWithYou",
    Other: "common.otherGroup",
} as const;

const STARTER_ICONS: Record<StartedByOption["group"], React.ComponentType<{ className?: string }> | null> = {
    System: Clock,
    "By hand": MousePointerClick,
    "API keys": KeyRound,
    "Shared with you": Building2,
    Other: null,
};
const localizedUnavailable = localized((t) => t("backups.noBackupsWithTheOtherFilters"));

function StateDot({ className }: { className: string }) {
    return (
        <span className="flex size-4 shrink-0 items-center justify-center" aria-hidden="true">
            <span className={cn("size-2 rounded-full", className)} />
        </span>
    );
}

const localizedStates = localized<{ value: BackupState; label: string; lead: React.ReactNode }[]>((t) => [
    { value: "missing", label: t("backups.aCopyIsMissing"), lead: <StateDot className="bg-warning" /> },
    { value: "failed", label: t("common.theCheckFailed"), lead: <StateDot className="bg-destructive" /> },
    { value: "unreachable", label: t("backups.noCopyAnswersRightNow"), lead: <Unplug className="size-4 shrink-0 text-destructive" /> },
    { value: "locked", label: t("backups.locked"), lead: <Lock className="size-4 shrink-0 text-muted-foreground" /> },
    { value: "deleted", label: t("backups.ofADeletedJob"), lead: <Unlink className="size-4 shrink-0 text-muted-foreground" /> },
]);

/** How many backups need a look, in the closed State filter: amber with a copy missing, red with a failed check or no copy that answers. */
function NeedsLook({ warning, destructive }: BackupCounts["attention"]) {
    const t = useTranslations();
    if (warning === 0 && destructive === 0) return null;
    return (
        <span className="flex items-center gap-2 text-xs font-semibold tabular-nums">
            {warning > 0 && (
                <span className="flex items-center gap-1 text-warning">
                    <span className="size-1.5 rounded-full bg-warning" aria-hidden="true" />
                    {warning}
                    <span className="sr-only"> {t("backups.withACopyMissing")}</span>
                </span>
            )}
            {destructive > 0 && (
                <span className="flex items-center gap-1 text-destructive">
                    <span className="size-1.5 rounded-full bg-destructive" aria-hidden="true" />
                    {destructive}
                    <span className="sr-only"> {t("backups.withAFailedCheckOrNo")}</span>
                </span>
            )}
        </span>
    );
}

interface FilterColumnsInput {
    /** Every job of the index, in its order: jobs, deleted jobs, then the rest. */
    jobs: ExplorerJob[];
    destinations: ExplorerDestination[];
    starters: StartedByOption[];
    counts: BackupCounts;
    /** How many backups the filters leave, for the foot of each. */
    shown: number;
    /**
     * In All tenants: every tenant, the tenant of each backup and the name of a tenant by its id. The
     * Tenant filter offers the tenants of the backups, and a job names its tenant, since two tenants
     * may have a job of the same name. Null anywhere else.
     */
    tenants?: { all: readonly NamedTenant[]; of: (string | undefined)[]; nameOf: (tenantId: string | undefined) => string | null } | null;
    /** The databases shared with the tenant and their providers, which the Job and Destination filters offer after the own ones. */
    shared?: { databases: readonly SharedDatabase[]; providers: readonly string[] } | null;
}

/**
 * The filters of the list of every backup: job, destination, who started it and state. State holds
 * what used to be quick filters beside the search, so the toolbar keeps to one row, and while
 * nothing is picked it counts what needs a look. A shared database is a job of its own under
 * Shared with you, and its provider a destination, since the destinations of the provider stay its own.
 */
export function backupFilterColumns({ jobs, destinations, starters, counts, shown, tenants = null, shared = null }: FilterColumnsInput, t = english): DataTableFilterableColumn<ListRun>[] {
    const common = { note: t("backups.theNumbersCountTheBackups"), resultLabel: count(shown, "backup", undefined, t), unavailableLabel: localizedUnavailable(t) };
    const labelOf = (name: string, tenantId: string | undefined) => {
        const tenant = tenants?.nameOf(tenantId);
        return tenant ? `${name} · ${tenant}` : name;
    };
    return [
        {
            id: "job",
            title: t("common.job"),
            ...common,
            options: jobs.map((job) => ({
                value: job.key,
                label: labelOf(job.name, job.tenantId),
                group: localizedGroups(t)[job.kind],
                lead: <JobIcon job={job} className="size-4 shrink-0" />,
                count: counts.jobs.get(job.key) ?? 0,
            })).concat((shared?.databases ?? []).map((database) => {
                const key = sharedJobKey(database);
                return {
                    value: key,
                    label: database.databaseName,
                    group: localizedSharedGroup(t),
                    lead: <AdapterIcon adapterId={database.adapterId} className="size-4 shrink-0" />,
                    count: counts.jobs.get(key) ?? 0,
                };
            })),
        },
        {
            id: "at",
            title: t("job.destination"),
            ...common,
            options: destinations.map((destination) => ({
                value: destination.id,
                label: labelOf(destination.name, destination.tenantId),
                lead: <AdapterIcon adapterId={destination.adapterId} className="size-4 shrink-0" />,
                count: counts.at.get(destination.id) ?? 0,
                group: shared?.providers.length ? t("backups.yourDestinations") : undefined,
            })).concat((shared?.providers ?? []).map((name) => ({
                value: providerValue(name),
                label: name,
                group: localizedSharedGroup(t),
                lead: <Building2 className="size-4 shrink-0 text-muted-foreground" />,
                count: counts.providers.get(name) ?? 0,
            }))),
        },
        {
            id: "startedBy",
            title: t("history.starter"),
            heading: t("common.filterByWhoStartedIt"),
            ...common,
            options: starters.map((starter) => {
                const Icon = STARTER_ICONS[starter.group];
                return {
                    value: starter.value,
                    label: starter.label,
                    group: t(STARTER_LABELS[starter.group]),
                    lead: Icon ? <Icon className="size-4 shrink-0 text-muted-foreground" /> : undefined,
                    count: counts.by.get(starter.value) ?? 0,
                };
            }),
        },
        {
            id: "state",
            title: t("common.state"),
            ...common,
            note: t("backups.countedUnderTheOtherFilters"),
            hint: <NeedsLook {...counts.attention} />,
            options: localizedStates(t).map((state) => ({ ...state, count: counts.states[state.value] })),
        },
        ...(tenants
            ? [{
                id: TENANT_COLUMN_ID,
                title: t("nav.tenant"),
                ...common,
                options: tenantFilterOptions(tenants.all, tenants.of).map((option) => ({ ...option, count: counts.tenants.get(option.value) ?? 0 })),
            }]
            : []),
    ];
}
