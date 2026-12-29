"use client";

import { useTranslations } from "@/i18n/client";
import { useMemo, useState } from "react";
import { Building2, Database, Info, Undo2 } from "lucide-react";
import { assignDatabases } from "@/app/actions/tenant/database-assignments";
import { BackupContextMenu } from "@/components/dashboard/storage/explorer/backup-menus";
import { DataTable, type BulkAction } from "@/components/ui/data-table";
import { QuickFilter } from "@/components/ui/quick-filter";
import type { BulkResult } from "@/lib/core/bulk";
import type { DatabaseOwnerRow, SourceAssignments } from "@/services/tenant/database-assignments";
import { assignmentActions, assignmentColumns, assignmentFilters } from "./assignment-columns";
import { GiveDialog } from "./assignment-give-dialog";
import { countOf, matchesQuick, quickCounts, takeBackRefusal, takeBackText, type Quick } from "./assignment-model";
import { MoveDialog } from "./assignment-move-dialog";
import { OnDemandDialog } from "./assignment-on-demand-dialog";
import type { OwnerChange } from "./assignment-picker";
import { ownerLock } from "./assignment-reach";

interface AssignmentTableProps {
    serverId: string;
    serverName: string;
    /** The tenant of the server. */
    tenantName: string;
    data: SourceAssignments;
    canAssign: boolean;
    now: Date;
    /** Saves the change of one row, true once it went through. */
    onChange: (changes: OwnerChange[]) => Promise<boolean>;
    /** Shows who held a database in the timeline. */
    onHistory: (name: string) => void;
    onReload: () => void;
}

/** Sends many changes at once, reported row by row like every bulk action. */
async function sendMany(serverId: string, changes: OwnerChange[]): Promise<BulkResult> {
    const result = await assignDatabases(serverId, changes);
    if (result.success) return { succeeded: changes.map((change) => change.databaseName), failed: [] };
    return { succeeded: [], failed: changes.map((change) => ({ id: change.databaseName, error: result.error })) };
}

/**
 * The databases of the server with the tenant that sees each one, picked right in its row, how it
 * holds it and how many backups the destinations keep of it. Several picked at once go to one
 * tenant through Give to tenant, or back to nobody else through Take back.
 */
