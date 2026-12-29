"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import { Database } from "lucide-react";
import { formatBytes } from "@/lib/utils";
import { customerNote, lineGroups, type DbFilter, type DbRow, type LineGroup } from "./restore-model";
import { CustomerNote } from "./database-rows";
import { LinesView, NameChips, type Line } from "./restore-lines";
import { OutcomeTag } from "./restore-parts";

function Title({ children, meta }: { children: React.ReactNode; meta?: React.ReactNode }) {
    return (
        <span className="flex min-w-0 items-center gap-2">
            <Database className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="truncate text-sm font-semibold">{children}</span>
            {meta && <span className="truncate text-xs text-muted-foreground">{meta}</span>}
        </span>
    );
}

function bytes(rows: DbRow[], pick: (row: DbRow) => number | null): string | null {
    const known = rows.map(pick).filter((value): value is number => value !== null);
    return known.length > 0 ? formatBytes(known.reduce((sum, value) => sum + value, 0)) : null;
}

/** Which of the databases a customer holds on the shared server, like the rows of the table say. */
function heldNote(rows: DbRow[], t = english): React.ReactNode {
    const text = customerNote(rows, t);
    return text ? <CustomerNote text={text} /> : null;
}

/** One group of the lines view as a line: a bundle of many shares one thick line, a single database has a thin one. */
function lineOf(group: LineGroup, onOpen: (filter: DbFilter) => void, t = english): Line {
    const { rows } = group;
    const one = rows.length === 1 ? rows[0] : null;
    const size = bytes(rows, (row) => row.size);
    const names = rows.map((row) => row.source ?? row.target);
    const left = one ? (
        <Title meta={size ?? undefined}>{one.source}</Title>
    ) : (
        <>
            <Title meta={[group.outcome === "out" ? null : t("restore.underTheirOwnNames"), size].filter(Boolean).join(" · ")}>{rows.length} {t("common.databasesAssignmentTimeline")}</Title>
            <NameChips names={names} />
        </>
    );
    // A heavier line for a larger bundle, up to twelve pixels.
    const weight = Math.min(2.5 + rows.length, 12);

    if (group.key === "out") {
        return {
            key: group.key, tone: null, label: t("restore.staysOut"), dim: true, onOpen: () => onOpen("out"),
            left: one ? <Title meta={size ?? undefined}>{one.source}</Title> : <><Title>{rows.length} {t("restore.stayOut")}</Title><NameChips names={names} /></>,
            right: <span className="text-sm text-muted-foreground">{t("restore.notRestored")}</span>,
        };
    }
    if (group.renamed && one) {
        const overwrites = one.outcome === "overwrite";
        return {
            key: group.key, tone: overwrites ? "warning" : "success", dashed: !overwrites, label: t("restore.newName"), onOpen: () => onOpen(overwrites ? "overwrite" : "new"),
            left,
            right: (
                <span className="flex items-center justify-between gap-3">
                    <Title meta={overwrites ? t("restore.overwritesTheOneThere") : t("common.aCopyOf", { name: one.source })}>{one.target}</Title>
                    {overwrites ? <OutcomeTag tone="warning" icon="alert">{t("restore.overwritten")}</OutcomeTag> : <OutcomeTag tone="success" icon="plus">{t("restore.new")}</OutcomeTag>}
                </span>
            ),
        };
    }
    if (group.outcome === "overwrite") {
        const there = bytes(rows, (row) => row.thereSize);
        return {
            key: group.key, tone: "warning", weight, stacked: !one, label: one ? t("restore.overwritesDatabaseLines") : t("restore.overwriteTheirNamesakes", { count: rows.length }), onOpen: () => onOpen("overwrite"),
            left,
            right: (
                <>
                    <span className="flex items-center justify-between gap-3">
                        <Title meta={there ? t("restore.thereNow", { there }) : undefined}>{one ? one.target : t("restore.overwrittenDatabaseLines", { count: rows.length })}</Title>
                        <OutcomeTag tone="warning" icon="alert">{t("restore.overwritten")}</OutcomeTag>
                    </span>
                    {!one && <NameChips names={names} />}
                    {heldNote(rows, t)}
                </>
            ),
        };
    }
    const unverified = group.outcome === "unverified";
    return {
        key: group.key, tone: unverified ? "muted" : "success", dashed: true, weight: unverified ? 2.5 : weight, stacked: !one,
        label: unverified ? t("restore.unknownText") : one ? t("restore.newText") : t("restore.newDatabaseLines", { count: rows.length }), onOpen: () => onOpen("new"),
        left,
        right: (
            <>
                <span className="flex items-center justify-between gap-3">
                    <Title>{one ? one.target : t("restore.newDatabaseLines", { count: rows.length })}</Title>
                    {unverified ? <OutcomeTag tone="muted" icon="help">{t("restore.unknown")}</OutcomeTag> : <OutcomeTag tone="success" icon="plus">{t("restore.new")}</OutcomeTag>}
                </span>
                {!one && <NameChips names={names} />}
            </>
        ),
    };
}

/**
 * The databases as lines from the backup to the server. Databases that do the same under their own
 * names share one bundle, so a backup with many stays as short as one with few. A click on a
 * bundle opens its rows in the table.
 */
export function DatabaseLines({ rows, serverName, onOpen }: { rows: DbRow[]; serverName: string | null; onOpen: (filter: DbFilter) => void }) {
    const t = useTranslations();
    const lines = lineGroups(rows).map((group) => lineOf(group, onOpen, t));
    const staying = rows.filter((row) => row.outcome === "stays").length;
    if (lines.length === 0) return <p className="py-8 text-center text-sm text-muted-foreground">{t("restore.theBackupHoldsNoDatabase")}</p>;
    return <LinesView lines={lines} foot={staying > 0 ? t("restore.otherOnStayAsTheyAre", { staying, suffix: staying === 1 ? "" : "s", value: serverName ?? t("restore.theServer") }) : undefined} />;
}
