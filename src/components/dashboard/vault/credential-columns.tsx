"use client";

import { useTranslations } from "@/i18n/client";
import { english, localized } from "@/i18n/translate";
import type { ColumnDef } from "@tanstack/react-table";
import { Lock, TriangleAlert } from "lucide-react";
import { AdapterIcon } from "@/components/adapter/adapter-icon";
import { RelativeTime } from "@/components/dashboard/widgets/relative-time";
import { localizedCredentialTypeInfo, CREDENTIAL_TYPE_ORDER } from "@/components/settings/credential-types";
import type { DataTableFilterableColumn } from "@/components/ui/data-table";
import { DateDisplay } from "@/components/utils/date-display";
import { cn } from "@/lib/utils";
import type { VaultConnectionRole, VaultCredential } from "@/services/vault/vault-types";
import { ConnectionStack, TypeTile } from "./vault-cells";

const usersOf = (profile: VaultCredential) => [...new Set(profile.usedBy.map((use) => use.id))];

/** The headings of the Used by filter, in the order of the tabs of the Connections page. */
const localizedGroups = localized<Record<VaultConnectionRole, { label: string; order: number }>>((t) => ({
    database: { label: t("common.databases"), order: 0 },
    source: { label: t("common.directorySources"), order: 1 },
    destination: { label: t("jobs.destinations"), order: 2 },
    notification: { label: t("common.notificationChannels"), order: 3 },
}));

/** Tile, name and what the profile is for, the button in it opens the details for keyboards. */
function ProfileCell({ profile, compact, onOpen }: { profile: VaultCredential; compact: boolean; onOpen: (profile: VaultCredential) => void }) {
    const t = useTranslations();
    return (
        <div className="flex min-w-0 items-center gap-3">
            <TypeTile type={profile.type} size={compact ? "sm" : "md"} />
            <div className={cn("min-w-0 max-w-72", compact && "flex items-baseline gap-2")}>
                <button
                    type="button"
                    onClick={() => onOpen(profile)}
                    title={profile.name}
                    className={cn("block max-w-full truncate rounded-sm text-left font-medium outline-none hover:underline hover:underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring/50", compact && "shrink-0")}
                >
                    {profile.name}
                </button>
                <div className="min-w-0 truncate text-xs text-muted-foreground">{profile.description || localizedCredentialTypeInfo(t)[profile.type].title}</div>
            </div>
        </div>
    );
}

/** What a profile holds, with a lock, or amber with the reason when it needs a look. */
export function HoldsCell({ profile }: { profile: Pick<VaultCredential, "holds" | "attention"> }) {
    const Icon = profile.attention ? TriangleAlert : Lock;
    return (
        <span className={cn("flex min-w-0 items-center gap-1.5 text-sm", profile.attention ? "text-warning" : "text-muted-foreground")} title={profile.attention ?? undefined}>
            <Icon className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 truncate">{profile.holds}</span>
        </span>
    );
}

interface ColumnOptions {
    onOpen: (profile: VaultCredential) => void;
    renderActions: (profile: VaultCredential) => React.ReactNode;
}

/** The columns of the credential profiles. Name and actions stay put, the rest can move and hide. */
export function credentialColumns({ onOpen, renderActions }: ColumnOptions, t = english): ColumnDef<VaultCredential>[] {
    return [
        {
            accessorKey: "name",
            header: t("common.profile"),
            meta: { pin: "start" },
            cell: ({ row, table }) => <ProfileCell profile={row.original} compact={table.options.meta?.density === "compact"} onOpen={onOpen} />,
        },
        {
            accessorKey: "type",
            header: t("common.type"),
            filterFn: (row, id, value: string[]) => value.includes(row.getValue(id)),
            cell: ({ row }) => <span className="text-sm whitespace-nowrap">{localizedCredentialTypeInfo(t)[row.original.type].title}</span>,
        },
        {
            id: "usedBy",
            header: t("common.usedByConnectionColumns"),
            // A profile counts once for each connection in the numbers of the filter, not as one list.
            accessorFn: usersOf,
            getUniqueValues: usersOf,
            filterFn: (row, id, value: string[]) => (row.getValue(id) as string[]).some((connectionId) => value.includes(connectionId)),
            cell: ({ row }) => <ConnectionStack connections={row.original.usedBy} className="max-w-72" />,
        },
        {
            id: "holds",
            header: t("common.stored"),
            cell: ({ row }) => <div className="max-w-64"><HoldsCell profile={row.original} /></div>,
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
            id: "revealed",
            header: t("vault.revealed"),
            meta: { defaultHidden: true },
            cell: ({ row }) => row.original.revealed
                ? <RelativeTime date={row.original.revealed.at} className="text-sm whitespace-nowrap" />
                : <span className="text-sm text-muted-foreground">{t("vault.notLately")}</span>,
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

/** The Type and Used by filters, with only the values some profile has. */
export function credentialFilters(profiles: VaultCredential[], t = english): DataTableFilterableColumn<VaultCredential>[] {
    const shared = { note: t("vault.theNumbersCountTheProfiles"), unavailableLabel: t("vault.noProfilesWithTheOtherFilters") };
    const types = CREDENTIAL_TYPE_ORDER.filter((type) => profiles.some((profile) => profile.type === type));
    const connections = new Map(profiles.flatMap((profile) => profile.usedBy.map((use) => [use.id, use] as const)));
    return [
        {
            id: "type",
            title: t("common.type"),
            ...shared,
            options: types.map((type) => {
                const Icon = localizedCredentialTypeInfo(t)[type].icon;
                return { value: type, label: localizedCredentialTypeInfo(t)[type].title, lead: <Icon className="size-4 shrink-0 text-muted-foreground" /> };
            }),
        },
        {
            id: "usedBy",
            title: t("common.usedByConnectionColumns"),
            ...shared,
            contentClassName: "w-72",
            options: [...connections.values()]
                .sort((a, b) => localizedGroups(t)[a.role].order - localizedGroups(t)[b.role].order || a.name.localeCompare(b.name))
                .map((connection) => ({
                    value: connection.id,
                    label: connection.name,
                    group: localizedGroups(t)[connection.role].label,
                    lead: <AdapterIcon adapterId={connection.adapterId} className="size-4 shrink-0" />,
                })),
        },
    ];
}
