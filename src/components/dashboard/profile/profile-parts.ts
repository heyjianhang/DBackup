import { english, localized } from "@/i18n/translate";
import { Clock3, MonitorSmartphone, Palette, Play, Rows3, ShieldCheck, Sun, UserRound, type LucideIcon } from "lucide-react";

/**
 * The parts of the Profile page as plain data: where each sits in the navigation and what its head
 * says. The page is built like Settings, see `settings-frame.tsx`.
 */

export type ProfilePartId = "account" | "security" | "sessions" | "appearance" | "colors" | "dates" | "tables" | "runs";

export interface ProfilePart {
    id: ProfilePartId;
    label: string;
    /** The line under the title of the part. */
    description: string;
    icon: LucideIcon;
}

export const localizedProfileGroups = localized<{ label: string; parts: ProfilePart[] }[]>((t) => [
    {
        label: t("common.you"),
        parts: [
            { id: "account", label: t("common.account"), icon: UserRound, description: t("profile.whoYouAreInDBackupYour") },
            { id: "security", label: t("common.security"), icon: ShieldCheck, description: t("profile.howYouSignInYourPassword") },
            { id: "sessions", label: t("common.sessions"), icon: MonitorSmartphone, description: t("profile.everyBrowserYouAreSignedIn") },
        ],
    },
    {
        label: t("profile.look"),
        parts: [
            { id: "appearance", label: t("profile.appearance"), icon: Sun, description: t("profile.lightDarkOrWhateverYourSystem") },
            { id: "colors", label: t("common.colors"), icon: Palette, description: t("profile.theColorOfEachTaskIn") },
            { id: "dates", label: t("profile.datesAndTimes"), icon: Clock3, description: t("profile.howEveryDateAndTimeReads") },
            { id: "tables", label: t("common.tables"), icon: Rows3, description: t("profile.whatEveryTableStartsWithA") },
        ],
    },
    {
        label: t("common.behavior"),
        parts: [{ id: "runs", label: t("history.runs"), icon: Play, description: t("profile.whatHappensAfterRunNow") }],
    },
]);
export const PROFILE_GROUPS = localizedProfileGroups(english);

export const localizedProfileParts = localized<ProfilePart[]>((t) => localizedProfileGroups(t).flatMap((group) => group.parts));
export const PROFILE_PARTS = localizedProfileParts(english);

export function profilePartOf(id: string, t = english): ProfilePart {
    return localizedProfileParts(t).find((part) => part.id === id) ?? localizedProfileParts(t)[0];
}

/** The tabs of the page before its parts, which old links and bookmarks still open. */
const OLD_TABS: Record<string, ProfilePartId> = {
    profile: "account",
    appearance: "appearance",
    preferences: "tables",
    security: "security",
    sessions: "sessions",
    sso: "security",
};

/** The part an address opens, from `?part=` or an old `?tab=`, none when it names neither. */
export function profilePartFromAddress(part: string | null, tab: string | null, t = english): ProfilePartId | null {
    if (part && localizedProfileParts(t).some((entry) => entry.id === part)) return part as ProfilePartId;
    if (tab && tab in OLD_TABS) return OLD_TABS[tab];
    return null;
}
