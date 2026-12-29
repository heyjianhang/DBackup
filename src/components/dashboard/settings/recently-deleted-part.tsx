"use client";

import { useTranslations } from "@/i18n/client";
import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArchiveRestore, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { purgeDeletedAction, restoreDeletedAction } from "@/app/actions/settings/trash";
import { BackupContextMenu, BackupRowMenu } from "@/components/dashboard/storage/explorer/backup-menus";
import { reportRestore } from "@/components/trash/use-undo-delete";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, DialogItemList } from "@/components/ui/confirm-dialog";
import { DataTable, type BulkAction } from "@/components/ui/data-table";
import { QuickFilter } from "@/components/ui/quick-filter";
import type { BulkResult } from "@/lib/core/bulk";
import { wrapError } from "@/lib/logging/errors";
import { logger } from "@/lib/logging/logger";
import { TRASH_KINDS, type TrashKind, type TrashRestoreResult, type TrashRow } from "@/services/trash/trash-types";
import { PartFrame, useSettingsFrame } from "./settings-frame";
import { RestoreAsDialog } from "./trash-dialogs";
import { localizedTrashKindInfo, TrashTile, trashActions, trashColumns, type TrashHandlers } from "./trash-columns";

const log = logger.child({ component: "recently-deleted-part" });

type KindFilter = "all" | TrashKind;

const ENTRY = { noun: "entry", nounPlural: "entries" };

/** The ids of a restore that did not come back, with why, for the failure list of a bulk action. */
function failuresOf(result: TrashRestoreResult, names: Map<string, string>): BulkResult["failed"] {
    return [
        ...result.conflicts.map((conflict) => ({ id: conflict.id, name: conflict.name, error: conflict.message })),
        ...result.failed.map((failure) => ({ id: failure.id, name: names.get(failure.id) ?? failure.name, error: failure.error })),
    ];
}

/**
 * What was deleted lately, of the kinds the viewer may change: keys, saved logins, connections, jobs
 * and users, each until Data retention lets go of it. Someone who may change the tenant settings restores
 * one under its own name, and gives another one when someone took it meanwhile, or deletes it for
 * good. Someone who may only read the settings sees the list without its buttons.
 */
