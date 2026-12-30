"use client";

import { english } from "@/i18n/translate";
import type { ColumnDef } from "@tanstack/react-table";
import { RunBars } from "@/components/dashboard/widgets/run-bars";
import { DateDisplay } from "@/components/utils/date-display";
import type { JobListItem } from "@/services/jobs/job-list-service";
import { FlowCell, JobNameCell, LastRunCell, NextRun } from "./job-cells";
import { retentionLabel } from "./job-retention";

interface ColumnOptions {
    renderActions: (job: JobListItem) => React.ReactNode;
    /** Opens the details panel of a job. */
    onOpen?: (job: JobListItem) => void;
}

const Muted = ({ children }: { children: React.ReactNode }) => <span className="text-sm text-muted-foreground">{children}</span>;

/**
 * The columns of the job table. Name and actions stay put, everything in between can be moved
 * and switched off in the Columns menu, and some start switched off.
 */
export function jobColumns({ renderActions, onOpen }: ColumnOptions, t = english): ColumnDef<JobListItem>[] {
    return [
        {
            accessorKey: "name",
            header: t("common.job"),
            meta: { pin: "start" },
            cell: ({ row, table }) => (
                <JobNameCell job={row.original} compact={table.options.meta?.density === "compact"} onOpen={onOpen ? () => onOpen(row.original) : undefined} />
            ),
        },
        {
            id: "lastRun",
            header: t("common.lastRun"),
            cell: ({ row }) => <LastRunCell job={row.original} />,
        },
        {
            id: "runs",
            header: t("jobs.last12Runs"),
            cell: ({ row }) => <RunBars runs={row.original.overview.runs} />,
        },
        {
            id: "flow",
            header: t("jobs.whatGoesWhere"),
            cell: ({ row }) => <FlowCell job={row.original} />,
        },
        {
            id: "next",
            header: t("job.next"),
            cell: ({ row }) => (
                <span className="text-sm tabular-nums">
                    <NextRun job={row.original} />
                </span>
            ),
        },
        {
            id: "retention",
            header: t("common.keeps"),
            meta: { defaultHidden: true },
            cell: ({ row }) => {
                const labels = [...new Set(row.original.destinations.map((item) => retentionLabel(item, t)))];
                return labels.length > 0 ? <span className="block max-w-56 truncate text-sm">{labels.join(", ")}</span> : <Muted>-</Muted>;
            },
        },
        {
            id: "notifications",
            header: t("jobs.notifies"),
            meta: { defaultHidden: true },
            cell: ({ row }) => {
                const names = [
                    ...row.original.notificationTemplates.map((entry) => entry.template.name),
                    ...(row.original.notificationTemplates.length === 0 ? row.original.notifications.map((channel) => channel.name) : []),
                ];
                return names.length > 0 ? <span className="block max-w-56 truncate text-sm">{names.join(", ")}</span> : <Muted>{t("jobs.nobody")}</Muted>;
            },
        },
        {
            accessorKey: "createdAt",
            header: t("common.added"),
            meta: { defaultHidden: true },
            cell: ({ row }) => <span className="text-sm"><DateDisplay date={row.original.createdAt} format="P" /></span>,
        },
        {
            id: "actions",
            header: () => <span className="sr-only">{t("common.actions")}</span>,
            meta: { pin: "end", label: t("common.actions") },
            enableHiding: false,
            cell: ({ row }) => <div className="flex justify-end">{renderActions(row.original)}</div>,
        },
    ];
}
