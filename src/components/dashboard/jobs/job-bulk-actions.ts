import { english } from "@/i18n/translate";
import { CirclePause, CirclePlay, Trash2 } from "lucide-react";
import type { BulkAction, BulkTrash } from "@/components/ui/data-table";
import { requestBulk } from "@/lib/bulk-request";
import type { JobListItem } from "@/services/jobs/job-list-service";

/**
 * What a selection of jobs can do at once. Nothing without the right to change jobs. A delete moves
 * them to Recently deleted, `trash` holds how long and the Undo.
 */
export function jobBulkActions(canManage: boolean, trash: Omit<BulkTrash<JobListItem>, "permanentLine">, t = english): BulkAction<JobListItem>[] {
    if (!canManage) return [];

    const run = (action: "delete" | "enable" | "disable", rows: JobListItem[], permanently = false) =>
        requestBulk("/api/jobs/bulk", { action, ids: rows.map((job) => job.id), ...(permanently ? { permanently } : {}) });

    return [
        {
            id: "enable",
            labels: { verb: "resume", verbPast: "resumed", noun: "job" },
            icon: CirclePlay,
            // Nothing to do when every selected job already runs on its schedule.
            isAvailable: (rows) => rows.some((job) => !job.enabled),
            itemName: (job) => job.name,
            run: (rows) => run("enable", rows),
        },
        {
            id: "pause",
            labels: { verb: "pause", verbPast: "paused", noun: "job" },
            icon: CirclePause,
            isAvailable: (rows) => rows.some((job) => job.enabled),
            itemName: (job) => job.name,
            run: (rows) => run("disable", rows),
        },
        {
            id: "delete",
            labels: { verb: "delete", verbPast: "deleted", noun: "job" },
            icon: Trash2,
            variant: "destructive",
            itemName: (job) => job.name,
            confirm: {
                title: (rows) => t("jobs.deleteJob", { count: rows.length, suffix: rows.length === 1 ? "" : "s" }),
                description: () => t("jobs.backupsTheJobsAlreadyStoredStay"),
                confirmLabel: t("common.delete"),
            },
            trash: {
                ...trash,
                permanentLine: (rows) => (rows.length === 1
                    ? t("jobs.itSkipsRecentlyDeletedItsRuns")
                    : t("jobs.theySkipRecentlyDeletedTheirRuns")),
            },
            run: (rows, { permanently }) => run("delete", rows, permanently),
        },
    ];
}
