"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowRightLeft, Building2, Eye, House, Lock, Network, Pencil, Trash2 } from "lucide-react";
import type { BackupActionGroup } from "@/components/dashboard/storage/explorer/backup-actions";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { DateDisplay } from "@/components/utils/date-display";
import { ALLOWANCE_KINDS } from "@/lib/tenant/allowances";
import { cn } from "@/lib/utils";
import type { TenantRow } from "@/services/tenant/tenant-service";
import { healthNote } from "@/components/layout/tenant-switch";
import { countOf, deleteRefusal, heldBack, networkNote, onDemandWords, sharedParts, type TenantListRow } from "./tenant-words";

/** The tile of a tenant: its logo, else a house for the home tenant and a building for the others. */
export function TenantTile({ home = false, logo = null, className }: { home?: boolean; logo?: string | null; className?: string }) {
    const Icon = home ? House : Building2;
    if (logo) {
        return (
            <Avatar className={cn("size-8 shrink-0 rounded-lg border bg-card", className)} aria-hidden="true">
                <AvatarImage src={logo} alt="" className="object-contain" />
                <AvatarFallback className="rounded-lg bg-muted/50">
                    <Icon className="size-4 text-muted-foreground" />
                </AvatarFallback>
            </Avatar>
        );
    }
    return (
        <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg border bg-muted/50", className)} aria-hidden="true">
            <Icon className="size-4 text-muted-foreground" />
        </span>
    );
}

/** A small mark, like Home after the name or what a tenant may not add itself. */
function Tag({ icon: Icon, title, children }: { icon?: React.ComponentType<{ className?: string }>; title?: string; children: React.ReactNode }) {
    return (
        <span title={title} className="inline-flex shrink-0 items-center gap-1 rounded-sm bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
            {Icon && <Icon className="size-3 shrink-0" aria-hidden="true" />}
            {children}
        </span>
    );
}

/** The facts of a tenant in one line, for the head of its right click menu. */
export function tenantNote(row: TenantRow, t = english): string {
    return [row.isHome ? t("common.home") : null, row.sharesWithCustomers ? t("common.sharesWithCustomers") : null, countOf(row.members, "member", undefined, t), countOf(row.jobs, "job", undefined, t)].filter(Boolean).join(" · ");
}

export interface TenantHandlers {
    onOpen: (row: TenantListRow) => void;
    /** Opens Edit of the tenant, read only for a viewer who may only see the tenants. */
    onEdit: (row: TenantListRow) => void;
    /** Absent for a viewer who may only see the tenants, like every change. */
    onDelete?: (row: TenantListRow) => void;
    /** Whether the viewer may change the tenants, which makes Edit of View. */
    canManage: boolean;
}

/**
 * What a tenant can have done to it, for the button at the end of its row and the right click:
 * Open, Edit with every setting of it in one dialog, and Delete. Someone who may only see the
 * tenants gets Open and View.
 */
export function tenantActions(row: TenantListRow, activeTenantId: string | null, handlers: TenantHandlers, t = english): BackupActionGroup[] {
    const { onDelete, canManage } = handlers;
    const groups: BackupActionGroup[] = [];
    if (row.id !== activeTenantId) {
        groups.push({ actions: [{ id: "open", label: t("common.open"), icon: ArrowRightLeft, onSelect: () => handlers.onOpen(row), tone: "neutral" }] });
    }
    groups.push({
        actions: [canManage
            ? { id: "edit", label: t("common.edit"), icon: Pencil, onSelect: () => handlers.onEdit(row), tone: "edit", note: t("tenants.nameMembersSharingAndMore") }
            : { id: "view", label: t("common.view"), icon: Eye, onSelect: () => handlers.onEdit(row), tone: "neutral" }],
    });
    if (onDelete && !deleteRefusal(row, activeTenantId, t)) {
        groups.push({ actions: [{ id: "delete", label: t("common.delete"), icon: Trash2, onSelect: () => onDelete(row), tone: "destructive" }] });
    }
    return groups;
}

function Count({ value }: { value: number }) {
    return <span className={cn("text-sm tabular-nums", value === 0 && "text-muted-foreground")}>{value}</span>;
}

/**
 * What other tenants share with a tenant, a line per kind. A tenant that gets nothing but shares
 * itself says what it gives instead, in muted words.
 */
export function ProvidedCell({ row }: { row: Pick<TenantListRow, "provided" | "gives"> }) {
    const t = useTranslations();
    const provided = sharedParts(row.provided, t);
    if (provided.length > 0) {
        return (
            <div className="grid gap-0.5 text-sm tabular-nums">
                {provided.map((line) => <span key={line}>{line}</span>)}
            </div>
        );
    }
    const gives = sharedParts(row.gives, t);
    return <span className="text-sm text-muted-foreground tabular-nums">{gives.length > 0 ? t("tenants.gives", { value: gives.join(", ") }) : "-"}</span>;
}

/** "3 a day per database", what a customer may start of each database, for the column. */
function onDemandNote(row: Pick<TenantListRow, "onDemand">, t = english): string {
    return row.onDemand.perDay === null ? t("common.off") : t("tenants.perDatabase", { onDemandWords: onDemandWords(row.onDemand.perDay, t) });
}

/** Backups on demand of a customer: the number of every database and how many set their own. The home tenant gives, it starts none. */
export function OnDemandCell({ row }: { row: Pick<TenantListRow, "isHome" | "onDemand"> }) {
    const t = useTranslations();
    const own = row.onDemand.own;
    return (
        <div className="min-w-0 text-sm">
            <p className={cn("truncate", row.onDemand.perDay === null && "text-muted-foreground")}>{onDemandNote(row, t)}</p>
            {own > 0 && <p className="truncate text-xs text-muted-foreground">{own} {t("tenants.setOn")} {own === 1 ? t("common.its") : t("common.their")} {t("common.own")}</p>}
        </div>
    );
}

