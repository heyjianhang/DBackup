"use client";

import { useTranslations } from "@/i18n/client";
import { localized } from "@/i18n/translate";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SortingState } from "@tanstack/react-table";
import { Archive, ArrowRight, Bell, Building2, HardDrive, Layers, PanelBottomClose, PanelBottomOpen, RefreshCw, TrendingUp } from "lucide-react";
import { AdapterIcon } from "@/components/adapter/adapter-icon";
import { kindNames } from "@/components/adapter/connection-columns";
import { signedBytes } from "@/components/dashboard/widgets/storage-history-data";
import { useOpenRecord } from "@/components/tenant/tenant-actions";
import { useTenantColumns } from "@/components/tenant/tenant-column";
import { withTenantColumn } from "@/components/tenant/tenant-rows";
import { DataTable, type BulkAction, type DataTableFilterableColumn } from "@/components/ui/data-table";
import { formatBytes } from "@/lib/utils";
import type { BackupRun, ExplorerDestination, ExplorerJob, ExplorerPlan } from "@/services/storage/explorer-types";
import type { BackupActionGroup } from "./backup-actions";
import { BackupContextMenu, BackupRowMenu } from "./backup-menus";
import { DestinationAlertsDialog } from "./destination-alerts";
import { BulkAlertsDialog } from "./destination-alerts-bulk";
import { DestinationCard } from "./destination-card";
import { destinationColumns } from "./destination-columns";
import { DestinationDetails } from "./destination-details";
import { statesOfDestination, summarizeDestinations, type DestinationState } from "./destination-model";
import { DestinationSourceFilter, matchesDestinationSource, type DestinationSource } from "./destination-source-filter";
import { DestinationsTimeline } from "./destinations-timeline";
import { DestinationTile } from "./explorer-cells";
import { count } from "./explorer-format";
import { RunsPending } from "./explorer-page-states";
import { ExplorerStrip } from "./explorer-strip";
import type { BackupTarget } from "./use-backup-actions";
import { destinationHref } from "./use-explorer-address";

const localizedStates = localized<{ value: DestinationState; label: string; dot?: string }[]>((t) => [
    { value: "online", label: t("backups.answersRightNow"), dot: "bg-success" },
    { value: "missed", label: t("common.missedItsLastCheck"), dot: "bg-warning" },
    { value: "offline", label: t("common.offline"), dot: "bg-destructive" },
    { value: "away", label: t("common.airGappedNotConnected") },
    { value: "behind", label: t("backups.itsListIsOldDestinationsView") },
    { value: "alert", label: t("backups.anAlertFires") },
]);

/** The tenant of a destination, for the Tenant column in All tenants. */
const tenantOfDestination = (destination: ExplorerDestination) => destination.tenantId;

interface DestinationsViewProps {
    destinations: ExplorerDestination[];
    destinationsById: Map<string, ExplorerDestination>;
    jobs: ExplorerJob[];
    /** Every backup with its copies, null while they load. */
    runs: BackupRun[] | null;
    /** Why the backups could not be loaded. */
    runsError: string | null;
    /** What the schedules plan, for the timeline. Null while it loads or in the table. */
    plan: ExplorerPlan | null;
    /** A phone gets the cards. */
    view: "table" | "timeline" | "cards";
    /** The destination whose details show under the list. */
    picked: string | null;
    onPick: (destinationId: string | null) => void;
    /** Shows the backups at a destination in the Backups tab. */
    onOpenBackups: (destinationId: string) => void;
    canDelete: boolean;
    canEditAlerts: boolean;
    onCheckNow: (destination: ExplorerDestination) => void;
    /** Checks the ticked destinations, and throws when that could not be asked for. */
    onCheckMany: (destinations: ExplorerDestination[]) => Promise<void>;
    askDelete: (targets: BackupTarget[], title?: string) => void;
    onRefresh: () => void;
    refreshing: boolean;
    onChanged: () => void;
}

/**
 * The Destinations tab: every destination with how it is doing, as a table or by day. A click
 * shows the details of one under the list, as wide as the page. Its backups are the Backups tab
 * with the destination as a filter.
 */
