"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import type { ColumnDef } from "@tanstack/react-table";
import { Pencil, Send } from "lucide-react";
import type { BackupActionGroup } from "@/components/dashboard/storage/explorer/backup-actions";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import type { AdapterListItemDTO } from "@/lib/adapters/dto";
import { cn } from "@/lib/utils";
import type { NotificationEventRow } from "@/services/notifications/notification-settings-service";
import { ChannelLogos } from "./notification-channels";
import { localizedAreas, reminderText } from "./notification-words";

export interface NotificationHandlers {
    onEdit?: (event: NotificationEventRow) => void;
    onTest?: (event: NotificationEventRow) => void;
    onSwitch?: (event: NotificationEventRow, enabled: boolean) => void;
}

/** Everything one event can have done to it, for the button at the end of its row and the right click. */
export function notificationActions(event: NotificationEventRow, handlers: NotificationHandlers, t = english): BackupActionGroup[] {
    const actions = [
        ...(handlers.onEdit ? [{ id: "edit", label: t("common.edit"), icon: Pencil, onSelect: () => handlers.onEdit?.(event), tone: "edit" as const }] : []),
        ...(handlers.onTest ? [{ id: "test", label: t("common.sendATest"), icon: Send, onSelect: () => handlers.onTest?.(event), tone: "neutral" as const }] : []),
    ];
    return actions.length > 0 ? [{ label: t("common.manage"), actions }] : [];
}

export function EventTile({ event, className }: { event: Pick<NotificationEventRow, "category">; className?: string }) {
    const t = useTranslations();
    const Icon = localizedAreas(t)[event.category].icon;
    return (
        <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg border bg-muted/50", className)} aria-hidden="true">
            <Icon className="size-4 text-muted-foreground" />
        </span>
    );
}

function GoesTo({ event, channels }: { event: NotificationEventRow; channels: AdapterListItemDTO[] }) {
    const t = useTranslations();
    if (!event.enabled) return <span className="text-sm text-muted-foreground">{t("common.off")}</span>;
    // An event that is on but has nowhere to go reports nothing, which the row says in amber.
    if (channels.length === 0) return <span className="text-sm text-warning">{t("settings.nowhereYet")}</span>;
    return (
        <div className="flex min-w-0 items-center gap-2">
            <ChannelLogos channels={channels} />
            <span className="truncate text-sm">{channels.map((channel) => channel.name).join(", ")}</span>
            {event.channels ? <Badge variant="secondary" className="shrink-0">{t("common.own")}</Badge> : <span className="shrink-0 text-xs text-muted-foreground">{t("common.defaultChannel")}</span>}
        </div>
    );
}

interface ColumnOptions {
    handlers: NotificationHandlers;
    /** The channels each event goes to now. */
    channelsOf: (event: NotificationEventRow) => AdapterListItemDTO[];
    /** The event whose switch is being saved. */
    switching: string | null;
    /** Shows the column of the reminders, which only the events of the platform have. */
    reminders?: boolean;
    renderActions: (event: NotificationEventRow) => React.ReactNode;
}

/** The columns of the notification events. */
export function notificationColumns({ handlers, channelsOf, switching, reminders = true, renderActions }: ColumnOptions, t = english): ColumnDef<NotificationEventRow>[] {
    return [
        {
            accessorKey: "name",
            header: t("common.event"),
            filterFn: (row, _id, value: string) => {
                const query = value.trim().toLowerCase();
                const { name, description, category } = row.original;
                return !query || `${name} ${description} ${localizedAreas(t)[category].label}`.toLowerCase().includes(query);
            },
            cell: ({ row }) => (
                <div className="flex min-w-0 items-center gap-3">
                    <EventTile event={row.original} />
                    <div className="min-w-0 max-w-md">
                        {handlers.onEdit ? (
                            <button type="button" onClick={() => handlers.onEdit?.(row.original)} className="truncate text-left text-sm font-medium outline-none hover:underline focus-visible:underline">
                                {row.original.name}
                            </button>
                        ) : (
                            <p className="truncate text-sm font-medium">{row.original.name}</p>
                        )}
                        <p className="truncate text-xs text-muted-foreground" title={row.original.description}>
                            {localizedAreas(t)[row.original.category].label} · {row.original.description}
                            {row.original.notifyUser === "also" ? t("settings.alsoTellsTheUser") : row.original.notifyUser === "only" ? t("settings.tellsOnlyTheUser") : ""}
                        </p>
                    </div>
                </div>
            ),
        },
        {
            id: "goesTo",
            header: t("settings.goesTo"),
            enableSorting: false,
            cell: ({ row }) => <div className="w-64"><GoesTo event={row.original} channels={channelsOf(row.original)} /></div>,
        },
        ...(reminders ? [{
            id: "reminder",
            header: t("settings.reminder"),
            enableSorting: false,
            cell: ({ row }) => <span className={cn("text-sm", (!row.original.enabled || !row.original.supportsReminder) && "text-muted-foreground")}>{row.original.enabled ? reminderText(row.original, t) : "-"}</span>,
        } satisfies ColumnDef<NotificationEventRow>] : []),
        {
            id: "enabled",
            header: t("common.onState"),
            accessorFn: (event) => (event.enabled ? 1 : 0),
            cell: ({ row }) => (
                <Switch
                    checked={row.original.enabled}
                    onCheckedChange={(checked) => handlers.onSwitch?.(row.original, checked)}
                    disabled={!handlers.onSwitch || switching === row.original.id}
                    aria-label={t("settings.report", { name: row.original.name })}
                />
            ),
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
