"use client";

import { useTranslations } from "@/i18n/client";
import { Pencil, Star } from "lucide-react";
import { DetailStats, FactList, Section } from "@/components/adapter/connection-details-sections";
import type { BackupActionGroup } from "@/components/dashboard/storage/explorer/backup-actions";
import { Button } from "@/components/ui/button";
import { DateDisplay } from "@/components/utils/date-display";
import { findExcludeGroup, resolveExcludePatterns, type ExcludeGroup } from "@/lib/exclude-groups";
import { cn } from "@/lib/utils";
import type { ExcludeRow, TemplateJob } from "@/services/templates/templates-types";
import { ConnectionRowTile, UseList } from "./template-cells";
import { count, jobHref } from "./template-format";
import { TemplateSheet, TemplateSheetBody, TemplateSheetHead } from "./template-sheet";

function Chips({ patterns, off = [] }: { patterns: string[]; off?: string[] }) {
    return (
        <div className="flex flex-wrap gap-1">
            {patterns.map((pattern) => (
                <span key={pattern} className={cn("rounded-md border px-1.5 py-0.5 font-mono text-xs", off.includes(pattern) && "text-muted-foreground line-through opacity-60")}>
                    {pattern}
                </span>
            ))}
        </div>
    );
}

/** The groups a preset follows, each with the patterns it leaves out struck through, and its own patterns. */
function WhatItSkips({ row }: { row: ExcludeRow }) {
    const t = useTranslations();
    const groups = row.groups.map((id) => findExcludeGroup(id)).filter((group): group is ExcludeGroup => group !== undefined);
    if (groups.length === 0 && row.patterns.length === 0) return <p className="text-sm text-muted-foreground">{t("templates.itSkipsNothingYet")}</p>;
    return (
        <ul className="divide-y rounded-lg border">
            {groups.map((group) => (
                <li key={group.id} className="space-y-2 px-3 py-2.5">
                    <p className="text-sm">
                        <span className="font-medium">{group.label}</span>
                        <span className="text-xs text-muted-foreground"> {t("templates.aGroupOfDBackupFollowsIts")}</span>
                    </p>
                    <Chips patterns={group.patterns} off={row.excludedGroupPatterns} />
                </li>
            ))}
            {row.patterns.length > 0 && (
                <li className="space-y-2 px-3 py-2.5">
                    <p className="text-sm font-medium">{t("common.itsOwnPatterns")}</p>
                    <Chips patterns={row.patterns} />
                </li>
            )}
        </ul>
    );
}

interface ExcludeDetailsProps {
    open: boolean;
    /** Stays set while the panel slides out. */
    row: ExcludeRow | null;
    jobs: Map<string, TemplateJob>;
    onClose: () => void;
    onEdit?: (row: ExcludeRow) => void;
    onDefault?: (row: ExcludeRow) => void;
    groups: BackupActionGroup[];
}

/** Everything about one exclude preset in a panel from the right: what it skips and which folders use it. */
export function ExcludeDetails({ open, row, onClose, ...rest }: ExcludeDetailsProps) {
    return (
        <TemplateSheet open={open && row !== null} onClose={onClose}>
            {row && <Content row={row} {...rest} />}
        </TemplateSheet>
    );
}

function Content({ row, jobs, onEdit, onDefault, groups }: Omit<ExcludeDetailsProps, "open" | "row" | "onClose"> & { row: ExcludeRow }) {
    const t = useTranslations();
    const patterns = resolveExcludePatterns(row);
    const jobCount = new Set(row.folders.map((folder) => folder.jobId)).size;
    const leftOut = row.excludedGroupPatterns.filter((pattern) => row.groups.some((id) => findExcludeGroup(id)?.patterns.includes(pattern))).length;

    return (
        <>
            <TemplateSheetHead
                kind="exclude"
                name={row.name}
                description={[row.description, row.isDefault && t("templates.defaultForNewFolders"), row.isSystem && t("common.builtIn")].filter(Boolean).join(" · ") || count(patterns.length, "pattern", undefined, t)}
                groups={groups}
                buttons={
                    <>
                        {onEdit && (
                            <Button variant="outline" size="sm" onClick={() => onEdit(row)}>
                                <Pencil />
                                {t("common.edit")}
                            </Button>
                        )}
                        {onDefault && !row.isDefault && (
                            <Button variant="outline" size="sm" onClick={() => onDefault(row)}>
                                <Star />
                                {t("templates.defaultForNewFolders")}
                            </Button>
                        )}
                    </>
                }
            />
            <TemplateSheetBody>
                <DetailStats
                    stats={[
                        { label: t("templates.patterns"), value: patterns.length.toLocaleString(), extra: t("templates.fromAndOwn", { count: count(row.groups.length, "group", undefined, t), count2: row.patterns.length }) },
                        { label: t("jobs.folders"), value: row.folders.length.toLocaleString(), extra: t("common.ofConnectionStrip", { count: count(jobCount, "job", undefined, t) }) },
                        { label: t("common.leftOut"), value: leftOut.toLocaleString(), extra: leftOut === 1 ? t("templates.patternOfAGroup") : t("templates.patternsOfItsGroups") },
                    ]}
                />

                <Section title={t("common.whatItSkips")} aside={count(patterns.length, "pattern", undefined, t)}>
                    <WhatItSkips row={row} />
                </Section>

                <Section title={row.folders.length > 0 ? t("common.usedBy", { value: count(row.folders.length, "folder", undefined, t) }) : t("common.usedByConnectionColumns")} aside={row.folders.length > 0 ? t("templates.aChangeReachesTheirNextRun") : undefined}>
                    {row.folders.length === 0 ? (
                        <p className="text-sm text-muted-foreground">{row.isDefault ? t("templates.noFolderUsesItYetNew") : t("templates.noFolderUsesItYet")}</p>
                    ) : (
                        <UseList
                            entries={row.folders.map((folder) => ({
                                key: folder.id,
                                href: jobHref(folder.jobId),
                                tile: <ConnectionRowTile adapterId={folder.adapterId} />,
                                name: folder.path,
                                detail: t("templates.folderOfAt", { value: jobs.get(folder.jobId)?.name ?? t("templates.aJob"), connectionName: folder.connectionName }),
                            }))}
                        />
                    )}
                </Section>

                <Section title={t("common.details")}>
                    <FactList
                        facts={[
                            { label: t("common.default"), value: row.isDefault ? t("templates.newFoldersStartWithItExcludeDetails") : "No" },
                            { label: t("common.builtIn"), value: row.isSystem ? t("templates.yesItCanBeEditedBut") : "No" },
                            { label: t("common.changedGroupColumns"), value: <DateDisplay date={row.updatedAt} format="P" /> },
                            { label: t("common.createdExcludeColumns"), value: <DateDisplay date={row.createdAt} format="P" /> },
                        ]}
                    />
                </Section>
            </TemplateSheetBody>
        </>
    );
}