export function RecentlyDeletedPart({ rows }: { rows: TrashRow[] }) {
    const t = useTranslations();
    const router = useRouter();
    const { readOnly } = useSettingsFrame();
    const [filter, setFilter] = useState<KindFilter>("all");
    const [conflict, setConflict] = useState<{ row: TrashRow; reason: string } | null>(null);
    const [purging, setPurging] = useState<TrashRow | null>(null);
    const [pending, setPending] = useState(false);
    const names = useMemo(() => new Map(rows.map((row) => [row.id, row.name])), [rows]);

    const restore = useCallback(async (row: TrashRow, newName?: string): Promise<string | null> => {
        try {
            const result = await restoreDeletedAction([row.id], newName);
            if (!result.success) return result.error;
            const [clash] = result.data.conflicts;
            if (clash) {
                // A name picked in the dialog that is taken as well stays in the dialog.
                if (newName) return clash.message;
                setConflict({ row, reason: clash.message });
                return null;
            }
            reportRestore(result.data, names, t);
            setConflict(null);
            router.refresh();
            return null;
        } catch (error: unknown) {
            log.warn("Restoring a deleted record failed", { id: row.id }, wrapError(error));
            return t("settings.itCouldNotBeRestored");
        }
    }, [names, router, t]);

    const purge = async (row: TrashRow) => {
        setPending(true);
        try {
            const result = await purgeDeletedAction([row.id]);
            if (result.success) {
                toast.success(t("settings.isGoneForGood", { name: row.name }));
                router.refresh();
            } else {
                toast.error(result.error);
            }
        } catch (error: unknown) {
            log.warn("Deleting a record for good failed", { id: row.id }, wrapError(error));
            toast.error(t("common.itCouldNotBeDeleted"));
        } finally {
            setPending(false);
            setPurging(null);
        }
    };

    const handlers = useMemo<TrashHandlers>(() => ({
        onRestore: (row) => void restore(row).then((refused) => refused && toast.error(refused)),
        onPurge: setPurging,
    }), [restore]);

    const columns = useMemo(() => trashColumns((row) => readOnly ? null : (
        <>
            <Button variant="outline" size="sm" onClick={() => handlers.onRestore(row)}>
                <ArchiveRestore />
                {t("restore.data")}
            </Button>
            <BackupRowMenu name={row.name} groups={trashActions(row, handlers, t)} />
        </>
    ), t), [handlers, readOnly, t]);

    const bulkActions = useMemo<BulkAction<TrashRow>[]>(() => readOnly ? [] : [
        {
            id: "restore",
            labels: { verb: "restore", verbPast: "restored", ...ENTRY },
            icon: ArchiveRestore,
            tone: "create",
            itemName: (row) => row.name,
            itemDetail: (row) => localizedTrashKindInfo(t)[row.kind].label,
            run: async (selected) => {
                const result = await restoreDeletedAction(selected.map((row) => row.id));
                if (!result.success) throw new Error(result.error);
                // What changed on the way, like a job that stays paused, is told apart from the count.
                const notes = result.data.restored.flatMap((entry) => entry.notes.map((note) => `${entry.name}: ${note}`));
                if (notes.length > 0) toast.warning(t("settings.someCameBackChanged"), { description: notes.join(" ") });
                return { succeeded: result.data.restored.map((entry) => entry.id), failed: failuresOf(result.data, names) };
            },
        },
        {
            id: "purge",
            labels: { verb: "delete", verbPast: "deleted", ...ENTRY },
            label: () => t("trash.forever"),
            icon: Trash2,
            variant: "destructive",
            itemName: (row) => row.name,
            itemDetail: (row) => localizedTrashKindInfo(t)[row.kind].label,
            confirm: {
                title: (selected) => t("settings.deletePermanently", { detail: selected.length === 1 ? t("settings.1Entry") : t("settings.entries", { count: selected.length }) }),
                description: () => t("settings.theySkipTheRestOfTheir"),
                confirmLabel: t("common.delete"),
            },
            run: async (selected) => {
                const result = await purgeDeletedAction(selected.map((row) => row.id));
                if (!result.success) throw new Error(result.error);
                const gone = new Set(result.data.purged);
                // A row refused with a reason, like an account whose group may do more than the viewer, says why.
                const reasons = new Map(result.data.failed.map((row) => [row.id, row.error]));
                return {
                    succeeded: result.data.purged,
                    failed: selected.filter((row) => !gone.has(row.id)).map((row) => ({ id: row.id, name: row.name, error: reasons.get(row.id) ?? t("settings.itIsNotInRecentlyDeleted") })),
                };
            },
        },
    ], [names, readOnly, t]);

    const shown = useMemo(() => (filter === "all" ? rows : rows.filter((row) => row.kind === filter)), [rows, filter]);
    const kinds = TRASH_KINDS.filter((kind) => rows.some((row) => row.kind === kind) || filter === kind);

    return (
        <PartFrame part="recently-deleted" flush>
            {rows.length === 0 ? (
                <div className="m-4 flex flex-col items-center gap-2 rounded-xl border border-dashed px-4 py-12 text-center md:m-6">
                    <ArchiveRestore className="size-6 text-muted-foreground" aria-hidden="true" />
                    <p className="text-sm font-medium">{t("settings.nothingWasDeletedLately")}</p>
                    <p className="max-w-sm text-sm text-muted-foreground">{t("settings.aDeletedKeySavedLoginConnection")}</p>
                </div>
            ) : (
                <DataTable
                    frameless
                    columns={columns}
                    data={shown}
                    searchKey="name"
                    searchPlaceholder={t("settings.searchDeletedItems")}
                    getRowId={(row) => row.id}
                    enableRowSelection={!readOnly}
                    bulkActions={bulkActions}
                    onBulkActionComplete={() => router.refresh()}
                    toolbarExtra={
                        <QuickFilter
                            value={filter}
                            onChange={setFilter}
                            aria-label={t("settings.showTheKinds")}
                            options={[
                                { value: "all", label: t("history.all"), count: rows.length },
                                ...kinds.map((kind) => ({ value: kind, label: localizedTrashKindInfo(t)[kind].plural, count: rows.filter((row) => row.kind === kind).length })),
                            ]}
                        />
                    }
                    renderRowMenu={readOnly ? undefined : (row, bulk) => (
                        <BackupContextMenu tile={<TrashTile kind={row.kind} />} title={row.name} note={localizedTrashKindInfo(t)[row.kind].label} groups={trashActions(row, handlers, t)} bulk={bulk} />
                    )}
                />
            )}
            <p className="px-4 py-4 text-xs text-muted-foreground md:px-6">
                {t("settings.onlyTheKindsYouMayChange")}
            </p>

            {conflict && (
                <RestoreAsDialog row={conflict.row} reason={conflict.reason} onRestore={(name) => restore(conflict.row, name)} onClose={() => setConflict(null)} />
            )}
            {purging && (
                <ConfirmDialog
                    open
                    onOpenChange={(open) => !open && setPurging(null)}
                    icon={Trash2}
                    destructive
                    title={t("settings.deletePermanently", { detail: purging.name })}
                    note={t("restore.undo")}
                    description={t("settings.itSkipsTheRestOfIts")}
                    confirmLabel={t("trash.forever")}
                    isPending={pending}
                    onConfirm={() => void purge(purging)}
                >
                    <DialogItemList items={[{ name: purging.name, detail: localizedTrashKindInfo(t)[purging.kind].label, icon: localizedTrashKindInfo(t)[purging.kind].icon }]} />
                </ConfirmDialog>
            )}
        </PartFrame>
    );
}
