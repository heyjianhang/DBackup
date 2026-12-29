"use client";

import { useTranslations } from "@/i18n/client";
import { localized } from "@/i18n/translate";
import { useMayAdd } from "@/components/tenant/tenant-view";
import { useCallback, useImperativeHandle, useMemo, useState, type Ref } from "react";
import { useRouter } from "next/navigation";
import { Power, PowerOff, Trash } from "lucide-react";
import { toast } from "sonner";
import { bulkDeleteApiKeys, bulkToggleApiKeys, toggleApiKey } from "@/app/actions/auth/api-key";
import { BackupContextMenu, BackupRowMenu } from "@/components/dashboard/storage/explorer/backup-menus";
import { useTenantColumns } from "@/components/tenant/tenant-column";
import { withTenantColumn } from "@/components/tenant/tenant-rows";
import { DataTable, type BulkAction } from "@/components/ui/data-table";
import { JOIN_END } from "@/components/ui/page-head";
import { QuickFilter } from "@/components/ui/quick-filter";
import { Skeleton } from "@/components/ui/skeleton";
import { usePageModel } from "@/hooks/use-page-model";
import { useTableLayout } from "@/hooks/use-table-layout";
import { unwrapBulkAction } from "@/lib/bulk-request";
import type { TablePreferences } from "@/lib/core/table-preferences";
import { wrapError } from "@/lib/logging/errors";
import { logger } from "@/lib/logging/logger";
import { cn } from "@/lib/utils";
import { runsOutSoon, type ApiKeyRow, type ApiKeysModel } from "@/services/auth/api-keys-types";
import { apiKeyActions, keyHandlers, keyLockReason, type ApiKeyActionHandlers } from "./api-key-actions";
import { ApiKeyCard } from "./api-key-card";
import { keyLine, KeyTile } from "./api-key-cells";
import { apiKeyColumns, apiKeyFilters } from "./api-key-columns";
import { ApiKeyDeleteDialog, ApiKeyRotateDialog } from "./api-key-confirm-dialogs";
import { ApiKeyCreatedDialog, type CreatedKey } from "./api-key-created-dialog";
import { ApiKeyDetails } from "./api-key-details";
import { ApiKeyFormDialog, type ApiKeyFormMode } from "./api-key-form-dialog";
import { ApiKeysStrip } from "./api-key-strip";
import { API_KEYS_TABLE_ID } from "./api-keys-tables";
import { useNewFromLink } from "@/hooks/use-new-from-link";
import { useOpenFromLink } from "@/hooks/use-open-from-link";

const log = logger.child({ component: "api-keys-tab" });

/** What the page around the list can start, like New API key beside the tabs. */
export interface ApiKeysTabHandle {
    openCreate: () => void;
}

type Quick = "all" | "active" | "soon" | "disabled" | "expired";

const localizedQuick = localized<{ value: Quick; label: string; keep: (key: ApiKeyRow, now: number) => boolean }[]>((t) => [
    { value: "all", label: t("history.all"), keep: () => true },
    { value: "active", label: t("common.active"), keep: (key) => key.state === "enabled" },
    { value: "soon", label: t("apikeys.runsOutSoon"), keep: runsOutSoon },
    { value: "disabled", label: t("common.disabled"), keep: (key) => key.state === "disabled" },
    { value: "expired", label: t("common.expired"), keep: (key) => key.state === "expired" },
]);

const localizedRanOut = localized((t) => t("apikeys.ranOutEditItToGive"));

/** The tenant a key acts in, for the Tenant column of All tenants. */
const tenantOfKey = (key: ApiKeyRow) => key.tenantId;

interface ApiKeysTabProps {
    ref?: Ref<ApiKeysTabHandle>;
    view: "table" | "cards";
    /** May create, change, rotate and delete keys. */
    canManage: boolean;
    /** May open the runs a key started. */
    canOpenRuns: boolean;
    initialLayout: TablePreferences | null;
}

/**
 * The API keys: the numbers, then the list as a table or as cards, a panel with what a key may do
 * and the runs it started, and the dialogs to make, change, rotate and delete a key. A phone gets
 * cards. In All tenants the keys of every tenant with their tenant, to look at only, since a key
 * changes in its tenant.
 */