export function DestinationsView(props: DestinationsViewProps) {
    const t = useTranslations();
    const { destinations, destinationsById, jobs, runs, runsError, plan, view, picked, onPick, onOpenBackups, canDelete, canEditAlerts, onCheckNow, onCheckMany, askDelete, onRefresh, refreshing, onChanged } =
        props;
    const [sorting, setSorting] = useState<SortingState>([]);
    const detailsRef = useRef<HTMLDivElement>(null);
    const summary = useMemo(() => summarizeDestinations(destinations, t), [destinations, t]);
    const pickedDestination = picked ? destinationsById.get(picked) ?? null : null;
    // The destination whose alerts are open from its menu, without going through its details.
    const [alertsOf, setAlertsOf] = useState<ExplorerDestination | null>(null);
    const toggle = useCallback((destinationId: string) => onPick(picked === destinationId ? null : destinationId), [picked, onPick]);
    // In All tenants the list holds the destinations of every tenant. Their details read fine here,
    // a change happens in the tenant of the destination.
    const { allTenants, nameOf: tenantNameOf, column: tenantColumn, filter: tenantFilter } = useTenantColumns(tenantOfDestination, destinations);
    const openRecord = useOpenRecord();
    // All, Yours and Provided, while another tenant shares a destination with this one.
    const [source, setSource] = useState<DestinationSource>("all");
    const hasProvided = destinations.some((destination) => destination.provider);
    const listed = useMemo(() => (hasProvided ? destinations.filter((destination) => matchesDestinationSource(destination, source)) : destinations), [hasProvided, destinations, source]);

    // The details open under the list, so the page moves to them.
    useEffect(() => {
        if (picked) detailsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, [picked]);

    // What a destination offers, once for the button at the end of its row and its right click.
    const groupsFor = useCallback((destination: ExplorerDestination): BackupActionGroup[] => {
        const tenantName = allTenants ? tenantNameOf(destination.tenantId) : null;
        const open: BackupActionGroup[] = tenantName
            ? [{ actions: [{ id: "open-in-tenant", label: t("common.openIn", { tenantNameOf: tenantName }), icon: Building2, onSelect: () => openRecord(destination.tenantId, destinationHref(destination.id), () => undefined), tone: "neutral" }] }]
            : [];
        return [...open, {
            actions: [
                picked === destination.id
                    ? { id: "hide", label: t("common.hideDetails"), icon: PanelBottomClose, onSelect: () => onPick(null), tone: "neutral" }
                    : { id: "show", label: t("common.showDetails"), icon: PanelBottomOpen, onSelect: () => onPick(destination.id), tone: "neutral" },
                { id: "backups", label: t("history.backups"), icon: ArrowRight, onSelect: () => onOpenBackups(destination.id), tone: "neutral" },
                { id: "check", label: t("backups.checkNow"), icon: RefreshCw, onSelect: () => onCheckNow(destination), tone: "neutral" },
                // The alerts of a destination another tenant shares are that tenant's.
                ...(canEditAlerts && !destination.provider ? [{ id: "alerts", label: t("backups.editAlerts"), icon: Bell, onSelect: () => setAlertsOf(destination), tone: "edit" as const }] : []),
            ],
        }];
    }, [picked, onPick, onOpenBackups, onCheckNow, canEditAlerts, allTenants, tenantNameOf, openRecord, t]);

    // What the ticked destinations can do together, in the bar over the table and the right click on one of them.
    const bulkActions = useMemo(() => {
        const actions: BulkAction<ExplorerDestination>[] = [];
        if (canEditAlerts) {
            actions.push({
                id: "alerts",
                labels: { verb: t("backups.saveTheAlertsOf"), verbPast: "saved", noun: "destination" },
                label: () => t("backups.editAlerts"),
                icon: Bell,
                tone: "edit",
                itemName: (destination) => destination.name,
                ineligible: (destination) => (destination.provider ? t("backups.keepsItsAlerts", { provider: destination.provider }) : null),
                dialog: ({ rows, onClose, onDone }) => <BulkAlertsDialog destinations={rows} onClose={onClose} onDone={onDone} />,
            });
        }
        actions.push({
            id: "check",
            labels: { verb: "check", verbPast: "checked", noun: "destination" },
            label: () => t("backups.checkNow"),
            icon: RefreshCw,
            itemName: (destination) => destination.name,
            run: async (rows) => {
                await onCheckMany(rows);
                return { succeeded: rows.map((destination) => destination.id), failed: [] };
            },
        });
        return actions;
    }, [canEditAlerts, onCheckMany, t]);

    const columns = useMemo(() => withTenantColumn(destinationColumns({
        jobs,
        renderActions: (destination) => <BackupRowMenu name={destination.name} groups={groupsFor(destination)} />,
    }, t), tenantColumn), [jobs, groupsFor, tenantColumn, t]);

    const filterableColumns = useMemo<DataTableFilterableColumn<ExplorerDestination>[]>(() => {
        const kinds = [...new Set(destinations.map((destination) => destination.adapterId))];
        const note = t("backups.theNumbersCountTheDestinations");
        return [
            {
                id: "type",
                title: t("common.type"),
                note,
                options: kinds.map((adapterId) => ({
                    value: adapterId,
                    label: kindNames.get(adapterId) ?? adapterId,
                    lead: <AdapterIcon adapterId={adapterId} className="size-4 shrink-0" />,
                    count: destinations.filter((destination) => destination.adapterId === adapterId).length,
                })),
            },
            {
                id: "state",
                title: t("common.state"),
                note,
                // Not connected is a state of an air-gapped destination only.
                options: localizedStates(t).filter((state) => state.value !== "away" || destinations.some((destination) => destination.airGapped)).map((state) => ({
                    value: state.value,
                    label: state.label,
                    lead: state.dot ? <span className="flex size-4 shrink-0 items-center justify-center"><span className={`size-2 rounded-full ${state.dot}`} /></span> : undefined,
                    count: destinations.filter((destination) => statesOfDestination(destination).includes(state.value)).length,
                })),
            },
            ...(tenantFilter ? [tenantFilter] : []),
        ];
    }, [destinations, tenantFilter, t]);

    const [storedValue, storedUnit] = formatBytes(summary.size, 1).split(" ");

    return (
        <div className="space-y-4 md:space-y-0">
            <ExplorerStrip
                joined
                cells={[
                    {
                        label: t("jobs.destinations"),
                        icon: HardDrive,
                        value: summary.destinations.toLocaleString(),
                        extra: t("backups.answerRightNow", { answering: summary.answering, detail: summary.away > 0 ? t("backups.airGappedNotConnected", { away: summary.away }) : "" }),
                    },
                    { label: t("common.stored"), icon: Layers, value: storedValue, unit: storedUnit, extra: t("common.atBackupsStrip", { scopeName: count(summary.destinations, "destination", undefined, t) }) },
                    { label: t("common.last7Days"), icon: TrendingUp, value: summary.growth === null ? "-" : signedBytes(summary.growth), extra: summary.growth === null ? t("backups.notMeasuredAWeekAgo") : t("backups.grownBy") },
                    { label: t("nav.backups"), icon: Archive, value: summary.backups.toLocaleString(), extra: t("backups.copiesAtEveryDestination") },
                    {
                        label: t("backups.alerts"),
                        icon: Bell,
                        value: summary.alerts.length.toLocaleString(),
                        unit: t("backups.activeDestinations"),
                        tone: summary.alerts.length > 0 ? "warning" : undefined,
                        extra: summary.alerts.length > 0 ? summary.alerts.join(", ") : t("backups.noneFires"),
                    },
                ]}
            />

            <DataTable
                joined
                columns={columns}
                data={listed}
                searchKey="destination"
                searchPlaceholder={t("backups.searchDestinations")}
                filterableColumns={filterableColumns}
                toolbarExtra={hasProvided ? <DestinationSourceFilter value={source} onChange={setSource} destinations={destinations} /> : undefined}
                initialColumnVisibility={{ type: false, state: false }}
                sorting={sorting}
                onSortingChange={setSorting}
                onRefresh={onRefresh}
                isLoading={refreshing}
                getRowId={(destination) => destination.id}
                enableRowSelection={view !== "cards"}
                bulkActions={bulkActions}
                onBulkActionComplete={onChanged}
                onRowClick={(destination) => toggle(destination.id)}
                activeRowId={picked}
                view={view === "cards" ? "cards" : "table"}
                renderCard={(row) => (
                    <DestinationCard
                        destination={row.original}
                        jobs={jobs}
                        picked={picked === row.original.id}
                        onPick={(destination) => toggle(destination.id)}
                        actions={<BackupRowMenu name={row.original.name} groups={groupsFor(row.original)} />}
                        tenantName={allTenants ? tenantNameOf(row.original.tenantId) : null}
                    />
                )}
                renderRowMenu={(destination, bulk) => (
                    <BackupContextMenu
                        tile={<DestinationTile destination={destination} />}
                        title={destination.name}
                        note={`${kindNames.get(destination.adapterId) ?? destination.adapterId} · ${count(destination.count, "backup", undefined, t)}`}
                        groups={groupsFor(destination)}
                        bulk={bulk}
                    />
                )}
                // The timeline draws the destinations the search and the filters leave.
                aboveRows={view === "timeline" ? (rows) => (
                    runs ? (
                        <DestinationsTimeline destinations={rows.map((row) => row.original)} runs={runs} jobs={jobs} plan={plan} picked={picked} onPick={toggle} />
                    ) : (
                        <div className="p-5"><RunsPending error={runsError} onRetry={onRefresh} className="h-40" /></div>
                    )
                ) : undefined}
                hideRows={view === "timeline"}
            />

            {alertsOf && <DestinationAlertsDialog destination={alertsOf} open onOpenChange={(open) => !open && setAlertsOf(null)} onSaved={onChanged} />}

            {pickedDestination && (
                // Its own card under the one of the tabs and the list, which have no gap between them from md up.
                <div ref={detailsRef} className="scroll-mt-4 md:mt-6">
                    {runs ? (
                        <DestinationDetails
                            key={pickedDestination.id}
                            destination={pickedDestination}
                            runs={runs}
                            jobs={jobs}
                            destinations={destinationsById}
                            canDelete={canDelete}
                            canEditAlerts={canEditAlerts && !pickedDestination.provider}
                            onClose={() => onPick(null)}
                            onCheckNow={() => onCheckNow(pickedDestination)}
                            onDelete={askDelete}
                            onChanged={onChanged}
                        />
                    ) : (
                        <RunsPending error={runsError} onRetry={onRefresh} className="h-64 rounded-xl" />
                    )}
                </div>
            )}
        </div>
    );
}
