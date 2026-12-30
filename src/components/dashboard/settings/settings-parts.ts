import { english, localized } from "@/i18n/translate";
import {
    ArchiveRestore,
    Bell,
    Database,
    EyeOff,
    FileCog,
    Gauge,
    History,
    KeyRound,
    ListChecks,
    Lock,
    LogIn,
    SlidersHorizontal,
    type LucideIcon,
} from "lucide-react";

/**
 * The parts of the Settings page as plain data: where each sits in the navigation, what its head
 * says and which settings the search finds in it. A part of the open tenant, Recently deleted, is
 * a part of Settings with one tenant and of the tenant settings with more.
 */

export type SettingsPartId =
    | "general"
    | "tasks"
    | "notifications"
    | "retention"
    | "database"
    | "recently-deleted"
    | "config-backup"
    | "sign-in"
    | "passwords"
    | "https"
    | "rate-limits"
    | "privacy";

export interface SettingsPart {
    id: SettingsPartId;
    label: string;
    /** The line under the title of the part. */
    description: string;
    icon: LucideIcon;
    /**
     * Belongs to the open tenant rather than to the instance. With one tenant it is a part of
     * Settings like the others, with more it is a part of the tenant settings and the settings of
     * the instance leave it out.
     */
    tenant?: boolean;
}

/** Recently deleted, a part of Settings with one tenant and of the tenant settings with more. */
export const localizedRecentlyDeletedPart = localized((t) => ({
    id: "recently-deleted",
    label: t("nav.trash"),
    icon: ArchiveRestore,
    description: t("settings.keysSavedLoginsConnectionsJobsAnd"),
    tenant: true,
} as const satisfies SettingsPart));
export const RECENTLY_DELETED_PART = localizedRecentlyDeletedPart(english);

export interface SettingsGroup {
    label: string;
    parts: SettingsPart[];
}

export const localizedSettingsGroups = localized<SettingsGroup[]>((t) => [
    {
        label: t("common.systemSection"),
        parts: [
            { id: "general", label: t("common.general"), icon: SlidersHorizontal, description: t("settings.whatThisDBackupIsCalledWhose") },
            { id: "tasks", label: t("common.systemTasks"), icon: ListChecks, description: t("settings.whatDBackupDoesByItselfEach") },
            { id: "notifications", label: t("history.notify"), icon: Bell, description: t("settings.whichEventsDBackupReportsAndWhere") },
        ],
    },
    {
        label: t("common.data"),
        parts: [
            { id: "retention", label: t("settings.dataRetention"), icon: History, description: t("settings.howLongDBackupKeepsItsOwn") },
            { id: "database", label: t("common.database"), icon: Database, description: t("settings.theSQLiteDatabaseWithTheConfiguration") },
            localizedRecentlyDeletedPart(t),
            { id: "config-backup", label: t("common.configurationBackup"), icon: FileCog, description: t("settings.theWholeDatabaseOfDBackupAs") },
        ],
    },
    {
        label: t("common.security"),
        parts: [
            { id: "sign-in", label: t("common.signIn"), icon: LogIn, description: t("settings.whatTheLoginPageShowsHow") },
            { id: "passwords", label: t("settings.passwords"), icon: KeyRound, description: t("settings.whatANewPasswordNeedsFor") },
            { id: "https", label: "HTTPS", icon: Lock, description: t("settings.theCertificateDBackupAnswersWith") },
            { id: "rate-limits", label: t("settings.rateLimits"), icon: Gauge, description: t("settings.howManyRequestsOneAddressMay") },
            { id: "privacy", label: t("settings.privacy"), icon: EyeOff, description: t("settings.whatDBackupWritesBesideYourBackups") },
        ],
    },
]);
export const SETTINGS_GROUPS = localizedSettingsGroups(english);

export const localizedSettingsParts = localized<SettingsPart[]>((t) => localizedSettingsGroups(t).flatMap((group) => group.parts));
export const SETTINGS_PARTS = localizedSettingsParts(english);

/** Whether a part belongs to the open tenant, which the settings of the instance leave out with more than one tenant. */
export function isTenantPart(id: string, t = english): boolean {
    return localizedSettingsParts(t).some((part) => part.id === id && part.tenant);
}

/** The groups of the Settings page, without the parts of the tenant when it does not offer them. */
export function settingsGroups(withTenantParts: boolean, t = english): SettingsGroup[] {
    if (withTenantParts) return localizedSettingsGroups(t);
    return localizedSettingsGroups(t).map((group) => ({ ...group, parts: group.parts.filter((part) => !part.tenant) })).filter((group) => group.parts.length > 0);
}

export function partOf(id: SettingsPartId, t = english): SettingsPart {
    return localizedSettingsParts(t).find((part) => part.id === id) ?? localizedSettingsParts(t)[0];
}

/** The tabs of the page before its parts, which old links and bookmarks still open. */
const OLD_TABS: Record<string, SettingsPartId> = {
    general: "general",
    notifications: "notifications",
    tasks: "tasks",
    config: "config-backup",
    ratelimits: "rate-limits",
    certificate: "https",
    privacy: "privacy",
};

/** The part an address opens, from `?part=` or an old `?tab=`, none when it names neither. */
export function partFromAddress(part: string | null, tab: string | null, t = english): SettingsPartId | null {
    if (part && localizedSettingsParts(t).some((entry) => entry.id === part)) return part as SettingsPartId;
    if (tab && tab in OLD_TABS) return OLD_TABS[tab];
    return null;
}
