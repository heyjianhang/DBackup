"use client";

import { useTranslations } from "@/i18n/client";
import { english, localized } from "@/i18n/translate";
import { useId } from "react";
import { useFormContext } from "react-hook-form";
import { TriangleAlert } from "lucide-react";
import type { AdapterDefinition } from "@/lib/adapters/definitions";
import { STORAGE_ROLES, supportsStorageRole, type StorageRole } from "@/lib/core/storage-roles";
import { locationBrowseOf } from "@/lib/adapters/location-browse";
import { CloudFolderField } from "./cloud-folder-field";
import { ConfigField, ConfigSwitches, HostPortFields, LoginField, NameField, isBooleanSchema } from "./connection-form-fields";
import type { SectionId } from "./connection-form-layout";
import { ChoiceCards, ModeChoice, type ModeOption } from "./connection-mode-choice";
import { LocationFolderField } from "./location-folder-field";
import { OAuthAuthorization } from "./oauth-authorization";
import { HealthIntervalField } from "./health-interval-field";
import { SwitchList, SwitchRow } from "./setting-switches";
import { SnapshotSwitch } from "./snapshot-switch";
import { SshTestButton } from "./ssh-test-button";
import { HostKeySwitch } from "./ssh-host-key";
import { VERIFY_HOST_KEY } from "@/lib/transport/ssh-endpoint";
import { localizedPlatformAdminOnly, useMayReachServer } from "./host-local-access";
import { isOAuthAdapter, storageReachKeys } from "./storage-form-layout";
import { ParallelTransfersField, ParallelUploadFields } from "./storage-speed-fields";
import type { ConnectionSectionProps } from "./use-connection-form";

/** Names that read better than the ones made from the keys. */
const localizedLabels = localized<Record<string, string>>((t) => ({
    basePath: t("job.folder"),
    accountId: t("adapter.accountID"),
    jurisdiction: t("adapter.bucketJurisdiction"),
    address: t("adapter.share"),
    url: "URL",
    socketPath: t("adapter.dockerSocket"),
    pathPrefix: t("job.folder"),
    storageClass: t("common.storageClass"),
    maxProtocol: t("adapter.highestSMBVersion"),
    options: t("adapter.extraOptions"),
    helperImage: t("adapter.helperImage"),
}));

const localizedDescriptions = localized<Record<string, string>>((t) => ({
    // "Hetzner Region" and the like say nothing the label does not.
    region: "",
    jurisdiction: t("adapter.standardEUOrFedRAMPItHas"),
    storageClass: t("adapter.sTANDARDSuitsMostBackupsTheArchive"),
    options: t("adapter.passedOnToRsync"),
}));

const localizedSwitches = localized<Record<string, { title: string; description: string }>>((t) => ({
    forcePathStyle: { title: t("adapter.pathStyleURLs"), description: t("adapter.neededByMinIOAndSomeOther") },
    tls: { title: "TLS (FTPS)", description: t("adapter.encryptTheConnectionWithFTPS") },
    trustServerCertificate: { title: t("adapter.trustTheServerCertificate"), description: t("adapter.acceptsASelfSignedOrOtherwise") },
}));

const localizedRoleOptions = localized<ModeOption[]>((t) => [
    { value: STORAGE_ROLES.DESTINATION, title: t("adapter.backupDestination"), description: t("adapter.backupsAreWrittenBelowItsFolder") },
    { value: STORAGE_ROLES.SOURCE, title: t("job.directory"), description: t("adapter.jobsBackUpFoldersPickedBelow") },
]);

function folderNote(role: StorageRole, t = english): string {
    return role === STORAGE_ROLES.SOURCE
        ? t("adapter.directorySourcesPickTheirFoldersBelow")
        : t("adapter.backupsGoBelowThisFolderOne");
}

function Field(props: { adapter: AdapterDefinition; fieldKey: string; description?: string }) {
    const t = useTranslations();
    return <ConfigField {...props} label={localizedLabels(t)[props.fieldKey]} description={props.description ?? localizedDescriptions(t)[props.fieldKey]} />;
}

function modeOptions(adapter: AdapterDefinition, mayReachServer: boolean, t = english): ModeOption[] {
    const docker = adapter.id === "docker-volume";
    return [
        {
            value: "direct",
            title: t("adapter.direct"),
            description: docker ? t("adapter.dBackupUsesTheDockerSocketOf") : t("adapter.dBackupConnectsToTheStorageItself"),
            // The Docker of the server DBackup runs on is for a platform admin alone.
            ...(docker && !mayReachServer ? { disabled: true, badge: localizedPlatformAdminOnly(t) } : {}),
        },
        {
            value: "ssh",
            title: t("adapter.overSSH"),
            description: docker ? t("adapter.dBackupLogsIntoAnotherMachineAnd") : t("adapter.dBackupLogsIntoAServerAnd"),
            beta: true,
        },
    ];
}

