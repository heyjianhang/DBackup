"use client";

import { useTranslations } from "@/i18n/client";
import { useMemo } from "react";
import Link from "next/link";
import { ArrowUpRight, Globe } from "lucide-react";
import { saveTenantDefaultChannelsAction, saveTenantNotificationEventsAction, sendTenantTestNotificationAction } from "@/app/actions/tenant/tenant-settings";
import { NotificationsApiProvider, type NotificationsApi } from "@/components/dashboard/settings/notification-api";
import { NotificationsPart } from "@/components/dashboard/settings/notifications-part";
import { PartFrame } from "@/components/dashboard/settings/settings-frame";
import { Button } from "@/components/ui/button";
import type { TenantSettingsModel } from "@/services/tenant/tenant-settings-model";

/**
 * The Notifications part saving into the settings of the tenant the page shows, which each action
 * names, so a switch in another tab never saves into the tenant opened there.
 */
function tenantNotificationsApi(tenantId: string): NotificationsApi {
    return {
        // Reminders and mails to a person are the platform's, so only the switch and the channels go along.
        saveEvents: (eventIds, patch) => saveTenantNotificationEventsAction(tenantId, eventIds, { enabled: patch.enabled, channels: patch.channels }),
        saveDefaults: (channelIds) => saveTenantDefaultChannelsAction(tenantId, channelIds),
        sendTest: (eventId) => sendTenantTestNotificationAction(tenantId, eventId),
    };
}

interface TenantNotificationsPartProps {
    model: TenantSettingsModel;
    openEventId: string | null;
    onOpened: () => void;
}

/**
 * Where the events of the open tenant go: its own channels, its default ones and every event of
 * its own data with a switch, like the Notifications of the platform. The home tenant hears about
 * its data through the notifications of the platform, which this part leads to.
 */
export function TenantNotificationsPart({ model, openEventId, onOpened }: TenantNotificationsPartProps) {
    const t = useTranslations();
    const api = useMemo(() => tenantNotificationsApi(model.tenant.id), [model.tenant.id]);
    if (!model.notifications) {
        return (
            <PartFrame part="tenant-notifications">
                <div data-setting="tenant-notifications.events" className="flex max-w-2xl flex-col gap-3 rounded-lg border bg-muted/30 p-4 sm:flex-row sm:items-start">
                    <Globe className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <div className="min-w-0 flex-1 space-y-1 text-sm">
                        <p className="font-medium">{model.tenant.name} {t("tenantsettings.reportsThroughTheNotificationsOfThe")}</p>
                        <p className="text-muted-foreground">
                            {t("tenantsettings.theHomeTenantHoldsWhatThe")}
                        </p>
                    </div>
                    {model.isPlatformAdmin && (
                        <Button variant="outline" size="sm" className="w-full sm:w-auto" asChild>
                            <Link href="/dashboard/platform/settings?part=notifications">
                                {t("tenantsettings.openThem")}
                                <ArrowUpRight />
                            </Link>
                        </Button>
                    )}
                </div>
            </PartFrame>
        );
    }

    return (
        <NotificationsApiProvider api={api}>
            <NotificationsPart model={model.notifications} openEventId={openEventId} onOpened={onOpened} part="tenant-notifications" />
        </NotificationsApiProvider>
    );
}