/** Everything a tenant may add itself, or a tag with a lock that names what it may not. */
export function AllowanceCell({ row }: { row: Pick<TenantListRow, "isHome" | "allowances"> }) {
    const t = useTranslations();
    const limits = heldBack(row, t);
    if (!limits) return <span className="text-sm text-muted-foreground">{t("common.noRestrictions")}</span>;
    return <Tag icon={Lock} title={limits.sentence}>{limits.tag}</Tag>;
}

/** Whether the connections of a tenant reach the local network: a tag while they do, else the words of the block. */
export function NetworkCell({ row }: { row: Pick<TenantListRow, "isHome" | "network"> }) {
    const t = useTranslations();
    const note = networkNote(row, t);
    if (note.reaches) return <Tag icon={Network} title={t("tenants.itsConnectionsReachTheLocalNetwork")}>{note.text}</Tag>;
    return (
        <div className="min-w-0 text-sm">
            <p className="truncate text-muted-foreground">{note.text}</p>
            {note.detail && <p className="truncate text-xs text-muted-foreground">{note.detail}</p>}
        </div>
    );
}

/** A dot after the name while the newest backup of a job of the tenant failed or missed a copy. */
function HealthDot({ health }: { health: TenantListRow["health"] }) {
    const t = useTranslations();
    const note = healthNote(health, t);
    if (!note) return null;
    return (
        <span title={note} className={cn("size-1.75 shrink-0 rounded-full", health === "failed" ? "bg-destructive" : "bg-warning")}>
            <span className="sr-only">{note}</span>
        </span>
    );
}

/** The columns of the Tenants page. */
export function tenantColumns(activeTenantId: string | null, onEdit: (row: TenantListRow) => void, renderActions: (row: TenantListRow) => React.ReactNode, t = english): ColumnDef<TenantListRow>[] {
    return [
        {
            accessorKey: "name",
            header: t("nav.tenant"),
            cell: ({ row }) => (
                <div className="flex min-w-0 items-center gap-3">
                    <TenantTile home={row.original.isHome} logo={row.original.logo} />
                    <div className="min-w-0 max-w-md">
                        <div className="flex min-w-0 items-center gap-2">
                            {/* The keyboard way into Edit of the tenant, like a click on the row. */}
                            <button type="button" onClick={() => onEdit(row.original)} className="truncate rounded-sm text-left text-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50">
                                {row.original.name}
                            </button>
                            <HealthDot health={row.original.health} />
                            {row.original.isHome && <Tag>{t("common.home")}</Tag>}
                            {row.original.sharesWithCustomers && <Tag>{t("common.sharesWithCustomers")}</Tag>}
                            {row.original.id === activeTenantId && <Tag>{t("tenants.youWorkHere")}</Tag>}
                        </div>
                        {row.original.isHome && <p className="truncate text-xs text-muted-foreground">{t("tenants.holdsWhatThePlatformOwns")}</p>}
                    </div>
                </div>
            ),
        },
        { accessorKey: "members", header: t("common.members"), cell: ({ row }) => <Count value={row.original.members} /> },
        { accessorKey: "connections", header: t("nav.connections"), cell: ({ row }) => <Count value={row.original.connections} /> },
        { accessorKey: "databases", header: t("common.databases"), cell: ({ row }) => <Count value={row.original.databases} /> },
        { accessorKey: "jobs", header: t("nav.jobs"), cell: ({ row }) => <Count value={row.original.jobs} /> },
        {
            id: "provided",
            header: t("tenants.providedToIt"),
            accessorFn: (row) => row.provided.destinations + row.provided.channels,
            cell: ({ row }) => <ProvidedCell row={row.original} />,
        },
        {
            id: "on-demand",
            header: t("common.backupsOnDemand"),
            // The ones that may start the most sort first, then the ones of no number.
            accessorFn: (row) => (row.isHome ? -1 : row.onDemand.perDay ?? 0),
            cell: ({ row }) => <OnDemandCell row={row.original} />,
        },
        {
            id: "allowances",
            header: t("tenants.mayAddItself"),
            // The tenants that may add the least sort last.
            accessorFn: (row) => (row.isHome ? 0 : ALLOWANCE_KINDS.filter((kind) => !row.allowances[kind]).length),
            cell: ({ row }) => <AllowanceCell row={row.original} />,
        },
        {
            id: "network",
            header: t("tenants.localNetwork"),
            // The tenants that reach it sort last, the ones of the most allowed ranges before them.
            accessorFn: (row) => (row.isHome ? -1 : row.network.blocks ? row.network.allowed.length : Number.MAX_SAFE_INTEGER),
            cell: ({ row }) => <NetworkCell row={row.original} />,
        },
        {
            id: "createdAt",
            header: t("common.createdExcludeColumns"),
            accessorFn: (row) => Date.parse(row.createdAt),
            cell: ({ row }) => <DateDisplay date={row.original.createdAt} format="P" className="text-sm whitespace-nowrap" />,
        },
        {
            id: "actions",
            header: () => <span className="sr-only">{t("common.actions")}</span>,
            enableSorting: false,
            enableHiding: false,
            cell: ({ row }) => <div className="flex justify-end gap-0.5">{renderActions(row.original)}</div>,
        },
    ];
}