/** Where the storage is, in the order of its schema, with host and port side by side. */
function ReachFields({ adapter, role }: { adapter: AdapterDefinition; role: StorageRole }) {
    const t = useTranslations();
    const keys = storageReachKeys(adapter);
    return (
        <>
            {keys.map((key) => {
                if (key === "port" && keys.includes("host")) return null;
                // SFTP and rsync log in to this server, so the check of its host key sits with it.
                if (key === VERIFY_HOST_KEY) return <HostKeySwitch key={key} />;
                if (key === "host" && keys.includes("port")) return <HostPortFields key={key} adapter={adapter} hostKey="host" portKey="port" />;
                return <Field key={key} adapter={adapter} fieldKey={key} description={key === "basePath" ? folderNote(role, t) : undefined} />;
            })}
        </>
    );
}

function ConnectionPart(props: ConnectionSectionProps) {
    const t = useTranslations();
    const { adapter, storageRole } = props;
    const { watch } = useFormContext();
    const hasMode = "connectionMode" in (adapter.configSchema.shape as Record<string, unknown>);
    const mode = hasMode ? watch("config.connectionMode") : "direct";
    const oauth = isOAuthAdapter(adapter);
    const mayReachServer = useMayReachServer();

    return (
        <>
            <NameField placeholder={t("adapter.officeNAS")} />
            {hasMode && <ModeChoice fieldKey="connectionMode" label={t("adapter.howDBackupConnects")} options={modeOptions(adapter, mayReachServer, t)} />}
            {mode === "direct" && (
                <>
                    <ReachFields adapter={adapter} role={storageRole} />
                    <LoginField
                        adapter={adapter}
                        slot="primary"
                        value={props.primaryCredentialId}
                        onChange={props.onPrimaryChange}
                        label={oauth ? t("common.oAuthApp") : undefined}
                        onSelectedProfile={props.onPrimaryProfile}
                        refreshKey={props.credentialRefreshKey}
                    />
                    {oauth && (
                        <OAuthAuthorization
                            adapterId={adapter.id}
                            credentialId={props.primaryCredentialId ?? undefined}
                            authorized={props.authorized}
                            onAuthorized={props.onAuthorized}
                        />
                    )}
                </>
            )}
        </>
    );
}

function LocationPart(props: ConnectionSectionProps) {
    const t = useTranslations();
    const { adapter, storageRole } = props;
    const storageClass = useFormContext().watch("config.storageClass");
    const browse = locationBrowseOf(adapter.id);
    const archived = storageClass === "GLACIER" || storageClass === "DEEP_ARCHIVE";

    return (
        <>
            {isOAuthAdapter(adapter) ? (
                <CloudFolderField
                    adapterId={adapter.id}
                    authorized={props.authorized}
                    credentialId={props.primaryCredentialId ?? undefined}
                    description={folderNote(storageRole, t)}
                />
            ) : browse ? (
                <LocationFolderField
                    adapter={adapter}
                    browse={browse}
                    configId={props.configId}
                    primaryCredentialId={props.primaryCredentialId}
                    label={localizedLabels(t).pathPrefix}
                    description={folderNote(storageRole, t)}
                />
            ) : (
                <Field adapter={adapter} fieldKey="pathPrefix" description={folderNote(storageRole, t)} />
            )}
            <Field adapter={adapter} fieldKey="storageClass" />
            {archived && (
                <div className="flex gap-3 rounded-lg border border-warning/30 bg-warning/5 p-3 text-sm">
                    <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
                    <p>
                        <span className="font-medium">{storageClass === "DEEP_ARCHIVE" ? "Deep Archive" : "Glacier"}</span> {t("adapter.isAnArchiveClassDBackupCannot")}
                    </p>
                </div>
            )}
        </>
    );
}

function OptionsPart({ keys, ...props }: ConnectionSectionProps & { keys: string[] }) {
    const t = useTranslations();
    const { adapter } = props;
    const { watch, setValue, getValues } = useFormContext();
    const shape = adapter.configSchema.shape as Record<string, unknown>;
    const plain = keys.filter((key) => key !== "useVss");

    return (
        <>
            {plain.filter((key) => !isBooleanSchema(shape[key])).map((key) => <Field key={key} adapter={adapter} fieldKey={key} />)}
            <ConfigSwitches adapter={adapter} keys={plain} copy={localizedSwitches(t)} />
            {keys.includes("useVss") && (
                <SnapshotSwitch
                    enabled={watch("config.useVss") === true}
                    onChange={(on) => setValue("config.useVss", on, { shouldDirty: true })}
                    adapterId={adapter.id}
                    getConfig={() => ({
                        config: (getValues("config") ?? {}) as Record<string, unknown>,
                        primaryCredentialId: props.primaryCredentialId,
                        sshCredentialId: props.sshCredentialId,
                        configId: props.configId,
                    })}
                />
            )}
        </>
    );
}

function SpeedPart({ adapter, storageRole }: ConnectionSectionProps) {
    const { watch, setValue } = useFormContext();
    const set = (key: string, value: number) => setValue(`config.${key}`, value, { shouldDirty: true });

    if (storageRole === STORAGE_ROLES.SOURCE) {
        return <ParallelTransfersField adapterId={adapter.id} value={watch("config.maxConcurrentFiles")} onChange={(value) => set("maxConcurrentFiles", value)} />;
    }
    return (
        <ParallelUploadFields
            adapterId={adapter.id}
            concurrency={watch("config.uploadConcurrency")}
            partSizeMb={watch("config.uploadPartSizeMb")}
            onConcurrencyChange={(value) => set("uploadConcurrency", value)}
            onPartSizeChange={(value) => set("uploadPartSizeMb", value)}
        />
    );
}

