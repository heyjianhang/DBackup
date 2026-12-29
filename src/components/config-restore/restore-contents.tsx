"use client";

import { useTranslations } from "@/i18n/client";
import { Database, FileJson, KeyRound } from "lucide-react";
import { useDateFormatter } from "@/hooks/use-date-formatter";
import type { RestorePreview } from "@/lib/types/config-backup";

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
    return (
        <div className="min-w-0 bg-card px-4 py-3">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="mt-1 text-xl font-semibold tracking-tight tabular-nums">{value}</p>
            <p className="mt-0.5 truncate text-xs text-muted-foreground" title={note}>{note}</p>
        </div>
    );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div className="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:gap-4">
            <dt className="w-28 shrink-0 text-muted-foreground">{label}</dt>
            <dd className="min-w-0">{children}</dd>
        </div>
    );
}

/**
 * What a checked configuration backup holds, before its Restore: the file, its numbers and what
 * the restore does with them. The same in Settings, on the Backups page and on the sign-up page.
 */
export function RestoreContents({ preview, fileName }: { preview: RestorePreview; fileName: string }) {
    const t = useTranslations();
    const { formatDate } = useDateFormatter();
    const database = preview.kind === "database";
    const made = [preview.createdAt ? formatDate(preview.createdAt, "Pp") : null, preview.version ? t("configrestore.byDBackupV", { version: preview.version }) : null].filter(Boolean).join(" ");
    const count = (value: number) => value.toLocaleString("en-US");

    return (
        <div className="space-y-4">
            <div className="flex min-w-0 items-center gap-3 rounded-lg border px-3 py-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-muted/50" aria-hidden="true">
                    {database ? <Database className="size-4 text-muted-foreground" /> : <FileJson className="size-4 text-muted-foreground" />}
                </span>
                <div className="min-w-0">
                    <p className="truncate text-sm font-medium" title={fileName}>{fileName}</p>
                    <p className="text-xs text-muted-foreground">{database ? t("common.aCopyOfTheWholeDatabase") : t("configrestore.aConfigurationFileOfAnOlder")}</p>
                </div>
            </div>

            <div>
                <p className="mb-2 text-sm font-medium">{t("configrestore.whatItHolds")}</p>
                <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-5">
                    <Stat label={t("nav.connections")} value={count(preview.counts.connections)} note={t("configrestore.databasesDestinationsChannels")} />
                    <Stat label={t("nav.jobs")} value={count(preview.counts.jobs)} note={t("configrestore.withTheirDestinations")} />
                    <Stat label={t("nav.templates")} value={database ? count(preview.counts.templates) : "-"} note={database ? t("configrestore.ofAllFiveKinds") : t("configrestore.notInThisFile")} />
                    <Stat label={t("common.users")} value={count(preview.counts.users)} note={t("configrestore.withTheirGroups")} />
                    <Stat label={t("nav.history")} value={count(preview.counts.runs)} note={preview.counts.runs > 0 ? t("common.runs") : t("configrestore.leftOut")} />
                </div>
            </div>

            <dl className="divide-y text-sm">
                {made && <Fact label={t("common.made")}>{made}{database && t("configrestore.theRestartBringsAnOlderCopy")}</Fact>}
                {database ? (
                    <>
                        <Fact label={t("configrestore.afterwards")}>{t("configrestore.everyoneSignsInAgainWithAn")}</Fact>
                        <Fact label={t("configrestore.kept")}>{t("configrestore.theDatabaseOfNowStaysBeside")}</Fact>
                    </>
                ) : (
                    <>
                        <Fact label={t("configrestore.notInIt")}>{t("configrestore.templatesTheFoldersOfFileJobs")}</Fact>
                        <Fact label={t("configrestore.afterwards")}>{t("configrestore.whatExistsOnlyHereStaysNothing")}</Fact>
                    </>
                )}
            </dl>

            {preview.otherKeys && (
                <p className="flex gap-2.5 rounded-lg border bg-muted/40 px-3 py-2.5 text-xs text-muted-foreground">
                    <KeyRound className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                    {t("configrestore.itComesFromADBackupWith")}
                </p>
            )}
        </div>
    );
}
