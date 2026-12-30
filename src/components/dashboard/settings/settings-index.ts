import { english, localized } from "@/i18n/translate";
import { retentionSettings } from "@/i18n/retention";
import { localizedSettingsParts, SETTINGS_PARTS, type SettingsPartId } from "./settings-parts";

/**
 * Every setting the search of the Settings page finds, in the words of its part. A result opens
 * its part and marks the row whose `data-setting` is its id, a task opens its Edit dialog.
 */

export interface SettingEntry<Id extends string = SettingsPartId> {
    part: Id;
    /** `data-setting` of its row, `task:<id>` for a task, `event:<id>` for a notification event, or the id of the part for the part itself. */
    id: string;
    label: string;
    text: string;
}

const localizedSettings = localized<SettingEntry[]>((t) => [
    { part: "general", id: "general.name", label: t("common.name"), text: t("settings.theNameOnTopOfThe") },
    { part: "general", id: "general.timezone", label: t("common.timeZone"), text: t("settings.schedulesFileNamesTheRetentionAndSettingsIndex") },
    { part: "general", id: "general.runs", label: t("settings.runsAtTheSameTime"), text: t("settings.backupsRestoresAndIntegrityChecksShare") },
    { part: "general", id: "general.stuck", label: t("settings.failARunThatStopsReporting"), text: t("settings.theSystemTaskStuckRunWatchdog") },
    { part: "general", id: "general.max-run", label: t("settings.failARunThatTakesLonger"), text: t("settings.endsARunThatHoldsIts") },
    { part: "general", id: "general.health-interval", label: t("settings.checkHealthyConnectionsEvery"), text: t("settings.howOftenAConnectionThatPassed") },
    { part: "general", id: "general.health-spread", label: t("settings.spreadTheHealthChecksOverThe"), text: t("settings.eachConnectionGetsASecondOf") },
    { part: "general", id: "general.health-window", label: t("settings.healthCheckWindow"), text: t("settings.theSecondsOfTheMinuteThe") },
    { part: "general", id: "general.updates", label: t("settings.lookForNewVersions"), text: t("settings.asksGitHubForTheNewestRelease") },
    { part: "general", id: "general.quick-setup", label: t("settings.showQuickSetupInTheSidebar"), text: t("settings.itShowsByItselfWhileNo") },
    { part: "notifications", id: "notifications.events", label: t("common.defaultChannels"), text: t("settings.whereEveryEventGoesUnlessIt") },
    ...retentionSettings(t).map((setting): SettingEntry => ({ part: "retention", id: `retention.${setting.id}`, label: setting.label, text: setting.description })),
    { part: "database", id: "database.optimize", label: t("settings.optimize"), text: t("settings.rebuildsTheDatabaseFileWithoutIts") },
    { part: "database", id: "database.download", label: t("settings.downloadTheDatabase"), text: t("settings.aCopyOfTheWholeDatabase") },
    { part: "config-backup", id: "config.enabled", label: t("settings.backUpTheConfiguration"), text: t("settings.onItsScheduleToItsDestination") },
    { part: "config-backup", id: "config.destination", label: t("job.destination"), text: t("settings.whereTheConfigurationBackupGoes") },
    { part: "config-backup", id: "config.key", label: t("vault.key"), text: t("settings.theKeyTheConfigurationBackupIs") },
    { part: "config-backup", id: "config.schedule", label: t("job.schedule"), text: t("settings.whenTheConfigurationBackupRuns") },
    { part: "config-backup", id: "config.keeps", label: t("common.keeps"), text: t("settings.howManyConfigurationBackupsStayAt") },
    { part: "config-backup", id: "config.history", label: t("settings.includeTheHistory"), text: t("settings.runsLogsTheAuditLogAndSettingsIndex") },
    { part: "config-backup", id: "config.restore", label: t("settings.restoreFromAFile"), text: t("settings.bringsBackConnectionsJobsUsersAnd") },
    { part: "sign-in", id: "signin.look", label: t("common.loginPage"), text: t("settings.theLogosOfDBackupOrA") },
    { part: "sign-in", id: "signin.sessions", label: t("settings.sessionsLast"), text: t("settings.howLongSomeoneStaysSignedIn") },
    { part: "sign-in", id: "signin.passkey", label: t("common.signInWithAPasskey"), text: t("settings.thePasskeyButtonOnTheLogin") },
    { part: "sign-in", id: "signin.password", label: t("settings.signInWithAPassword"), text: t("settings.dISABLEEMAILLOGINOnTheContainer") },
    { part: "sign-in", id: "signin.providers", label: t("common.signInProviders"), text: t("settings.openIDConnectProvidersLikeAuthentikUnder") },
    { part: "passwords", id: "passwords.level", label: t("settings.strength"), text: t("settings.basicStandardStrongOrRulesOf") },
    { part: "passwords", id: "passwords.length", label: t("settings.minimumLength"), text: t("settings.howManyCharactersANewPassword") },
    { part: "passwords", id: "passwords.upper", label: t("settings.upperCaseLetters"), text: t("settings.aNewPasswordNeedsAtLeast") },
    { part: "passwords", id: "passwords.lower", label: t("settings.lowerCaseLetters"), text: t("settings.aNewPasswordNeedsAtLeast") },
    { part: "passwords", id: "passwords.digits", label: t("settings.numbers"), text: t("settings.aNewPasswordNeedsAtLeastSettingsIndex") },
    { part: "passwords", id: "passwords.special", label: t("settings.specialCharacters"), text: t("settings.howManyCharactersLikeOrA") },
    { part: "passwords", id: "passwords.name", label: t("settings.notTheNameOrTheEmail"), text: t("settings.aNewPasswordMayNotContain") },
    { part: "https", id: "https.certificate", label: t("settings.certificate"), text: t("settings.whoItIsIssuedToUntil") },
    { part: "https", id: "https.upload", label: t("settings.uploadCertificate"), text: t("settings.yourOwnCertificateAndItsPrivate") },
    { part: "https", id: "https.self-signed", label: t("settings.makeANewSelfSignedOne"), text: t("settings.aNewSelfSignedCertificateFor") },
    { part: "rate-limits", id: "rate.auth", label: t("settings.signInRequests"), text: t("settings.slowsDownGuessingPasswordsOnThe") },
    { part: "rate-limits", id: "rate.api", label: t("settings.readsThroughTheAPI"), text: t("settings.everyGETToApiFromThe") },
    { part: "rate-limits", id: "rate.mutation", label: t("settings.changesThroughTheAPI"), text: t("settings.everyPOSTPUTAndDELETETo") },
    { part: "privacy", id: "privacy.actor", label: t("settings.nameWhoStartedABackupIn"), text: t("settings.theMetaJsonBesideEachBackup") },
]);

