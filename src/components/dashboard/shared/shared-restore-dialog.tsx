"use client";

import { useTranslations } from "@/i18n/client";
import { Archive, Check, Lock, RotateCcw, TriangleAlert } from "lucide-react";
import { AdapterIcon } from "@/components/adapter/adapter-icon";
import { kindNames } from "@/components/adapter/connection-columns";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useDateFormatter } from "@/hooks/use-date-formatter";
import { cn, formatBytes } from "@/lib/utils";
import type { SharedDatabase } from "@/services/tenant/shared-databases";
import { madeAt, madeAtText, othersOnServer, type SharedRow } from "./shared-model";

interface SharedRestoreDialogProps {
    row: SharedRow;
    /** Every database shared with the tenant, for the ones the restore leaves alone. */
    databases: SharedDatabase[];
    pending: boolean;
    onClose: () => void;
    onConfirm: () => void;
    /** The line under the backup, like which one was picked where the dialog opened. A neutral one when left out. */
    backupNote?: string;
}

function Part({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <section className="min-w-0 space-y-2">
            <h3 className="text-sm font-semibold">{title}</h3>
            {children}
        </section>
    );
}

function Change({ icon: Icon, tone, title, line }: { icon: typeof Check; tone?: "warning"; title: string; line: string }) {
    return (
        <li className={cn("flex min-w-0 items-start gap-3 px-3 py-2.5", tone === "warning" && "bg-warning/5")}>
            <Icon className={cn("mt-0.5 size-4 shrink-0", tone === "warning" ? "text-warning" : "text-muted-foreground")} aria-hidden="true" />
            <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{title}</span>
                <span className="block text-xs text-muted-foreground">{line}</span>
            </span>
        </li>
    );
}

/**
 * Asks before a shared backup goes back into its database, in the amber of a warning. The backup
 * is picked where the dialog opened, a row of the Backups page or the newest of a database, so
 * there is no date to pick, and the target is fixed: a shared database restores only into itself.
 * It says what is overwritten and what stays as it is.
 */
export function SharedRestoreDialog({ row, databases, pending, onClose, onConfirm, backupNote }: SharedRestoreDialogProps) {
    const t = useTranslations();
    const { formatDate } = useDateFormatter();
    const { database } = row;
    const when = formatDate(row.createdAt, "Pp");
    const kind = kindNames.get(database.adapterId) ?? database.adapterId;
    const facts = [row.dump ? formatBytes(row.dump.stored) : null, row.verification?.passed ? "verified" : row.verification ? t("shared.checkFailed") : null].filter(Boolean).join(" · ");
    const others = othersOnServer(databases, row);
    const made = madeAt(row);
    const name = database.databaseName;
    const note = backupNote ?? (made ? t("shared.thisBackupWasBeforeTheDatabase", { madeAtText: madeAtText(made, name, t) }) : null);

    return (
        <ConfirmDialog
            open
            onOpenChange={(open) => !open && onClose()}
            tone="warning"
            icon={RotateCcw}
            title={t("common.restore", { name })}
            note={t("shared.fromTheBackupOf", { when })}
            confirmLabel={t("common.restore", { name })}
            isPending={pending}
            onConfirm={onConfirm}
            className="sm:max-w-xl"
        >
            <Part title={t("backup.result")}>
                <div className="flex min-w-0 items-center gap-3 rounded-lg border border-tone/40 bg-tone/5 px-3 py-2.5">
                    <Archive className="size-4 shrink-0 text-tone" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium tabular-nums">{when}</span>
                    {facts && <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{facts}</span>}
                </div>
                {note && <p className="text-xs text-muted-foreground">{note}</p>}
            </Part>

            <Part title={t("shared.restoresInto")}>
                <div className="flex min-w-0 items-center gap-3 rounded-lg border bg-muted/40 px-3 py-2.5">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-card" aria-hidden="true">
                        <AdapterIcon adapterId={database.adapterId} className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{name}</span>
                        <span className="block truncate text-xs text-muted-foreground">{t("common.on")} {database.serverName} · {kind} {t("common.providedBySharedServerDetails")} {database.providerName}</span>
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-md border bg-card px-1.5 py-0.5 text-xs font-medium text-muted-foreground">
                        <Lock className="size-3" aria-hidden="true" />
                        {t("shared.fixed")}
                    </span>
                </div>
                <p className="text-xs text-muted-foreground">
                    {t("shared.aSharedDatabaseRestoresOnlyInto")}
                </p>
            </Part>

            <Part title={t("shared.whatChanges")}>
                <ul className="divide-y rounded-lg border">
                    <Change icon={TriangleAlert} tone="warning" title={t("restore.dbSentence", { target: name })} line={t("shared.whatWasWrittenToItAfter", { when })} />
                    {others.map((other) => (
                        <Change key={other.databaseName} icon={Check} title={t("shared.staysAsItIs", { databaseName: other.databaseName })} line={t("shared.yourOtherDatabaseOnThisServer")} />
                    ))}
                    <Change icon={Check} title={t("shared.everyOtherDatabaseOfStaysAs", { serverName: database.serverName })} line={t("shared.thoseOfAndOfItsOther", { providerName: database.providerName })} />
                </ul>
            </Part>

            <p className="text-xs text-muted-foreground">{t("shared.itRunsInTheQueueOf")} {database.providerName} {t("shared.andShowsInYourHistory")}</p>
        </ConfirmDialog>
    );
}
