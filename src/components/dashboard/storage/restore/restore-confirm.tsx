"use client";

import { useTranslations } from "@/i18n/client";
import { english, localized } from "@/i18n/translate";
import { useEffect, useState } from "react";
import { Database, FolderOpen, RotateCcw } from "lucide-react";
import type { AdapterOption } from "@/components/dashboard/jobs/job-form-schema";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog, DialogItemList, type DialogListItem } from "@/components/ui/confirm-dialog";
import { Label } from "@/components/ui/label";
import { formatBytes } from "@/lib/utils";
import { customerNames, customerOverwrites, folderOutcome, plural, restoreLabel, type FolderOutcome, type DbRow, type FolderChoice } from "./restore-model";

const localizedFolderDetail = localized((t) => ({ replaces: t("restore.sameName"), emptied: t("restore.clear"), empty: t("restore.empty"), unverified: t("restore.unknownText"), checking: t("restore.notCheckedYet") } as const));

/** Keep unknown targets explicit even when some known overwrites are also listed. */
export function restoreSummary(databases: DbRow[], folders: FolderOutcome[], dump: { name: string } | null, t = english): string {
    const overwritten = databases.filter((row) => row.outcome === "overwrite").length;
    const replaces = folders.filter((outcome) => outcome === "replaces").length;
    const emptied = folders.filter((outcome) => outcome === "emptied").length;
    const unknown = databases.some((row) => row.outcome === "unverified")
        || folders.some((outcome) => outcome === "unverified" || outcome === "checking" || outcome === "incomplete")
        || !!dump?.name;

    const parts = [
        overwritten && t("restore.overwrites", { targets: plural(overwritten, "database", t) }),
        dump && !dump.name && t("restore.overwritesTheOriginalDatabase"),
        replaces && t("restore.replaces", { targets: plural(replaces, "folder", t) }),
        emptied && t("restore.empties", { targets: plural(emptied, "volume", t) }),
    ].filter(Boolean);
    if (unknown) parts.push(t("restore.notChecked"));
    if (!parts.length) return t("restore.safe");
    return t("restore.irreversible", { actions: parts.join(t.locale === "zh-CN" ? "，" : ", ") });
}

interface RestoreConfirmProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    rows: DbRow[];
    /** The name an older backup of one dump goes into, empty for its original database. */
    singleDump: { name: string } | null;
    folders: FolderChoice[];
    targets: AdapterOption[];
    serverName: string | null;
    shapeOf: (configId: string) => { flat: boolean };
    label: string;
    pending: boolean;
    /** Starts the restore, with whether it overwrites databases customers hold, which the request has to confirm. */
    onConfirm: (overwriteCustomerDatabases: boolean) => void;
}

/**
 * Asks before a restore starts, in amber like every warning, and says what it does: each database
 * with the name it gets and whether it overwrites one, and each folder with where it goes. A database
 * a customer holds now on a shared server is marked, and the restore starts only once a tick confirms
 * overwriting those.
 */
export function RestoreConfirm({ open, onOpenChange, rows, singleDump, folders, targets, serverName, shapeOf, label, pending, onConfirm }: RestoreConfirmProps) {
    const t = useTranslations();
    const [overwriteCustomers, setOverwriteCustomers] = useState(false);
    // Asked again every time the dialog opens.
    useEffect(() => {
        if (open) setOverwriteCustomers(false);
    }, [open]);
    const databases = rows.filter((row) => row.picked && row.source !== null);
    const held = customerOverwrites(rows);
    const customers = customerNames(held);
    const picked = folders.filter((folder) => folder.selected);
    const outcomes = picked.map((folder) => folderOutcome(folder, shapeOf(folder.targetConfigId).flat));
    const volumes = picked.filter((folder) => shapeOf(folder.targetConfigId).flat).length;

    const items: DialogListItem[] = [
        ...databases.map<DialogListItem>((row) => ({
            name: row.source === row.target ? `${row.source}` : t("restore.rename", { source: row.source, target: row.target }),
            detail: row.outcome === "overwrite" ? t("restore.overwritesRestoreConfirm", { detail: row.thereSize !== null ? ` ${formatBytes(row.thereSize)}` : "" }) : row.outcome === "unverified" ? t("restore.unknownText") : t("restore.newText"),
            detailTone: row.outcome === "overwrite" ? "warning" : "muted",
            ...(row.customer !== undefined ? { description: row.customer ? t("restore.holdsIt", { customer: row.customer }) : t("restore.aCustomerHoldsIt") } : {}),
            icon: Database,
        })),
        ...(singleDump ? [{ name: singleDump.name ? t("restore.theDumpAs", { name: singleDump.name }) : t("restore.theDumpIntoItsOriginalDatabase"), detail: singleDump.name ? "" : t("restore.overwrittenRestoreConfirm"), detailTone: "warning" as const, icon: Database }] : []),
        ...picked.map<DialogListItem>((folder) => {
            const outcome = folderOutcome(folder, shapeOf(folder.targetConfigId).flat);
            const target = targets.find((entry) => entry.id === folder.targetConfigId)?.name ?? t("job.directory");
            return {
                name: t("restore.path", { folder: folder.label, target, path: folder.targetPath }),
                detail: outcome in localizedFolderDetail(t) ? localizedFolderDetail(t)[outcome as keyof ReturnType<typeof localizedFolderDetail>] : "",
                detailTone: outcome === "replaces" || outcome === "emptied" ? "warning" : "muted",
                icon: FolderOpen,
            };
        }),
    ];

    const note = restoreSummary(databases, outcomes, singleDump, t);
    const title = (databases.length > 0 || singleDump) && serverName
        ? t("restore.title", { server: serverName })
        : restoreLabel(0, picked.length - volumes, volumes, t) + (t.locale === "zh-CN" ? "？" : "?");

    return (
        <ConfirmDialog
            open={open}
            onOpenChange={onOpenChange}
            title={title}
            note={note}
            tone="warning"
            icon={RotateCcw}
            confirmLabel={label}
            isPending={pending}
            disabled={held.length > 0 && !overwriteCustomers}
            onConfirm={() => onConfirm(held.length > 0 && overwriteCustomers)}
        >
            <DialogItemList items={items} />
            {held.length > 0 && (
                <div className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/10 p-3">
                    <Checkbox id="restore-overwrite-customers" checked={overwriteCustomers} onCheckedChange={(on) => setOverwriteCustomers(on === true)} className="mt-0.5" />
                    <Label htmlFor="restore-overwrite-customers" className="block text-sm leading-snug font-normal">
                        {t("restore.confirmCustomers", { databases: plural(held.length, "database", t), customers: customers.length > 0 ? customers.join(", ") : held.length === 1 ? t("restore.aCustomer") : t("restore.customers") })}
                        <span className="mt-0.5 block text-xs text-muted-foreground">{held.length === 1 ? t("restore.itIsGivenToACustomer") : t("restore.theyAreGivenToCustomersWho")} {t("restore.theirHistoryShowsNothingOfIt")}</span>
                    </Label>
                </div>
            )}
            <p className="text-xs text-muted-foreground">{t("restore.background")}</p>
        </ConfirmDialog>
    );
}
