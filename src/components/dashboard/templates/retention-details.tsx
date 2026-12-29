"use client";

import { useTranslations } from "@/i18n/client";
import { Pencil, Star } from "lucide-react";
import { DetailStats, FactList, Section } from "@/components/adapter/connection-details-sections";
import type { BackupActionGroup } from "@/components/dashboard/storage/explorer/backup-actions";
import { localizedRetentionModes, localizedRetentionTiers } from "@/components/templates/retention-words";
import { useRetentionTargets } from "@/components/templates/use-retention-targets";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DateDisplay } from "@/components/utils/date-display";
import type { RetentionConfiguration } from "@/lib/core/retention";
import { cn } from "@/lib/utils";
import { mostKept } from "@/services/templates/retention-preview";
import type { RetentionRow } from "@/services/templates/templates-types";
import { ConnectionRowTile, UseList } from "./template-cells";
import { count, destinationHref, jobHref } from "./template-format";
import { TemplateSheet, TemplateSheetBody, TemplateSheetHead } from "./template-sheet";

const COLUMNS = ["", "sm:grid-cols-1", "sm:grid-cols-2", "sm:grid-cols-3", "sm:grid-cols-4", "sm:grid-cols-5"];

/** What a policy keeps: a cell per tier of a smart one, a sentence for the others. */
function WhatItKeeps({ config }: { config: RetentionConfiguration }) {
    const t = useTranslations();
    if (config.mode === "SIMPLE") {
        return <p className="text-sm">{t("templates.keepNewestCount", { count: config.simple?.keepCount ?? 0 })}</p>;
    }
    const smart = config.mode === "SMART" ? config.smart : undefined;
    const tiers = smart ? localizedRetentionTiers(t).filter((tier) => (smart[tier.key] ?? 0) > 0) : [];
    if (!smart || tiers.length === 0) return <p className="text-sm">{t("templates.everyBackupSoTheStorageGrows")}</p>;
    return (
        <div className="space-y-2">
            <div className={cn("grid grid-cols-2 gap-2", COLUMNS[tiers.length])}>
                {tiers.map((tier) => (
                    <div key={tier.key} className="min-w-0 rounded-lg border bg-muted/30 px-3 py-2.5">
                        <p className="text-xs text-muted-foreground">{tier.label}</p>
                        <p className="mt-0.5 text-lg font-semibold tabular-nums">{smart[tier.key]}</p>
                        <p className="text-xs text-muted-foreground">{t("templates.theNewestOfEach")} {tier.unit}</p>
                    </div>
                ))}
            </div>
            <p className="text-xs text-muted-foreground">{t("templates.theTiersAddUpEachKeeps")}</p>
        </div>
    );
}

interface RetentionDetailsProps {
    open: boolean;
    /** Stays set while the panel slides out. */
    row: RetentionRow | null;
    jobNames: Map<string, string>;
    onClose: () => void;
    onEdit?: (row: RetentionRow) => void;
    onDefault?: (row: RetentionRow) => void;
    groups: BackupActionGroup[];
}

/** Everything about one retention policy in a panel from the right: what it keeps and where. */
export function RetentionDetails({ open, row, onClose, ...rest }: RetentionDetailsProps) {
    return (
        <TemplateSheet open={open && row !== null} onClose={onClose}>
            {row && <Content row={row} {...rest} />}
        </TemplateSheet>
    );
}

function Content({ row, jobNames, onEdit, onDefault, groups }: Omit<RetentionDetailsProps, "open" | "row" | "onClose"> & { row: RetentionRow }) {
    const t = useTranslations();
    // What the destinations hold now, which only the listings know. It fills in when they answer.
    const { targets } = useRetentionTargets(row.uses.length > 0 ? { policyId: row.id } : null);
    const holds = targets ? targets.targets.reduce((sum, target) => sum + target.backups.length, 0) : null;
    const most = mostKept(row.config);
    const picked = row.uses.filter((use) => use.how === "picked").length;
    const follow = row.uses.length - picked;
    const jobs = new Set(row.uses.map((use) => use.jobId)).size;

    return (
        <>
            <TemplateSheetHead
                kind="retention"
                name={row.name}
                description={[localizedRetentionModes(t)[row.config.mode], row.isDefault && t("common.defaultPolicy"), row.isSystem && t("common.builtIn")].filter(Boolean).join(" · ")}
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
                                {t("templates.makeDefault")}
                            </Button>
                        )}
                    </>
                }
            />
            <TemplateSheetBody>
                <DetailStats
                    stats={[
                        { label: t("templates.keepsAtMost"), value: most === null ? "All" : most.toLocaleString(), extra: most === null ? t("templates.neverRemovesABackup") : t("templates.backupsADestination") },
                        { label: t("jobs.destinations"), value: row.uses.length.toLocaleString(), extra: t("common.inServerPageHead", { count: count(jobs, "job", undefined, t) }) },
                        { label: t("common.default"), value: row.isDefault ? "Yes" : "No", extra: row.isDefault ? t("templates.followIt", { follow: follow.toLocaleString() }) : t("templates.onlyWhereItIsPicked") },
                        { label: t("templates.holdsNow"), value: holds === null ? "-" : holds.toLocaleString(), extra: row.uses.length > 0 ? t("templates.backupsAtThem") : t("templates.noDestinationYet") },
                    ]}
                />

                <Section title={t("common.whatItKeeps")} aside={t("common.atEveryDestination")}>
                    <WhatItKeeps config={row.config} />
                </Section>

                <Section
                    title={row.uses.length > 0 ? t("common.usedBy", { value: count(row.uses.length, "destination", undefined, t) }) : t("common.usedByConnectionColumns")}
                    aside={row.uses.length > 0 ? [picked > 0 && t("common.pickedVolumePickerDialog", { count: picked }), follow > 0 && t("templates.followTheDefault", { follow })].filter(Boolean).join(", ") : undefined}
                >
                    {row.uses.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                            {row.isDefault ? t("templates.everyDestinationHasAPolicyOf") : t("templates.noDestinationKeepsItsBackupsBy")}
                        </p>
                    ) : (
                        <UseList
                            entries={row.uses.map((use) => ({
                                key: `${use.jobId}-${use.destinationId}`,
                                href: jobHref(use.jobId),
                                tile: <ConnectionRowTile adapterId={use.adapterId} />,
                                name: t("common.ofSharedServerActions", { backups: use.destinationName, namesFor: jobNames.get(use.jobId) ?? t("templates.aJob") }),
                                detail: use.how === "picked" ? t("templates.pickedInTheJob") : t("templates.noPolicyOfItsOwnFollows"),
                                aside: <Badge variant="outline" className="font-normal">{use.how === "picked" ? t("common.pickedNamingDetails") : t("common.default")}</Badge>,
                            }))}
                        />
                    )}
                </Section>

                {row.prefills.length > 0 && (
                    <Section title={t("templates.startsNewJobs")} aside={count(row.prefills.length, "connection", undefined, t)}>
                        <UseList
                            entries={row.prefills.map((connection) => ({
                                key: connection.id,
                                href: destinationHref(connection.id),
                                tile: <ConnectionRowTile adapterId={connection.adapterId} />,
                                name: connection.name,
                                detail: t("templates.aNewJobStartsThisDestination"),
                            }))}
                        />
                    </Section>
                )}

                <Section title={t("common.details")}>
                    <FactList
                        facts={[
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
