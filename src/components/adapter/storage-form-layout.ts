import { english } from "@/i18n/translate";
import type { AdapterDefinition } from "@/lib/adapters/definitions";
import { PREFIXED_SSH_KEYS } from "@/lib/adapters/ssh-key-convention";
import { transferConcurrencyRange } from "@/lib/adapters/transfer-concurrency";
import { STORAGE_ROLES, type StorageRole } from "@/lib/core/storage-roles";
import { credentialManagedKeys, loginRequired, requiredKeys } from "./connection-form-schema";
import { AUTHORIZED_KEY, LOGIN_KEY, NAME_KEY, SSH_LOGIN_KEY, type SectionLayout } from "./connection-form-layout";
import { VERIFY_HOST_KEY } from "@/lib/transport/ssh-endpoint";
import { STORAGE_ADVANCED_KEYS, STORAGE_CONFIG_KEYS, STORAGE_CONNECTION_KEYS, STORAGE_LOCATION_KEYS } from "./form-constants";

/** Keys another part of the form owns, or that nobody types in: the speed fields and the SSH login. */
const OWNED_ELSEWHERE = new Set([
    "connectionMode", "sshHost", "sshPort", ...PREFIXED_SSH_KEYS, VERIFY_HOST_KEY,
    "maxConcurrentFiles", "uploadConcurrency", "uploadPartSizeMb",
]);

/** A cloud drive, whose login is an OAuth app that still has to be let in. */
export function isOAuthAdapter(adapter: AdapterDefinition): boolean {
    return adapter.credentials?.primary === "OAUTH";
}

/** What goes into the speed part: whole files at once for a source, parts of one upload for a destination. */
export function speedKeys(adapter: AdapterDefinition, role: StorageRole): string[] {
    if (role === STORAGE_ROLES.SOURCE) return transferConcurrencyRange(adapter.id).max > 1 ? ["maxConcurrentFiles"] : [];
    return adapter.multipartUpload ? ["uploadConcurrency", "uploadPartSizeMb"] : [];
}

/** The keys of this adapter that the user types in, from a list and in its order. */
function fieldsOf(adapter: AdapterDefinition, keys: readonly string[]): string[] {
    const shape = adapter.configSchema.shape as Record<string, unknown>;
    const managed = credentialManagedKeys(adapter);
    return keys.filter((key) => key in shape && !managed.has(key));
}

/**
 * Where the storage is and how to reach it: the connection keys of `form-constants.ts`,
 * without the ones a login profile fills in.
 */
export function storageReachKeys(adapter: AdapterDefinition): string[] {
    // The host key switch belongs to the SSH login: for SFTP and rsync that is the connection
    // itself, an adapter with an SSH mode shows it in its SSH part instead.
    const hasMode = "connectionMode" in (adapter.configSchema.shape as Record<string, unknown>);
    return fieldsOf(adapter, STORAGE_CONNECTION_KEYS).filter((key) => !(hasMode && key === VERIFY_HOST_KEY));
}

/**
 * The settings with a working default. Besides the lists, any key of the schema that no part
 * claims lands here, so a field added to an adapter is never left out of the form.
 */
function optionKeys(adapter: AdapterDefinition, role: StorageRole, claimed: Set<string>): string[] {
    const listed = fieldsOf(adapter, [...STORAGE_CONFIG_KEYS.filter((key) => !STORAGE_LOCATION_KEYS.includes(key)), ...STORAGE_ADVANCED_KEYS]);
    const unlisted = fieldsOf(adapter, Object.keys(adapter.configSchema.shape as Record<string, unknown>))
        .filter((key) => !claimed.has(key) && !listed.includes(key) && !OWNED_ELSEWHERE.has(key) && key !== "useVss");
    // A shadow copy is only ever read from, so only a directory source offers it.
    const snapshot = role === STORAGE_ROLES.SOURCE ? fieldsOf(adapter, ["useVss"]) : [];
    return [...listed, ...unlisted, ...snapshot];
}

/**
 * The parts of the form for a storage connection, for its role and the mode picked so far.
 *
 * The role changes what the form offers. Only a destination is checked for integrity and
 * uploads in parts, and only a source reads many files at once or from a shadow copy.
 */
export function storageLayout(adapter: AdapterDefinition, config: Record<string, unknown>, role: StorageRole, t = english): SectionLayout[] {
    const shape = adapter.configSchema.shape as Record<string, unknown>;
    const hasMode = "connectionMode" in shape;
    const mode = hasMode ? config.connectionMode : "direct";
    const reach = storageReachKeys(adapter);
    const login = adapter.credentials?.primary ? [LOGIN_KEY] : [];
    const expectedLogin = loginRequired(adapter) ? [LOGIN_KEY] : [];
    const oauth = isOAuthAdapter(adapter) ? [AUTHORIZED_KEY] : [];

    const connection: SectionLayout = {
        id: "connection",
        label: t("common.connection"),
        keys: hasMode ? [NAME_KEY, "connectionMode"] : [NAME_KEY],
        expects: hasMode ? [NAME_KEY, "connectionMode"] : [NAME_KEY],
    };
    if (mode === "direct") {
        connection.description = oauth.length > 0
            ? t("adapter.theAppDBackupSignsInTo", { name: adapter.name })
            : t("adapter.whereTheStorageIsAndHow");
        connection.keys.push(...reach, ...login, ...oauth);
        connection.expects.push(...requiredKeys(adapter, reach), ...expectedLogin, ...oauth);
    } else {
        connection.description = t("adapter.whatToCallItAndHow");
    }

    const sections: SectionLayout[] = [connection];

    // Over SSH the storage is described as the SSH server sees it, like a database is.
    if (mode === "ssh") {
        const isDocker = adapter.id === "docker-volume";
        sections.push(
            {
                id: "ssh",
                label: t("adapter.sSHServer"),
                description: isDocker ? t("adapter.dBackupLogsInHereAndReachesStorageFormLayout") : t("adapter.dBackupLogsInHereAndReachesStorageFormLayoutAlt"),
                keys: ["sshHost", "sshPort", SSH_LOGIN_KEY],
                expects: ["sshHost", SSH_LOGIN_KEY],
            },
            {
                id: "service",
                label: isDocker ? "Docker" : adapter.name,
                description: t("adapter.asSeenFromTheSSHServerStorageFormLayout"),
                keys: reach,
                expects: requiredKeys(adapter, reach),
            },
        );
    }

    const location = fieldsOf(adapter, STORAGE_LOCATION_KEYS);
    if (location.length > 0) {
        sections.push({
            id: "location",
            label: t("adapter.location"),
            description: role === STORAGE_ROLES.SOURCE
                ? t("adapter.theFolderDirectorySourcesStartFrom")
                : t("adapter.theFolderBackupsGoToEvery"),
            keys: location,
            expects: requiredKeys(adapter, location),
        });
    }

    const options = optionKeys(adapter, role, new Set([...reach, ...location]));
    if (options.length > 0) {
        sections.push({ id: "options", label: t("adapter.options"), description: t("adapter.onlyNeededWhenTheDefaultsDo"), keys: options, expects: [] });
    }

    const speed = speedKeys(adapter, role);
    if (speed.length > 0) {
        sections.push({ id: "speed", label: t("adapter.speed"), description: t("adapter.howMuchDBackupMovesAtOnce"), keys: speed, expects: [] });
    }

    sections.push({ id: "behavior", label: t("common.behavior"), keys: [], expects: [] });
    return sections;
}
