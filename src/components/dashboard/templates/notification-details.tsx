"use client";

import { useTranslations } from "@/i18n/client";
import { Pencil, Star } from "lucide-react";
import { DetailStats, FactList, Section } from "@/components/adapter/connection-details-sections";
import { describeSchedule } from "@/components/dashboard/jobs/job-schedule";
import { NotificationOverview } from "@/components/dashboard/jobs/notification-overview";
import type { BackupActionGroup } from "@/components/dashboard/storage/explorer/backup-actions";
import { listenersOf } from "@/components/templates/notification-model";
import { Button } from "@/components/ui/button";
import { DateDisplay } from "@/components/utils/date-display";
import type { NotificationRow, TemplateJob } from "@/services/templates/templates-types";
import { sendersOf } from "./notification-columns";
import { JobRowTile, UseList } from "./template-cells";
import { count, jobHref, listed } from "./template-format";
import { TemplateSheet, TemplateSheetBody, TemplateSheetHead } from "./template-sheet";

interface NotificationDetailsProps {
    open: boolean;
    /** Stays set while the panel slides out. */
    row: NotificationRow | null;
    jobs: Map<string, TemplateJob>;
    onClose: () => void;
    onEdit?: (row: NotificationRow) => void;
    onDefault?: (row: NotificationRow) => void;
    groups: BackupActionGroup[];
}

/** Everything about one notification template in a panel from the right: who hears about which run, and its jobs. */
export function NotificationDetails({ open, row, onClose, ...rest }: NotificationDetailsProps) {
    return (
        <TemplateSheet open={open && row !== null} onClose={onClose}>
            {row && <Content row={row} {...rest} />}
        </TemplateSheet>
    );
}

function Content({ row, jobs, onEdit, onDefault, groups }: Omit<NotificationDetailsProps, "open" | "row" | "onClose"> & { row: NotificationRow }) {
    const t = useTranslations();
    const senders = sendersOf(row, jobs);
    const listeners = listenersOf([row], [], []);

    return (
        <>
            <TemplateSheetHead
                kind="notification"
                name={row.name}
                description={[row.description, row.isDefault && t("templates.defaultForNewJobs"), row.isSystem && t("common.builtIn")].filter(Boolean).join(" · ") || count(row.channels.length, "channel", undefined, t)}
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
                                {t("templates.defaultForNewJobs")}
                            </Button>
                        )}
                    </>
                }
            />
            <TemplateSheetBody>
                <DetailStats
                    stats={[
                        { label: t("common.channels"), value: row.channels.length.toLocaleString(), extra: row.channels.length > 0 ? listed(row.channels.map((channel) => channel.config.name), t) : t("common.noneYetConnectionStrip") },
                        { label: t("common.usedByConnectionColumns"), value: senders.length.toLocaleString(), extra: t.unit(senders.length, "job", "jobs") },
                        { label: t("common.default"), value: row.isDefault ? "Yes" : "No", extra: row.isDefault ? t("templates.newJobsStartWithIt") : t("templates.onlyWhereItIsPicked") },
                    ]}
                />

                {listeners.length > 0 ? (
                    <NotificationOverview listeners={listeners} />
                ) : (
                    <Section title={t("common.whoHearsAboutARun")}>
                        <p className="text-sm text-muted-foreground">{t("templates.noChannelHearsAboutAnyRun")}</p>
                    </Section>
                )}

                <Section title={senders.length > 0 ? t("common.usedBy", { value: count(senders.length, "job", undefined, t) }) : t("common.usedByConnectionColumns")} aside={senders.length > 0 ? t("templates.aChangeReachesAllOfThem") : undefined}>
                    {senders.length === 0 ? (
                        <p className="text-sm text-muted-foreground">{row.isDefault ? t("templates.noJobSendsThroughItYet") : t("templates.noJobSendsThroughItYetNotificationDetails")}</p>
                    ) : (
                        <UseList
                            entries={senders.map((job) => ({
                                key: job.id,
                                href: jobHref(job.id),
                                tile: <JobRowTile job={job} />,
                                name: job.name,
                                detail: job.enabled ? describeSchedule(job.schedule, t).text : t("run.paused"),
                            }))}
                        />
                    )}
                </Section>

                <Section title={t("common.details")}>
                    <FactList
                        facts={[
                            { label: t("common.default"), value: row.isDefault ? t("templates.newJobsStartWithItJobs") : "No" },
                            { label: t("common.changedGroupColumns"), value: <DateDisplay date={row.updatedAt} format="P" /> },
                            { label: t("common.createdExcludeColumns"), value: <DateDisplay date={row.createdAt} format="P" /> },
                        ]}
                    />
                </Section>
            </TemplateSheetBody>
        </>
    );
}
