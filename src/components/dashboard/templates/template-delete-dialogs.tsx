"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import { useState } from "react";
import { Trash } from "lucide-react";
import { toast } from "sonner";
import {
    deleteExcludePatternPreset,
    deleteNamingTemplate,
    deleteNotificationTemplate,
    deleteRetentionPolicy,
    deleteSchedulePreset,
} from "@/app/actions/templates";
import { describeSchedule } from "@/components/dashboard/jobs/job-schedule";
import { ConfirmDialog, DialogItemList } from "@/components/ui/confirm-dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { resolveExcludePatterns } from "@/lib/exclude-groups";
import { wrapError } from "@/lib/logging/errors";
import { logger } from "@/lib/logging/logger";
import type { ExcludeRow, NamingRow, NotificationRow, RetentionRow, ScheduleRow, TemplateJob } from "@/services/templates/templates-types";
import { ConnectionRowTile, JobRowTile, KIND_ICONS, UseList, type TemplateKind, type UseEntry } from "./template-cells";
import { count, destinationHref, jobHref, lowerFirst } from "./template-format";

const log = logger.child({ component: "template-delete-dialogs" });

type DeleteResult = { success: boolean; error?: string };

interface DeleteProps<T> {
    row: T;
    jobs: Map<string, TemplateJob>;
    onClose: () => void;
    onDeleted: () => void;
}

/** The records that hold a template, each a link, scrolling once the list gets long. */
function Holders({ entries }: { entries: UseEntry[] }) {
    return (
        <ScrollArea className="min-w-0 *:data-[slot=scroll-area-viewport]:max-h-60 [&>[data-slot=scroll-area-viewport]>div]:block!">
            <UseList entries={entries} />
        </ScrollArea>
    );
}

function jobEntries(jobIds: string[], jobs: Map<string, TemplateJob>, detail: (job: TemplateJob | undefined) => string, t = english): UseEntry[] {
    return jobIds.map((jobId) => {
        const job = jobs.get(jobId);
        return { key: jobId, href: jobHref(jobId), tile: <JobRowTile job={job} />, name: job?.name ?? t("templates.aJobTemplateDeleteDialogs"), detail: detail(job) };
    });
}

const whenOf = (job: TemplateJob | undefined, t = english) => (!job ? "" : job.enabled ? describeSchedule(job.schedule, t).text : t("run.paused"));

interface DeleteFrameProps {
    kind: TemplateKind;
    name: string;
    run: () => Promise<DeleteResult>;
    onClose: () => void;
    onDeleted: () => void;
    /** Why it cannot go yet, which keeps Delete off. The server refuses it the same way. */
    blocked?: { note: string; description: string };
    note?: string;
    description?: React.ReactNode;
    confirmLabel: string;
    children?: React.ReactNode;
}

/** A delete that names what depends on the template, and keeps its button off while something must change first. */
function DeleteFrame({ kind, name, run, onClose, onDeleted, blocked, note, description, confirmLabel, children }: DeleteFrameProps) {
    const t = useTranslations();
    const [pending, setPending] = useState(false);

    const remove = async () => {
        setPending(true);
        try {
            const result = await run();
            if (result.success) {
                toast.success(t("common.deleted", { name }));
                onDeleted();
                return;
            }
            toast.error(result.error || t("common.itCouldNotBeDeleted"));
        } catch (error: unknown) {
            // Without the right to write templates the action throws instead of answering.
            log.warn("A template could not be deleted", { kind }, wrapError(error));
            toast.error(t("common.itCouldNotBeDeleted"));
        } finally {
            setPending(false);
        }
        onClose();
    };

    return (
        <ConfirmDialog
            open
            onOpenChange={(open) => !open && onClose()}
            icon={Trash}
            destructive
            title={t("common.deleteApiKeyConfirmDialogs", { name })}
            note={blocked?.note ?? note ?? t("restore.undo")}
            description={blocked?.description ?? description}
            confirmLabel={confirmLabel}
            isPending={pending}
            disabled={blocked !== undefined}
            onConfirm={remove}
        >
            {children || (!blocked && <DialogItemList items={[{ name, icon: KIND_ICONS[kind] }]} />)}
        </ConfirmDialog>
    );
}

export function RetentionDeleteDialog({ row, jobs, onClose, onDeleted }: DeleteProps<RetentionRow>) {
    const t = useTranslations();
    const picked = row.uses.filter((use) => use.how === "picked");
    const holders = picked.length + row.prefills.length;
    const blocked = row.isSystem
        ? { note: t("common.builtIn"), description: t("templates.itShipsWithDBackupItCan") }
        : row.isDefault
          ? { note: t("templates.theDefaultPolicy"), description: t("templates.everyDestinationWithoutAPolicyOfTemplateDeleteDialogs") }
          : holders > 0
            ? { note: t("templates.stillIt", { count: count(holders, "destination", undefined, t), inflection: holders === 1 ? "uses" : "use" }), description: t("templates.pickAnotherPolicyThereFirstThen") }
            : undefined;
    return (
        <DeleteFrame kind="retention" name={row.name} run={() => deleteRetentionPolicy(row.id)} onClose={onClose} onDeleted={onDeleted} blocked={blocked} confirmLabel={t("templates.deletePolicy")}>
            {!row.isSystem && !row.isDefault && holders > 0 && (
                <Holders
                    entries={[
                        ...picked.map((use) => ({
                            key: `${use.jobId}-${use.destinationId}`,
                            href: jobHref(use.jobId),
                            tile: <ConnectionRowTile adapterId={use.adapterId} />,
                            name: t("common.ofSharedServerActions", { backups: use.destinationName, namesFor: jobs.get(use.jobId)?.name ?? t("templates.aJob") }),
                            detail: t("templates.pickedInTheJob"),
                        })),
                        ...row.prefills.map((connection) => ({
                            key: connection.id,
                            href: destinationHref(connection.id),
                            tile: <ConnectionRowTile adapterId={connection.adapterId} />,
                            name: connection.name,
                            detail: t("templates.startsTheDestinationsOfNewJobs"),
                        })),
                    ]}
                />
            )}
        </DeleteFrame>
    );
}

