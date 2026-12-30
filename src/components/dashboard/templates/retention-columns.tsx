"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import type { ColumnDef } from "@tanstack/react-table";
import { AdapterIcon } from "@/components/adapter/adapter-icon";
import { RelativeTime } from "@/components/dashboard/widgets/relative-time";
import { localizedRetentionModes, localizedRetentionTiers, describeConfig } from "@/components/templates/retention-words";
import type { DataTableFilterableColumn } from "@/components/ui/data-table";
import { DateDisplay } from "@/components/utils/date-display";
import type { RetentionConfiguration, RetentionMode } from "@/lib/core/retention";
import type { RetentionRow } from "@/services/templates/templates-types";
import { BuiltInBadge, DefaultBadge, DestinationStack, NameCell } from "./template-cells";
import { count } from "./template-format";

/** The shades of the tiers, the finest darkest. Neutral, since a tier is no status. */
const SHADES = ["bg-foreground/70", "bg-foreground/55", "bg-foreground/40", "bg-foreground/25", "bg-foreground/15"];

/** The tiers of a smart policy as parts of one bar, each as long as it keeps backups. */
export function TierBar({ config, className }: { config: RetentionConfiguration; className?: string }) {
    const t = useTranslations();
    const smart = config.mode === "SMART" ? config.smart : undefined;
    if (!smart) return null;
    const tiers = localizedRetentionTiers(t).map((tier, index) => ({ key: tier.key, count: smart[tier.key] ?? 0, shade: SHADES[index] })).filter((tier) => tier.count > 0);
    const total = tiers.reduce((sum, tier) => sum + tier.count, 0);
    if (total === 0) return null;
    return (
        <div className={className ?? "mt-1.5 flex h-1.5 w-36 gap-0.5 overflow-hidden rounded-full"} aria-hidden="true">
            {tiers.map((tier) => (
                // The width is the share itself, the one value no class can hold.
                <span key={tier.key} className={tier.shade} style={{ width: `${(tier.count / total) * 100}%` }} />
            ))}
        </div>
    );
}

/** The destinations a policy reaches, and in how many jobs. */
export function reachOf(row: RetentionRow, t = english): string {
    const jobs = new Set(row.uses.map((use) => use.jobId)).size;
    return t("common.inRetentionColumns", { count: count(row.uses.length, "destination", undefined, t), count2: count(jobs, "job", undefined, t) });
}

/** "Smart rotation · For copies that leave the house". */
export function policySub(row: RetentionRow, t = english): string {
    return [localizedRetentionModes(t)[row.config.mode], row.description].filter(Boolean).join(" · ");
}

const destinationsOf = (row: RetentionRow) => [...new Set(row.uses.map((use) => use.destinationId))];

interface ColumnOptions {
    onOpen: (row: RetentionRow) => void;
    renderActions: (row: RetentionRow) => React.ReactNode;
}

/** The columns of the retention policies. Name and actions stay put, the rest can move and hide. */
export function retentionColumns({ onOpen, renderActions }: ColumnOptions, t = english): ColumnDef<RetentionRow>[] {
    return [
        {
            accessorKey: "name",
            header: t("templates.policy"),
            meta: { pin: "start" },
            cell: ({ row, table }) => (
                <NameCell
                    kind="retention"
                    name={row.original.name}
                    sub={policySub(row.original, t)}
                    badges={row.original.isSystem ? <BuiltInBadge /> : undefined}
                    compact={table.options.meta?.density === "compact"}
                    onOpen={() => onOpen(row.original)}
                />
            ),
        },
        {
            id: "mode",
            header: t("common.keeps"),
            accessorFn: (row) => row.config.mode,
            filterFn: (row, id, value: string[]) => value.includes(row.getValue(id)),
            cell: ({ row }) => (
                <div className="min-w-0">
                    <span className="text-sm whitespace-nowrap">{describeConfig(row.original.config, t)}</span>
                    <TierBar config={row.original.config} />
                </div>
            ),
        },
        {
            id: "usedBy",
            header: t("common.usedByConnectionColumns"),
            // A policy counts once for each destination in the numbers of the filter.
            accessorFn: destinationsOf,
            getUniqueValues: destinationsOf,
            filterFn: (row, id, value: string[]) => (row.getValue(id) as string[]).some((destinationId) => value.includes(destinationId)),
            cell: ({ row }) => (
                <div className="min-w-0 max-w-72">
                    <DestinationStack uses={row.original.uses} />
                    {row.original.uses.length > 0 && <p className="mt-0.5 text-xs text-muted-foreground">{reachOf(row.original, t)}</p>}
                </div>
            ),
        },
        {
            id: "default",
            header: t("common.default"),
            cell: ({ row }) => {
                if (!row.original.isDefault) return null;
                const follow = row.original.uses.filter((use) => use.how === "default").length;
                return (
                    <div className="min-w-0">
                        <DefaultBadge />
                        <p className="mt-1 text-xs whitespace-nowrap text-muted-foreground">{follow === 1 ? t("templates.1DestinationFollowsIt") : t("templates.destinationsFollowIt", { follow: follow.toLocaleString() })}</p>
                    </div>
                );
            },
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

const MODE_ORDER: RetentionMode[] = ["NONE", "SIMPLE", "SMART"];

/** The Keeps and Used by filters, with only the values some policy has. */
export function retentionFilters(rows: RetentionRow[], t = english): DataTableFilterableColumn<RetentionRow>[] {
    const shared = { note: t("templates.theNumbersCountThePolicies"), unavailableLabel: t("templates.noPoliciesWithTheOtherFilters") };
    const destinations = new Map(rows.flatMap((row) => row.uses.map((use) => [use.destinationId, use] as const)));
    return [
        {
            id: "mode",
            title: t("common.keeps"),
            ...shared,
            options: MODE_ORDER.filter((mode) => rows.some((row) => row.config.mode === mode)).map((mode) => ({ value: mode, label: localizedRetentionModes(t)[mode] })),
        },
        {
            id: "usedBy",
            title: t("common.usedByConnectionColumns"),
            ...shared,
            contentClassName: "w-72",
            options: [...destinations.values()]
                .sort((a, b) => a.destinationName.localeCompare(b.destinationName))
                .map((use) => ({ value: use.destinationId, label: use.destinationName, lead: <AdapterIcon adapterId={use.adapterId} className="size-4 shrink-0" /> })),
        },
    ];
}