export function ApiKeysTab({ ref, view, canManage, canOpenRuns, initialLayout }: ApiKeysTabProps) {
    const t = useTranslations();
    const router = useRouter();
    const { model, isLoading, refresh } = usePageModel<ApiKeysModel>("/api/api-keys", "The API keys could not be loaded.");
    const layout = useTableLayout(API_KEYS_TABLE_ID, initialLayout);
    const [now] = useState(() => Date.now());
    const [quick, setQuick] = useState<Quick>("all");
    // The id stays after closing, so the panel keeps its content while it slides out.
    const [details, setDetails] = useState<{ id: string; open: boolean } | null>(null);
    const [version, setVersion] = useState(0);
    const [form, setForm] = useState<{ open: boolean; mode: ApiKeyFormMode }>({ open: false, mode: { kind: "create" } });
    const [rotating, setRotating] = useState<ApiKeyRow | null>(null);
    const [removing, setRemoving] = useState<ApiKeyRow | null>(null);
    const [secret, setSecret] = useState<CreatedKey | null>(null);

    useImperativeHandle(ref, () => ({ openCreate: () => setForm({ open: true, mode: { kind: "create" } }) }), []);
    // New API key of All tenants picks the tenant first and lands here with `?new=1`.
    // The platform may not let the tenant make API keys itself.
    const mayAddKeys = useMayAdd("apiKeys");
    useNewFromLink(model !== null && canManage && mayAddKeys, () => setForm({ open: true, mode: { kind: "create" } }));

    // The counts beside the tabs come from the server, so they are loaded again too.
    const afterChange = useCallback(() => {
        void refresh();
        setVersion((current) => current + 1);
        router.refresh();
    }, [refresh, router]);

    const toggle = useCallback(async (key: ApiKeyRow) => {
        const enabled = key.state === "disabled";
        try {
            const result = await toggleApiKey(key.id, enabled);
            if (!result.success) {
                toast.error(result.error || t("apikeys.theKeyCouldNotBeChanged"));
                return;
            }
            toast.success(`${key.name} ${enabled ? "enabled" : "disabled"}`);
            afterChange();
        } catch (error) {
            // Without the right to change API keys the actions throw instead of answering.
            log.warn("Toggling an API key failed", { apiKeyId: key.id }, wrapError(error));
            toast.error(t("apikeys.theKeyCouldNotBeChanged"));
        }
    }, [afterChange, t]);

    const handlers = useMemo<ApiKeyActionHandlers>(() => canManage ? {
        onEdit: (key) => setForm({ open: true, mode: { kind: "edit", key } }),
        onRotate: setRotating,
        onToggle: (key) => void toggle(key),
        onDelete: setRemoving,
    } : {}, [canManage, toggle]);

    // Only its owner and a platform admin rotate a key, enable it again or change what it may do, like
    // the server. Anyone else who may change keys disables, deletes, renames or shortens it.
    const viewerPermissions = useMemo(() => model?.viewer.permissions ?? [], [model]);
    const platformAdmin = model?.viewer.superAdmin ?? false;
    const handlersFor = useCallback((key: ApiKeyRow): ApiKeyActionHandlers => keyHandlers(key, handlers, platformAdmin), [handlers, platformAdmin]);
    const lockedKey = useCallback((key: ApiKeyRow) => keyLockReason(key, platformAdmin, t), [platformAdmin, t]);

    // The Tenant column and filter of All tenants, which lists the keys of every tenant.
    const tenantColumns = useTenantColumns(tenantOfKey, model?.keys);
    const open = useCallback((key: ApiKeyRow) => setDetails({ id: key.id, open: true }), []);
    // A link like the search in the header opens one with `?open=`.
    useOpenFromLink(model?.keys, open);
    const columns = useMemo(
        () => withTenantColumn(apiKeyColumns({ onOpen: open, now, renderActions: (key) => <BackupRowMenu name={key.name} groups={apiKeyActions(key, handlersFor(key), undefined, t)} /> }, t), tenantColumns.column),
        [open, now, handlersFor, tenantColumns.column, t]
    );

    const keys = useMemo(() => model?.keys ?? [], [model]);
    const rows = useMemo(() => {
        const keep = localizedQuick(t).find((option) => option.value === quick)?.keep ?? (() => true);
        return keys.filter((key) => keep(key, now));
    }, [keys, quick, now, t]);
    const filters = useMemo(() => [...(tenantColumns.filter ? [tenantColumns.filter] : []), ...apiKeyFilters(keys, t)], [keys, tenantColumns.filter, t]);
    const bulkActions = useMemo<BulkAction<ApiKeyRow>[]>(() => canManage ? [
        {
            id: "enable",
            labels: { verb: "enable", verbPast: "enabled", noun: t("vault.api") },
            icon: Power,
            isAvailable: (selected) => selected.some((key) => key.state === "disabled"),
            itemName: (key) => key.name,
            ineligible: (key) => lockedKey(key) ?? (key.state === "expired" ? localizedRanOut(t) : null),
            run: (selected) => unwrapBulkAction(bulkToggleApiKeys(selected.map((key) => key.id), true)),
        },
        {
            id: "disable",
            labels: { verb: "disable", verbPast: "disabled", noun: t("vault.api") },
            icon: PowerOff,
            isAvailable: (selected) => selected.some((key) => key.state === "enabled"),
            itemName: (key) => key.name,
            ineligible: (key) => (key.state === "expired" ? localizedRanOut(t) : null),
            run: (selected) => unwrapBulkAction(bulkToggleApiKeys(selected.map((key) => key.id), false)),
        },
        {
            id: "delete",
            labels: { verb: "delete", verbPast: "deleted", noun: t("vault.api") },
            icon: Trash,
            variant: "destructive",
            itemName: (key) => key.name,
            itemDetail: (key) => key.owner.name,
            confirm: {
                title: (selected) => t("apikeys.deleteAPIKey", { count: selected.length, suffix: selected.length === 1 ? "" : "s" }),
                description: () => t("apikeys.whateverUsesThemIsRefusedFrom"),
                confirmLabel: t("common.delete"),
            },
            run: (selected) => unwrapBulkAction(bulkDeleteApiKeys(selected.map((key) => key.id))),
        },
    ] : [], [canManage, lockedKey, t]);

    const shown = details ? keys.find((key) => key.id === details.id) ?? null : null;
    const shownHandlers = shown ? handlersFor(shown) : {};

    return (
        <div className="space-y-4 md:space-y-0">
            <ApiKeysStrip model={model} />

            {!model ? (
                <div className={cn("space-y-3 rounded-xl border bg-card p-4 shadow-sm", JOIN_END)} aria-busy="true">
                    <span className="sr-only">{t("apikeys.loadingAPIKeys")}</span>
                    <div className="flex gap-2">
                        <Skeleton className="h-8 w-60" />
                        <Skeleton className="h-8 w-24" />
                    </div>
                    {Array.from({ length: 3 }, (_, index) => <Skeleton key={index} className="h-12 w-full" />)}
                </div>
            ) : (
                <DataTable
                    joined
                    columns={columns}
                    data={rows}
                    searchKey="name"
                    searchPlaceholder={t("apikeys.searchByNameOrPrefix")}
                    filterableColumns={filters}
                    toolbarExtra={
                        <QuickFilter
                            aria-label={t("apikeys.filterByState")}
                            value={quick}
                            onChange={setQuick}
                            options={localizedQuick(t).map((option) => {
                                const count = keys.filter((key) => option.keep(key, now)).length;
                                // Amber like the badge of such a key, once one runs out soon.
                                return { value: option.value, label: option.label, count, ...(option.value === "soon" && count > 0 ? { dot: "bg-warning" } : {}) };
                            })}
                        />
                    }
                    onRefresh={refresh}
                    isLoading={isLoading}
                    enableRowSelection={canManage && view === "table"}
                    getRowId={(key) => key.id}
                    bulkActions={bulkActions}
                    onBulkActionComplete={afterChange}
                    columnLayout={layout}
                    onRowClick={open}
                    activeRowId={details?.open ? details.id : null}
                    view={view}
                    renderCard={(row) => (
                        <ApiKeyCard apiKey={row.original} now={now} onOpen={open} actions={<BackupRowMenu name={row.original.name} groups={apiKeyActions(row.original, handlersFor(row.original), undefined, t)} />} />
                    )}
                    renderRowMenu={(key, bulk) => (
                        <BackupContextMenu tile={<KeyTile size="sm" />} title={key.name} note={keyLine(key, t)} groups={apiKeyActions(key, handlersFor(key), undefined, t)} bulk={bulk} />
                    )}
                />
            )}

            <ApiKeyDetails
                open={details?.open ?? false}
                apiKey={shown}
                now={now}
                onClose={() => setDetails((current) => current && { ...current, open: false })}
                onEdit={shownHandlers.onEdit}
                onRotate={shownHandlers.onRotate}
                keyMenu={shown ? apiKeyActions(shown, shownHandlers, true, t) : []}
                canOpenRuns={canOpenRuns}
                version={version}
            />

            <ApiKeyFormDialog
                open={form.open}
                mode={form.mode}
                keys={keys}
                viewerPermissions={viewerPermissions}
                viewerIsPlatformAdmin={platformAdmin}
                onOpenChange={(next) => setForm((current) => ({ ...current, open: next }))}
                onSaved={afterChange}
            />

            {rotating && (
                <ApiKeyRotateDialog
                    apiKey={rotating}
                    now={now}
                    onClose={() => setRotating(null)}
                    onRotated={(created) => {
                        setRotating(null);
                        setSecret(created);
                        afterChange();
                    }}
                />
            )}
            {removing && (
                <ApiKeyDeleteDialog
                    apiKey={removing}
                    now={now}
                    onClose={() => setRemoving(null)}
                    onDeleted={() => {
                        setRemoving(null);
                        setDetails(null);
                        afterChange();
                    }}
                />
            )}
            {secret && <ApiKeyCreatedDialog created={secret} onClose={() => setSecret(null)} />}
        </div>
    );
}
