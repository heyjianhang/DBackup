import { english, localized } from "@/i18n/translate";
import { Bell, ImageIcon, type LucideIcon } from "lucide-react";
import type { SettingEntry } from "@/components/dashboard/settings/settings-index";
import { localizedRecentlyDeletedPart } from "@/components/dashboard/settings/settings-parts";
import type { PartState } from "@/components/dashboard/settings/settings-states";
import type { TenantSettingsModel } from "@/services/tenant/tenant-settings-model";
import { TENANT_EVENT_DEFINITIONS } from "@/lib/notifications/tenant-events";

/**
 * The parts of the tenant settings as plain data: the name and logo of the open tenant, where its
 * own events go and what was deleted in it lately. With more than one tenant they are Settings
 * under Administration.
 */

export type TenantSettingsPartId = "profile" | "tenant-notifications" | "recently-deleted";

export interface TenantSettingsPart {
    id: TenantSettingsPartId;
    label: string;
    description: string;
    icon: LucideIcon;
}

export const localizedTenantSettingsParts = localized<TenantSettingsPart[]>((t) => [
    { id: "profile", label: t("tenantsettings.nameAndLogo"), icon: ImageIcon, description: t("tenantsettings.howTheTenantShowsInDBackup") },
    { id: "tenant-notifications", label: t("history.notify"), icon: Bell, description: t("tenantsettings.whichChannelsOfTheTenantHear") },
    // The same part as Recently deleted of Settings with one tenant, with the same address.
    { id: localizedRecentlyDeletedPart(t).id, label: localizedRecentlyDeletedPart(t).label, icon: localizedRecentlyDeletedPart(t).icon, description: localizedRecentlyDeletedPart(t).description },
]);
export const TENANT_SETTINGS_PARTS = localizedTenantSettingsParts(english);

export const localizedTenantSettingsPartIds = localized((t) => localizedTenantSettingsParts(t).map((part) => part.id));
export const TENANT_SETTINGS_PART_IDS = localizedTenantSettingsPartIds(english);

/** The parts under one heading, the name of the tenant. */
export function tenantSettingsGroups(tenantName: string, t = english) {
    return [{ label: tenantName, parts: localizedTenantSettingsParts(t) }];
}

export function tenantPartOf(id: string, t = english): TenantSettingsPart {
    return localizedTenantSettingsParts(t).find((part) => part.id === id) ?? localizedTenantSettingsParts(t)[0];
}

/** The part an address opens, none when `?part=` names no part of the tenant settings. */
export function tenantPartFromAddress(part: string | null, t = english): TenantSettingsPartId | null {
    return part && localizedTenantSettingsParts(t).some((entry) => entry.id === part) ? (part as TenantSettingsPartId) : null;
}

const localizedSettings = localized<SettingEntry<TenantSettingsPartId>[]>((t) => [
    { part: "profile", id: "tenant.name", label: t("common.name"), text: t("tenantsettings.whatTheTenantIsCalledIn") },
    { part: "profile", id: "tenant.logo", label: t("tenantsettings.logo"), text: t("tenantsettings.aPNGJPGGIFOrWebP") },
    { part: "tenant-notifications", id: "tenant-notifications.events", label: t("common.defaultChannels"), text: t("tenantsettings.whereEveryEventOfTheTenant") },
]);

/** Every setting the search of the tenant settings finds, the events of the tenant included. */
export function tenantSettingsIndex(t = english): SettingEntry<TenantSettingsPartId>[] {
    return [
        ...localizedTenantSettingsParts(t).map((part): SettingEntry<TenantSettingsPartId> => ({ part: part.id, id: part.id, label: part.label, text: part.description })),
        ...localizedSettings(t),
        ...TENANT_EVENT_DEFINITIONS.map((event): SettingEntry<TenantSettingsPartId> => ({ part: "tenant-notifications", id: `event:${event.id}`, label: t.schema(event.name), text: t.schema(event.description) })),
    ];
}

/** The state beside each part: whether a logo is set, how many channels hear about the tenant, and how much waits in Recently deleted. */
export function tenantPartStates(model: TenantSettingsModel, t = english): Partial<Record<TenantSettingsPartId, PartState>> {
    const states: Partial<Record<TenantSettingsPartId, PartState>> = {};
    if (model.tenant.logo) states.profile = { text: t("tenantsettings.logoSet") };
    if (model.trash.rows.length > 0) states["recently-deleted"] = { text: String(model.trash.rows.length) };
    const notifications = model.notifications;
    if (!notifications) {
        states["tenant-notifications"] = { text: t("common.platform") };
        return states;
    }
    const known = new Set(notifications.channels.map((channel) => channel.id));
    const nowhere = notifications.events.filter((event) => event.enabled && (event.channels ?? notifications.defaultChannels).every((id) => !known.has(id))).length;
    const count = notifications.channels.length;
    states["tenant-notifications"] = count === 0
        ? { text: t("tenantsettings.noChannel"), tone: "warning" }
        : nowhere > 0
          ? { text: nowhere === 1 ? t("common.1GoesNowhere") : t("common.goNowhere", { nowhere }), tone: "warning" }
          : { text: count === 1 ? t("common.1Channel") : t("common.channelsJobPartNotifications", { count }) };
    return states;
}