export function NamingDeleteDialog({ row, jobs, onClose, onDeleted }: DeleteProps<NamingRow>) {
    const t = useTranslations();
    const picked = row.uses.filter((use) => use.how === "picked").map((use) => use.jobId);
    const blocked = row.isSystem
        ? { note: t("common.builtIn"), description: t("templates.itShipsWithDBackupAndCannot") }
        : row.isDefault
          ? { note: t("templates.theDefaultTemplate"), description: t("templates.everyJobWithoutATemplateOf") }
          : picked.length > 0
            ? { note: t("templates.stillIt", { count: count(picked.length, "job", undefined, t), inflection: picked.length === 1 ? "uses" : "use" }), description: t("templates.filesWithItPickAnotherTemplate", { detail: picked.length === 1 ? t("templates.aJobNamesIts") : t("templates.jobsNameTheir", { count: picked.length }) }) }
            : undefined;
    return (
        <DeleteFrame kind="naming" name={row.name} run={() => deleteNamingTemplate(row.id)} onClose={onClose} onDeleted={onDeleted} blocked={blocked} confirmLabel={t("templates.deleteTemplate")}>
            {!row.isSystem && !row.isDefault && picked.length > 0 && <Holders entries={jobEntries(picked, jobs, (item) => whenOf(item, t), t)} />}
        </DeleteFrame>
    );
}

export function ScheduleDeleteDialog({ row, jobs, onClose, onDeleted }: DeleteProps<ScheduleRow>) {
    const t = useTranslations();
    const words = describeSchedule(row.schedule, t).text;
    const followers = row.jobIds.length;
    return (
        <DeleteFrame
            kind="schedule"
            name={row.name}
            run={() => deleteSchedulePreset(row.id)}
            onClose={onClose}
            onDeleted={onDeleted}
            note={followers > 0 ? t("templates.it", { count: count(followers, "job", undefined, t), inflection: followers === 1 ? "follows" : "follow" }) : undefined}
            description={followers > 0 ? t("templates.theyKeepRunningOnTheirOwn", { lowerFirst: lowerFirst(words) }) : undefined}
            confirmLabel={t("templates.deletePreset")}
        >
            {followers > 0 && <Holders entries={jobEntries(row.jobIds, jobs, () => t("templates.keepsRunning", { lowerFirst: lowerFirst(words) }), t)} />}
        </DeleteFrame>
    );
}

export function NotificationDeleteDialog({ row, jobs, onClose, onDeleted }: DeleteProps<NotificationRow>) {
    const t = useTranslations();
    const users = row.jobIds.length;
    const blocked = row.isSystem
        ? { note: t("common.builtIn"), description: t("templates.itShipsWithDBackupAndCannot") }
        : users > 0
          ? { note: t("templates.stillIt", { count: count(users, "job", undefined, t), inflection: users === 1 ? "uses" : "use" }), description: t("templates.takeItOutOfTheseJobs") }
          : undefined;
    return (
        <DeleteFrame kind="notification" name={row.name} run={() => deleteNotificationTemplate(row.id)} onClose={onClose} onDeleted={onDeleted} blocked={blocked} confirmLabel={t("templates.deleteTemplate")}>
            {!row.isSystem && users > 0 && <Holders entries={jobEntries(row.jobIds, jobs, (item) => whenOf(item, t), t)} />}
        </DeleteFrame>
    );
}

export function ExcludeDeleteDialog({ row, jobs, onClose, onDeleted }: DeleteProps<ExcludeRow>) {
    const t = useTranslations();
    const patterns = resolveExcludePatterns(row);
    const folders = row.folders.length;
    const examples = patterns.slice(0, 2).map((pattern) => pattern.replace(/\/\*\*$/, ""));
    const blocked = row.isSystem ? { note: t("common.builtIn"), description: t("templates.itShipsWithDBackupStopIt") } : undefined;
    return (
        <DeleteFrame
            kind="exclude"
            name={row.name}
            run={() => deleteExcludePatternPreset(row.id)}
            onClose={onClose}
            onDeleted={onDeleted}
            blocked={blocked}
            note={folders > 0 ? t("templates.it", { count: count(folders, "folder", undefined, t), inflection: folders === 1 ? "uses" : "use" }) : undefined}
            description={
                folders > 0
                    ? t("templates.itsFromTheirNextRunThey", { detail: folders === 1 ? t("templates.thisFolderLoses") : t("templates.theseFoldersLose"), count: count(patterns.length, "pattern", undefined, t), detail3: examples.length > 0 ? t("templates.like", { value: examples.join(t("common.and")) }) : "" })
                    : undefined
            }
            confirmLabel={t("templates.deletePreset")}
        >
            {!row.isSystem && folders > 0 && (
                <Holders
                    entries={row.folders.map((folder) => ({
                        key: folder.id,
                        href: jobHref(folder.jobId),
                        tile: <ConnectionRowTile adapterId={folder.adapterId} />,
                        name: folder.path,
                        detail: t("templates.folderOfAt", { value: jobs.get(folder.jobId)?.name ?? t("templates.aJob"), connectionName: folder.connectionName }),
                    }))}
                />
            )}
        </DeleteFrame>
    );
}