export function AssignmentTable({ serverId, serverName, tenantName, data, canAssign, now, onChange, onHistory, onReload }: AssignmentTableProps) {
    const t = useTranslations();
    const [quick, setQuick] = useState<Quick>("all");
    const [moving, setMoving] = useState<DatabaseOwnerRow | null>(null);
    const [onDemand, setOnDemand] = useState<DatabaseOwnerRow | null>(null);
    const counts = quickCounts(data.databases);
    const rows = useMemo(() => data.databases.filter((row) => matchesQuick(row, quick)), [data.databases, quick]);
    const columns = useMemo(
        () => assignmentColumns({ data, tenantName, canAssign, onChange, onHistory, onMove: setMoving, onOnDemand: setOnDemand, now }, t),
        [data, tenantName, canAssign, onChange, onHistory, now, t]
    );
    const filters = useMemo(() => assignmentFilters(data, t), [data, t]);

    const bulkActions = useMemo<BulkAction<DatabaseOwnerRow>[]>(() => [
        {
            id: "give",
            labels: { verb: "give", verbPast: t("explorer.givenToATenant"), noun: "database" },
            label: () => t("explorer.giveToTenant"),
            icon: Building2,
            tone: "pick",
            itemName: (row) => row.name,
            ineligible: (row) => ownerLock(row, data),
            dialog: ({ rows: picked, onClose, onDone }) => (
                <GiveDialog
                    rows={picked}
                    data={data}
                    serverName={serverName}
                    tenantName={tenantName}
                    onClose={onClose}
                    onGive={async (changes) => {
                        const result = await sendMany(serverId, changes);
                        onDone(result);
                        return result.succeeded.length > 0;
                    }}
                />
            ),
        },
        {
            id: "take-back",
            labels: { verb: t("explorer.takeBackAssignmentTable"), verbPast: t("explorer.takenBackAssignmentTable"), noun: "database" },
            label: () => t("explorer.takeBack"),
            icon: Undo2,
            itemName: (row) => row.name,
            ineligible: (row) => ownerLock(row, data) ?? takeBackRefusal(row, t),
            confirm: {
                title: (picked) => t("explorer.takeBackAssignmentTableAlt", { countOf: countOf(picked.length, "database", undefined, t) }),
                description: (picked) => takeBackText(picked, tenantName, t),
                confirmLabel: t("explorer.takeBack"),
            },
            run: (picked) => sendMany(serverId, picked.map((row) => ({ databaseName: row.name, tenantId: null }))),
        },
    ], [data, serverId, serverName, tenantName, t]);

    return (
        <section aria-label={t("explorer.databasesAndTenants")} className="min-w-0 overflow-hidden rounded-xl border bg-card text-card-foreground shadow-sm">
            <div className="px-5 pt-4 pb-3">
                <h3 className="font-semibold">{t("explorer.databasesAndTenants")}</h3>
                <p className="text-sm text-muted-foreground">{t("explorer.whoSeesTheBackupsOfEach")}</p>
            </div>
            {data.databases.length === 0 ? (
                <p className="border-t px-5 py-6 text-sm text-muted-foreground">{t("explorer.dBackupHasNotReadTheDatabases")} {serverName} {t("explorer.yetTheyShowHereOnceThe")}</p>
            ) : (
                <div className="border-t">
                    <DataTable
                        frameless
                        columns={columns}
                        data={rows}
                        searchKey="name"
                        searchPlaceholder={t("common.searchDatabases")}
                        filterableColumns={filters}
                        toolbarExtra={
                            <QuickFilter
                                aria-label={t("common.show")}
                                value={quick}
                                onChange={setQuick}
                                options={[
                                    { value: "all", label: t("history.all"), count: counts.all },
                                    { value: "given", label: t("explorer.given"), count: counts.given },
                                    { value: "nobody", label: t("explorer.onlyYours"), count: counts.nobody },
                                ]}
                            />
                        }
                        enableRowSelection={canAssign && data.customers.length > 0}
                        getRowId={(row) => row.name}
                        bulkActions={bulkActions}
                        onBulkActionComplete={onReload}
                        onRefresh={onReload}
                        autoResetPageIndex={false}
                        renderRowMenu={(row, bulk) => (
                            <BackupContextMenu
                                tile={<span className="flex size-7 items-center justify-center rounded-md border bg-muted/50"><Database className="size-3.5 text-muted-foreground" aria-hidden="true" /></span>}
                                title={row.name}
                                note={row.owner ? `${row.owner.tenantName} · ${row.owner.via === "assignment" ? t("explorer.byNameAssignmentTable") : t("explorer.byARuleAssignmentTable")}` : t("common.onlyAuditTab", { label: tenantName })}
                                groups={assignmentActions(row, { canAssign, data, onChange, onHistory, onMove: setMoving, onOnDemand: setOnDemand }, t)}
                                bulk={bulk}
                            />
                        )}
                    />
                </div>
            )}
            <p className="flex items-start gap-2 border-t px-5 py-3 text-xs text-muted-foreground">
                <Info className="mt-px size-3.5 shrink-0" aria-hidden="true" />
                {t("explorer.aChangeEndsTheTimeOf")}
            </p>
            {moving?.owner && (
                <MoveDialog
                    serverId={serverId}
                    serverName={serverName}
                    row={{ ...moving, owner: moving.owner }}
                    onClose={() => setMoving(null)}
                    onMoved={() => {
                        setMoving(null);
                        onReload();
                    }}
                />
            )}
            {onDemand?.owner && (
                <OnDemandDialog
                    serverId={serverId}
                    serverName={serverName}
                    target={{ kind: "database", name: onDemand.name, tenantName: onDemand.owner.tenantName, perDay: onDemand.owner.onDemandPerDay, tenantPerDay: onDemand.owner.tenantOnDemand }}
                    onClose={() => setOnDemand(null)}
                    onSaved={() => {
                        setOnDemand(null);
                        onReload();
                    }}
                />
            )}
        </section>
    );
}