function BehaviorPart({ adapter, storageRole, onStorageRoleChange, storageRoleLocked, metadata, onMetadataChange }: ConnectionSectionProps) {
    const t = useTranslations();
    const labelId = useId();
    const roles = localizedRoleOptions(t).filter((option) => supportsStorageRole(adapter.supportedRoles, option.value as StorageRole));
    const isSource = storageRole === STORAGE_ROLES.SOURCE;
    const airGapped = !isSource && metadata.airGapped;

    return (
        <>
            {/* A page that decides the role says so in the head, "New destination", and asks nothing. */}
            {!storageRoleLocked && (
                <div className="grid gap-2">
                    <p id={labelId} className="text-sm font-medium">{t("adapter.usedAs")}</p>
                    {roles.length > 1 ? (
                        <ChoiceCards value={storageRole} onValueChange={(value) => onStorageRoleChange(value as StorageRole)} options={roles} aria-labelledby={labelId} />
                    ) : (
                        // An adapter that only works one way round is told, not asked. The API refuses the other role anyway.
                        <p className="text-sm text-muted-foreground">
                            {roles[0]?.title} {t("common.only")}
                            {adapter.id === "docker-volume" && t("adapter.aContainerRuntimeIsSomewhereTo")}
                        </p>
                    )}
                    <p className="text-xs text-muted-foreground">{t("adapter.aConnectionIsOneOrThe")}</p>
                </div>
            )}
            <HealthIntervalField what={isSource ? "source" : "destination"} value={metadata.healthCheckIntervalMinutes} onChange={(minutes) => onMetadataChange({ ...metadata, healthCheckIntervalMinutes: minutes })} />
            <SwitchList>
                {/* Only a destination is connected now and then on purpose. A source is read from by every run. */}
                {!isSource && (
                    <SwitchRow
                        title={t("adapter.airGapped")}
                        description={t("adapter.connectedOnlyNowAndThenLike")}
                        checked={metadata.airGapped}
                        onCheckedChange={(on) => onMetadataChange({ ...metadata, airGapped: on })}
                    />
                )}
                <SwitchRow
                    title={t("adapter.healthAlerts")}
                    description={
                        airGapped
                            ? t("adapter.offWhileItIsAirGapped")
                            : t("adapter.notifyWhenThisGoesOfflineOr", { detail: isSource ? t("common.sourceNoun") : t("common.destination") })
                    }
                    checked={!airGapped && !metadata.healthNotificationsDisabled}
                    onCheckedChange={(on) => onMetadataChange({ ...metadata, healthNotificationsDisabled: !on })}
                    disabled={airGapped}
                />
                {/* Only a destination holds backups, so only it has any to check. The stored value stays
                    on a source, so switching the role back does not lose it. */}
                {!isSource && (
                    <SwitchRow
                        title={t("common.integrityChecks")}
                        description={airGapped ? t("adapter.includeThisDestinationInTheScheduled") : t("adapter.includeThisDestinationInTheScheduledStorageFormSections")}
                        checked={!metadata.skipVerification}
                        onCheckedChange={(on) => onMetadataChange({ ...metadata, skipVerification: !on })}
                    />
                )}
            </SwitchList>
            {airGapped && (
                <p className="text-xs text-muted-foreground">
                    {t("adapter.aRunThatFindsItNot")}
                </p>
            )}
        </>
    );
}

/** What one part of a storage form shows. */
export function StorageSection({ id, keys, ...props }: ConnectionSectionProps & { id: SectionId; keys: string[] }) {
    const t = useTranslations();
    const { adapter } = props;
    switch (id) {
        case "connection":
            return <ConnectionPart {...props} />;
        case "ssh":
            return (
                <>
                    <HostPortFields adapter={adapter} hostKey="sshHost" portKey="sshPort" hostLabel={t("adapter.sSHHost")} />
                    <LoginField adapter={adapter} slot="ssh" value={props.sshCredentialId} onChange={props.onSshChange} />
                    <HostKeySwitch />
                </>
            );
        case "service":
            return <ReachFields adapter={adapter} role={props.storageRole} />;
        case "location":
            return <LocationPart {...props} />;
        case "options":
            return <OptionsPart keys={keys} {...props} />;
        case "speed":
            return <SpeedPart {...props} />;
        case "behavior":
            return <BehaviorPart {...props} />;
        default:
            return null;
    }
}

/** The control on the right of a part's heading. */
export function StorageSectionAction({ id, adapter, sshCredentialId, configId }: { id: SectionId; adapter: AdapterDefinition; sshCredentialId: string | null; configId?: string }) {
    if (id !== "ssh") return null;
    return <SshTestButton adapterId={adapter.id} sshCredentialId={sshCredentialId} configId={configId} />;
}