type Named = { id: string; name: string; description: string };

/**
 * The settings with the tasks and the notification events, which the page knows only from its
 * model, and the parts themselves. The parts of the open tenant, like Recently deleted, only with
 * `withTenantParts`, since with more than one tenant they are parts of the tenant settings.
 */
export function settingsIndex(tasks: Named[], events: Named[] = [], withTenantParts = false, t = english): SettingEntry[] {
    return [
        ...localizedSettingsParts(t).filter((part) => withTenantParts || !part.tenant).map((part): SettingEntry => ({ part: part.id, id: part.id, label: part.label, text: part.description })),
        ...localizedSettings(t),
        ...tasks.map((task): SettingEntry => ({ part: "tasks", id: `task:${task.id}`, label: t.schema(task.name), text: t.schema(task.description) })),
        ...events.map((event): SettingEntry => ({ part: "notifications", id: `event:${event.id}`, label: t.schema(event.name), text: t.schema(event.description) })),
    ];
}

export interface SettingsSearch<Id extends string = SettingsPartId> {
    hits: SettingEntry<Id>[];
    /** Hits per part, for the navigation. */
    counts: Partial<Record<Id, number>>;
}

/** The words of a text or a search, in lower case. */
export function wordsOf(text: string): string[] {
    return text.toLowerCase().match(/[a-z0-9]+|\p{Script=Han}+/gu) ?? [];
}

/** Chinese phrases may start anywhere. Prefix matching keeps "backup" from finding "DBackup". */
export function matchesTerms(text: string, terms: string[]): boolean {
    const words = wordsOf(text);
    return terms.length > 0 && terms.every((term) => /\p{Script=Han}/u.test(term)
        ? words.some((word) => word.includes(term))
        : words.some((word) => word.startsWith(term)));
}

/** All terms must match the label or description. List the results in page order. */
export function searchSettings<Id extends string = SettingsPartId>(
    index: SettingEntry<Id>[],
    term: string,
    parts: readonly Id[] = SETTINGS_PARTS.map((part) => part.id) as readonly string[] as readonly Id[]
): SettingsSearch<Id> {
    const terms = wordsOf(term);
    const counts: Partial<Record<Id, number>> = {};
    if (terms.length === 0) return { hits: [], counts };
    const order = new Map(parts.map((part, position) => [part, position]));
    const hits = index
        .filter((entry) => matchesTerms(`${entry.label} ${entry.text}`, terms))
        .sort((a, b) => (order.get(a.part) ?? 0) - (order.get(b.part) ?? 0));
    for (const hit of hits) counts[hit.part] = (counts[hit.part] ?? 0) + 1;
    return { hits, counts };
}
