import { english, localized } from "@/i18n/translate";
import type { SettingEntry } from "@/components/dashboard/settings/settings-index";
import { localizedProfileParts, type ProfilePartId } from "./profile-parts";

/**
 * Every setting the search of the Profile page finds, in the words of its part. A result opens its
 * part and marks the row whose `data-setting` is its id.
 */
const localizedSettings = localized<SettingEntry<ProfilePartId>[]>((t) => [
    { part: "account", id: "profile.picture", label: t("common.picture"), text: t("profile.shownInTheSidebarAndBeside") },
    { part: "account", id: "profile.name", label: t("common.name"), text: t("profile.shownInTheAuditLogAnd") },
    { part: "account", id: "profile.email", label: t("common.email"), text: t("profile.youSignInWithIt") },
    { part: "account", id: "profile.access", label: t("profile.yourAccess"), text: t("profile.whatYourGroupLetsYouDo") },
    { part: "security", id: "profile.password", label: t("common.password"), text: t("profile.changeThePasswordYouSignIn") },
    { part: "security", id: "profile.authenticator", label: t("common.authenticatorApp"), text: t("profile.aCodeFromAnAppAs") },
    { part: "security", id: "profile.passkey-factor", label: t("profile.aPasskeyCountsAsTheSecond"), text: t("profile.thePasswordAndAPasskeyInstead") },
    { part: "security", id: "profile.passkeys", label: t("profile.passkeys"), text: t("profile.signInWithAFingerprintA") },
    { part: "security", id: "profile.providers", label: t("common.signInProviders"), text: t("profile.singleSignOnAccountsLinkedTo") },
    { part: "appearance", id: "profile.theme", label: t("common.theme"), text: t("profile.lightDarkOrTheOneOf") },
    { part: "colors", id: "profile.colors", label: t("profile.colorsOfTheTasks"), text: t("profile.addEditPickFilterWarningDelete") },
    { part: "dates", id: "profile.timezone", label: t("common.timeZone"), text: t("profile.theClockEveryDateAndTime") },
    { part: "dates", id: "profile.date", label: t("profile.dateFormat"), text: t("profile.howADateReadsLike30") },
    { part: "dates", id: "profile.time", label: t("profile.timeFormat"), text: t("profile.howATimeReadsLike14") },
    { part: "tables", id: "profile.rows", label: t("common.rowsPerPage"), text: t("profile.howManyRowsATableShows") },
    { part: "tables", id: "profile.density", label: t("common.rowHeight"), text: t("profile.compactFitsMoreRowsOnThe") },
    { part: "runs", id: "profile.open-run", label: t("common.openTheRun"), text: t("profile.showsItsLiveLogRightAway") },
]);

/** The settings of the profile and its parts. */
export function profileIndex(t = english): SettingEntry<ProfilePartId>[] {
    return [...localizedProfileParts(t).map((part): SettingEntry<ProfilePartId> => ({ part: part.id, id: part.id, label: part.label, text: part.description })), ...localizedSettings(t)];
}
