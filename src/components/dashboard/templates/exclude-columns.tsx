"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import type { ColumnDef } from "@tanstack/react-table";
import { AdapterIcon } from "@/components/adapter/adapter-icon";
import { JobIcon } from "@/components/dashboard/storage/explorer/explorer-cells";
import { RelativeTime } from "@/components/dashboard/widgets/relative-time";
import type { DataTableFilterableColumn } from "@/components/ui/data-table";
import { DateDisplay } from "@/components/utils/date-display";
import { EXCLUDE_GROUPS, findExcludeGroup, resolveExcludePatterns } from "@/lib/exclude-groups";
import type { ExcludeRow, TemplateJob } from "@/services/templates/templates-types";
import { BuiltInBadge, DefaultBadge, NameCell, UsageStack } from "./template-cells";
import { count } from "./template-format";

/** "Development artifacts, Version control and its own", where the patterns come from. */
export function sourcesOf(row: ExcludeRow, t = english): string {
    const parts = [...row.groups.map((id) => findExcludeGroup(id)?.label).filter((label): label is string => Boolean(label)), ...(row.patterns.length > 0 ? [t("templates.itsOwn")] : [])];
    if (parts.length === 0) return t("templates.noPatternYet");
    return parts.length === 1 ? parts[0] : t("common.andConnectionDeleteDialog", { value: parts.slice(0, -1).join(", "), value2: parts[parts.length - 1] });
}

/** The folders of a preset as round logos with the paths, and of how many jobs. */
export function FolderStack({ row }: { row: ExcludeRow }) {
    const t = useTranslations();
    const jobs = new Set(row.folders.map((folder) => folder.jobId)).size;
    return (
        <div className="min-w-0">
            <UsageStack
                empty={t("templates.noFolder")}
                entries={row.folders.map((folder) => ({ key: folder.id, logo: <AdapterIcon adapterId={folder.adapterId} className="size-3" />, name: folder.path }))}
            />
            {row.folders.length > 0 && <p className="mt-0.5 text-xs text-muted-foreground">{count(row.folders.length, "folder", undefined, t)} {t("common.of")} {count(jobs, "job", undefined, t)}</p>}
        </div>
    );
}

const jobIdsOf = (row: ExcludeRow) => [...new Set(row.folders.map((folder) => folder.jobId))];

interface ColumnOptions {
    onOpen: (row: ExcludeRow) => void;
    renderActions: (row: ExcludeRow) => React.ReactNode;
}

/** The columns of the exclude presets. Name and actions stay put, the rest can move and hide. */
export function excludeColumns({ onOpen, renderActions }: ColumnOptions, t = english): ColumnDef<ExcludeRow>[] {
    return [
        {
            accessorKey: "name",
            header: t("jobs.presetLabel"),
            meta: { pin: "start" },
            cell: ({ row, table }) => (
                <NameCell
                    kind="exclude"
                    name={row.original.name}
                    sub={row.original.description || sourcesOf(row.original, t)}
                    badges={row.original.isSystem ? <BuiltInBadge /> : undefined}
                    compact={table.options.meta?.density === "compact"}
                    onOpen={() => onOpen(row.original)}
                />
            ),
        },
        {
            id: "groups",
            header: t("templates.skips"),
            accessorFn: (row) => row.groups,
            getUniqueValues: (row) => row.groups,
            filterFn: (row, id, value: string[]) => (row.getValue(id) as string[]).some((group) => value.includes(group)),
            cell: ({ row }) => (
                <div className="min-w-0 max-w-72">
                    <p className="text-sm whitespace-nowrap">{count(resolveExcludePatterns(row.original).length, "pattern", undefined, t)}</p>
                    <p className="truncate text-xs text-muted-foreground">{sourcesOf(row.original, t)}</p>
                </div>
            ),
        },
        {
            id: "usedBy",
            header: t("common.usedByConnectionColumns"),
            // A preset counts once for each job in the numbers of the filter.
            accessorFn: jobIdsOf,
            getUniqueValues: jobIdsOf,
            filterFn: (row, id, value: string[]) => (row.getValue(id) as string[]).some((jobId) => value.includes(jobId)),
            cell: ({ row }) => <div className="max-w-72"><FolderStack row={row.original} /></div>,
        },
        {
            id: "default",
            header: t("common.default"),
            cell: ({ row }) =>
                row.original.isDefault ? (
                    <div className="min-w-0">
                        <DefaultBadge />
                        <p className="mt-1 text-xs whitespace-nowrap text-muted-foreground">{t("templates.newFoldersStartWithIt")}</p>
                    </div>
                ) : null,
        },
        {
            id: "changed",
            header: t("common.changedGroupColumns"),
            cell: ({ row }) => <RelativeTime date={row.original.updatedAt} className="text-sm whitespace-nowrap text-muted-foreground" />,
        },
        {
            id: "created",
            header: t("common.createdExcludeColumns"),
            meta: { defaultHidden: true },
            cell: ({ row }) => <span className="text-sm whitespace-nowrap"><DateDisplay date={row.original.createdAt} format="P" /></span>,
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

/** The Group and Used by filters, with only the values some preset has. */
export function excludeFilters(rows: ExcludeRow[], jobs: Map<string, TemplateJob>, t = english): DataTableFilterableColumn<ExcludeRow>[] {
    const shared = { note: t("templates.theNumbersCountThePresets"), unavailableLabel: t("templates.noPresetsWithTheOtherFilters") };
    const users = [...new Set(rows.flatMap(jobIdsOf))].map((id) => jobs.get(id)).filter((job): job is TemplateJob => job !== undefined);
    return [
        {
            id: "groups",
            title: t("common.group"),
            ...shared,
            options: EXCLUDE_GROUPS.filter((group) => rows.some((row) => row.groups.includes(group.id))).map((group) => ({ value: group.id, label: group.label })),
        },
        {
            id: "usedBy",
            title: t("common.usedByConnectionColumns"),
            ...shared,
            contentClassName: "w-72",
            options: users
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((job) => ({
                    value: job.id,
                    label: job.name,
                    lead: <JobIcon job={{ kind: "job", sourceType: job.sourceType, hasFolders: job.hasFolders }} className="size-4 shrink-0" />,
                })),
        },
    ];
}
