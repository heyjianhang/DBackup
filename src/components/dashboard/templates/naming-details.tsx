"use client";

import { useTranslations } from "@/i18n/client";
import { Pencil, Star, TriangleAlert } from "lucide-react";
import { DetailStats, FactList, Section } from "@/components/adapter/connection-details-sections";
import { describeSchedule } from "@/components/dashboard/jobs/job-schedule";
import type { BackupActionGroup } from "@/components/dashboard/storage/explorer/backup-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DateDisplay } from "@/components/utils/date-display";
import { patternUsesChain } from "@/lib/templates/naming-template-engine";
import type { NamingRow, TemplateJob } from "@/services/templates/templates-types";
import { clashingJobs, nextFileOf, sampleFileOf, TokenPattern } from "./naming-cells";
import { jobsOf } from "./naming-columns";
import { JobRowTile, UseList } from "./template-cells";
import { count, jobHref, listed } from "./template-format";
import { TemplateSheet, TemplateSheetBody, TemplateSheetHead } from "./template-sheet";

interface NamingDetailsProps {
    open: boolean;
    /** Stays set while the panel slides out. */
    row: NamingRow | null;
    jobs: Map<string, TemplateJob>;
    timezone: string;
    onClose: () => void;
    onEdit?: (row: NamingRow) => void;
    onDefault?: (row: NamingRow) => void;
    groups: BackupActionGroup[];
}

/** Everything about one file name template in a panel from the right: its pattern and the next files of its jobs. */
export function NamingDetails({ open, row, onClose, ...rest }: NamingDetailsProps) {
    return (
        <TemplateSheet open={open && row !== null} onClose={onClose}>
            {row && <Content row={row} {...rest} />}
        </TemplateSheet>
    );
}

function Content({ row, jobs, timezone, onEdit, onDefault, groups }: Omit<NamingDetailsProps, "open" | "row" | "onClose"> & { row: NamingRow }) {
    const t = useTranslations();
    const users = jobsOf(row, jobs);
    const picked = row.uses.filter((use) => use.how === "picked").length;
    const clashes = clashingJobs(row, jobs, timezone);
    const shown = users.slice(0, 5);

    return (
        <>
            <TemplateSheetHead
                kind="naming"
                name={row.name}
                description={[row.isDefault && t("common.defaultTemplate"), row.isSystem && t("common.builtIn"), row.description].filter(Boolean).join(" · ") || t("common.fileNames")}
                groups={groups}
                buttons={
                    <>
                        {onEdit && !row.isSystem && (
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
                        { label: t("nav.jobs"), value: users.length.toLocaleString(), extra: users.length === 0 ? t("templates.noneUsesItYet") : t("templates.pickedByDefault", { picked, value: users.length - picked }) },
                        { label: t("common.default"), value: row.isDefault ? "Yes" : "No", extra: row.isDefault ? t("templates.forJobsWithoutTheirOwn") : t("templates.onlyWhereItIsPicked") },
                        {
                            label: t("templates.namesRepeat"),
                            value: clashes.length.toLocaleString(),
                            className: clashes.length > 0 ? "text-warning" : undefined,
                            extra: clashes.length > 0 ? t("templates.runsReplaceEachOther") : t("templates.everyRunGetsItsOwn"),
                        },
                    ]}
                />

                <Section title={t("common.pattern")} aside={t("templates.timesIn", { timezone })}>
                    <div className="rounded-lg border bg-muted/30 p-3">
                        <TokenPattern pattern={row.pattern} className="text-sm" />
                    </div>
                    {patternUsesChain(row.pattern) && (
                        <p className="text-xs text-muted-foreground">{"{chain}"} {t("templates.staysEmptyForAFullBackup")}</p>
                    )}
                </Section>

                <Section title={users.length > 0 ? t("templates.theNextFilesOfItsJobs") : t("templates.aFileItNames")}>
                    <ul className="divide-y rounded-lg border">
                        {users.length === 0 ? (
                            <li className="px-3 py-2">
                                <p className="truncate font-mono text-xs">{sampleFileOf(row.pattern, timezone)}</p>
                                <p className="text-xs text-muted-foreground">{t("templates.forAJobCalledShopNightlyNamingDetails")}</p>
                            </li>
                        ) : (
                            shown.map((job) => (
                                <li key={job.id} className="flex min-w-0 items-center gap-3 px-3 py-2">
                                    <JobRowTile job={job} />
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate font-mono text-xs">{nextFileOf(row.pattern, job, timezone)}</p>
                                        <p className="truncate text-xs text-muted-foreground">{job.name}</p>
                                    </div>
                                </li>
                            ))
                        )}
                        {users.length > shown.length && <li className="px-3 py-2 text-xs text-muted-foreground">{t("common.andDatabaseTimelineParts")} {count(users.length - shown.length, "more job", undefined, t)}</li>}
                    </ul>
                    {clashes.length > 0 && (
                        <div role="status" className="flex gap-2.5 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs">
                            <TriangleAlert className="mt-px size-4 shrink-0 text-warning" aria-hidden="true" />
                            <span>
                                {t("templates.patternCollision", { names: listed(clashes.map((job) => job.name), t), suffix: clashes.length === 1 ? "s" : "" })}
                            </span>
                        </div>
                    )}
                </Section>

                <Section title={users.length > 0 ? t("common.usedBy", { value: count(users.length, "job", undefined, t) }) : t("common.usedByConnectionColumns")} aside={users.length > 0 ? t("templates.aChangeNamesTheirNextFiles") : undefined}>
                    {users.length === 0 ? (
                        <p className="text-sm text-muted-foreground">{row.isDefault ? t("templates.everyJobHasATemplateOf") : t("templates.noJobNamesItsFilesWith")}</p>
                    ) : (
                        <UseList
                            entries={users.map((job) => ({
                                key: job.id,
                                href: jobHref(job.id),
                                tile: <JobRowTile job={job} />,
                                name: job.name,
                                detail: job.enabled ? describeSchedule(job.schedule, t).text : t("run.paused"),
                                aside: <Badge variant="outline" className="font-normal">{row.uses.find((use) => use.jobId === job.id)?.how === "picked" ? t("common.pickedNamingDetails") : t("common.default")}</Badge>,
                            }))}
                        />
                    )}
                </Section>

                <Section title={t("common.details")}>
                    <FactList
                        facts={[
                            { label: t("common.builtIn"), value: row.isSystem ? t("templates.yesItCannotBeChanged") : "No" },
                            { label: t("common.changedGroupColumns"), value: <DateDisplay date={row.updatedAt} format="P" /> },
                            { label: t("common.createdExcludeColumns"), value: <DateDisplay date={row.createdAt} format="P" /> },
                        ]}
                    />
                </Section>
            </TemplateSheetBody>
        </>
    );
}
