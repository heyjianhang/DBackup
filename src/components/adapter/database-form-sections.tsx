"use client";

import { useTranslations } from "@/i18n/client";
import { english, localized } from "@/i18n/translate";
import { useFormContext } from "react-hook-form";
import type { AdapterDefinition } from "@/lib/adapters/definitions";
import { ConfigField, ConfigSwitches, HostPortFields, LoginField, NameField, isBooleanSchema } from "./connection-form-fields";
import type { SectionId } from "./connection-form-layout";
import { ModeChoice, type ModeOption } from "./connection-mode-choice";
import { sshToolOf } from "./database-form-layout";
import { FirebirdAliasFields } from "./firebird-alias-fields";
import { RedisDatabaseSelect } from "./redis-database-select";
import { HealthIntervalField } from "./health-interval-field";
import { SwitchList, SwitchRow } from "./setting-switches";
import { SshTestButton } from "./ssh-test-button";
import { HostKeySwitch } from "./ssh-host-key";
import { localizedPlatformAdminOnly, useMayReachServer } from "./host-local-access";
import type { ConnectionSectionProps } from "./use-connection-form";

/** Names that read better than the ones made from the keys. */
const localizedLabels = localized<Record<string, string>>((t) => ({
    authenticationDatabase: t("adapter.authenticationDatabase"),
    firebirdBinaryPath: t("adapter.gbakBinary"),
    requestTimeout: t("adapter.requestTimeoutMs"),
    mode: "Redis setup",
    sentinelMasterName: t("adapter.sentinelMasterName"),
    sentinelNodes: t("adapter.sentinelNodes"),
    backupPath: t("adapter.backupFolderOnTheServer"),
    localBackupPath: t("adapter.theSameFolderOnThisMachine"),
    sqliteBinaryPath: t("adapter.sqlite3Binary"),
    accountId: t("adapter.accountID"),
    newDatabaseLocation: t("adapter.locationOfNewDatabases"),
}));

const localizedDescriptions = localized<Record<string, string>>((t) => ({
    mode: "A single server, or a Sentinel group that points to the current master.",
    localBackupPath: t("adapter.theServerSBackupFolderAs"),
    accountId: t("adapter.onTheOverviewOfTheAccount"),
    newDatabaseLocation: t("adapter.whereARestoreUnderANew"),
}));

/** Booleans of the database schemas, as sentences that are true when the switch is on. */
const localizedSwitches = localized<Record<string, { title: string; description: string }>>((t) => ({
    singleTransaction: {
        title: t("adapter.consistentSnapshot"),
        description: t("adapter.readsInnoDBTablesAtOnePoint"),
    },
    routines: {
        title: t("adapter.storedProceduresAndFunctions"),
        description: t("adapter.backsThemUpTooTheLogin"),
    },
    events: { title: t("common.events"), description: t("adapter.backsUpTheScheduledEventsToo") },
    tls: { title: "TLS", description: t("adapter.encryptTheConnectionToTheServer") },
    disableSsl: { title: t("adapter.disableSSL"), description: t("adapter.forDevelopmentDatabasesWithASelf") },
    encrypt: { title: t("adapter.encryptTheConnection"), description: t("adapter.requiredByAzureSQLAndMost") },
    trustServerCertificate: { title: t("adapter.trustTheServerCertificate"), description: t("adapter.acceptsASelfSignedCertificateFor") },
    checkValues: {
        title: t("adapter.checkTheValuesBeforeEachBackup"),
        description: t("adapter.warnsInTheRunLogAbout"),
    },
}));

function Field(props: { adapter: AdapterDefinition; fieldKey: string; label?: string; description?: string; sshCredentialId?: string | null }) {
    const t = useTranslations();
    return <ConfigField {...props} label={props.label ?? localizedLabels(t)[props.fieldKey]} description={props.description ?? localizedDescriptions(t)[props.fieldKey]} />;
}

/** What a card that reaches the server DBackup runs on carries for someone who may not pick it. */
const adminOnly = (mayReachServer: boolean, t = english): Partial<ModeOption> => (mayReachServer ? {} : { disabled: true, badge: localizedPlatformAdminOnly(t) });

function modeOptions(adapter: AdapterDefinition, mayReachServer: boolean, t = english): ModeOption[] {
    if (adapter.id === "sqlite") {
        return [
            { value: "local", title: t("common.thisMachine"), description: t("adapter.theFileIsOnTheMachine"), ...adminOnly(mayReachServer, t) },
            { value: "ssh", title: t("adapter.overSSH"), description: t("adapter.theFileIsOnAServer"), beta: true },
        ];
    }
    const overSsh = adapter.id === "mssql"
        ? t("adapter.dBackupReachesSQLServerThroughA")
        : t("adapter.dBackupLogsIntoTheServerAnd", { value: sshToolOf(adapter.id) ?? t("adapter.theBackup") });
    return [
        { value: "direct", title: t("adapter.direct"), description: t("adapter.dBackupConnectsToTheDatabasePort") },
        { value: "ssh", title: t("adapter.overSSH"), description: overSsh, beta: true },
    ];
}

function transferOptions(mayReachServer: boolean, t = english): ModeOption[] {
    return [
        { value: "local", title: t("adapter.sharedFolder"), description: t("adapter.theBackupFolderIsMountedHere"), ...adminOnly(mayReachServer, t) },
        { value: "ssh", title: t("adapter.overSSH"), description: t("adapter.dBackupFetchesTheFileFromThe") },
    ];
}

function PrimaryLogin(props: ConnectionSectionProps) {
    return <LoginField adapter={props.adapter} slot="primary" value={props.primaryCredentialId} onChange={props.onPrimaryChange} />;
}

function SshLogin(props: ConnectionSectionProps) {
    return <LoginField adapter={props.adapter} slot="ssh" value={props.sshCredentialId} onChange={props.onSshChange} />;
}

function ConnectionPart(props: ConnectionSectionProps) {
    const t = useTranslations();
    const { adapter } = props;
    const { watch } = useFormContext();
    const isSqlite = adapter.id === "sqlite";
    const isD1 = adapter.id === "cloudflare-d1";
    const modeKey = isSqlite ? "mode" : "connectionMode";
    const hasMode = modeKey in (adapter.configSchema.shape as Record<string, unknown>);
    const mode = hasMode ? watch(`config.${modeKey}`) : "direct";
    const mayReachServer = useMayReachServer();

    return (
        <>
            <NameField placeholder={t("adapter.myProductionDB")} />
            {hasMode && (
                <ModeChoice fieldKey={modeKey} label={isSqlite ? t("adapter.whereTheFileIs") : t("adapter.howDBackupConnects")} options={modeOptions(adapter, mayReachServer, t)} />
            )}
            {isSqlite && mode === "local" && <Field adapter={adapter} fieldKey="path" label={t("adapter.databaseFile")} />}
            {isD1 && (
                <>
                    <Field adapter={adapter} fieldKey="accountId" />
                    <PrimaryLogin {...props} />
                </>
            )}
            {!isSqlite && !isD1 && mode === "direct" && (
                <>
                    <HostPortFields adapter={adapter} hostKey="host" portKey="port" />
                    <PrimaryLogin {...props} />
                </>
            )}
        </>
    );
}

function TransferPart(props: ConnectionSectionProps) {
    const t = useTranslations();
    const { adapter } = props;
    const transfer = useFormContext().watch("config.fileTransferMode");
    const mayReachServer = useMayReachServer();
    return (
        <>
            <Field adapter={adapter} fieldKey="backupPath" />
            <ModeChoice fieldKey="fileTransferMode" label={t("adapter.howDBackupGetsTheFile")} options={transferOptions(mayReachServer, t)} />
            {transfer === "local" && <Field adapter={adapter} fieldKey="localBackupPath" />}
            {transfer === "ssh" && (
                <>
                    <HostPortFields adapter={adapter} hostKey="sshHost" portKey="sshPort" hostLabel={t("adapter.sSHHost")} hostDescription={t("adapter.leaveItEmptyToUseThe")} />
                    <SshLogin {...props} />
                    <HostKeySwitch />
                </>
            )}
        </>
    );
}

function OptionsPart({ adapter, keys }: { adapter: AdapterDefinition; keys: string[] }) {
    const t = useTranslations();
    const shape = adapter.configSchema.shape as Record<string, unknown>;
    const tool = sshToolOf(adapter.id);

    return (
        <>
            {keys.filter((key) => !isBooleanSchema(shape[key])).map((key) => {
                if (key === "database") return <RedisDatabaseSelect key={key} />;
                if (key === "options") {
                    return <Field key={key} adapter={adapter} fieldKey={key} label={t("adapter.extraOptions")} description={tool ? t("adapter.passedOnTo", { tool }) : undefined} />;
                }
                if (key === "backupPath") {
                    return <Field key={key} adapter={adapter} fieldKey={key} description={t("adapter.sQLServerWritesTheBackupFileDatabaseFormSections")} />;
                }
                return <Field key={key} adapter={adapter} fieldKey={key} />;
            })}
            <ConfigSwitches adapter={adapter} keys={keys} copy={localizedSwitches(t)} />
        </>
    );
}

function BehaviorPart({ metadata, onMetadataChange }: ConnectionSectionProps) {
    const t = useTranslations();
    return (
        <>
            <HealthIntervalField what="database" value={metadata.healthCheckIntervalMinutes} onChange={(minutes) => onMetadataChange({ ...metadata, healthCheckIntervalMinutes: minutes })} />
            <SwitchList>
                <SwitchRow
                    title={t("adapter.healthAlerts")}
                    description={t("adapter.notifyWhenThisDatabaseGoesOffline")}
                    checked={!metadata.healthNotificationsDisabled}
                    onCheckedChange={(on) => onMetadataChange({ ...metadata, healthNotificationsDisabled: !on })}
                />
                <SwitchRow
                    title={t("adapter.restoreTarget")}
                    description={t("adapter.offerThisDatabaseAsATarget")}
                    checked={!metadata.isRestoreExcluded}
                    onCheckedChange={(on) => onMetadataChange({ ...metadata, isRestoreExcluded: !on })}
                />
            </SwitchList>
        </>
    );
}

/** What one part of a database form shows. */
export function DatabaseSection({ id, keys, ...props }: ConnectionSectionProps & { id: SectionId; keys: string[] }) {
    const t = useTranslations();
    const { adapter } = props;
    const isSqlite = adapter.id === "sqlite";
    switch (id) {
        case "connection":
            return <ConnectionPart {...props} />;
        case "ssh":
            return (
                <>
                    <HostPortFields adapter={adapter} hostKey={isSqlite ? "host" : "sshHost"} portKey={isSqlite ? "port" : "sshPort"} hostLabel={t("adapter.sSHHost")} />
                    <SshLogin {...props} />
                    <HostKeySwitch />
                </>
            );
        case "database":
            return (
                <>
                    <HostPortFields adapter={adapter} hostKey="host" portKey="port" />
                    <PrimaryLogin {...props} />
                </>
            );
        case "file":
            return (
                <>
                    <Field adapter={adapter} fieldKey="path" label={t("adapter.databaseFile")} sshCredentialId={props.sshCredentialId} />
                    <Field adapter={adapter} fieldKey="sqliteBinaryPath" sshCredentialId={props.sshCredentialId} />
                </>
            );
        case "aliases":
            return <FirebirdAliasFields showIntro={false} />;
        case "transfer":
            return <TransferPart {...props} />;
        case "options":
            return <OptionsPart adapter={adapter} keys={keys} />;
        case "behavior":
            return <BehaviorPart {...props} />;
        default:
            return null;
    }
}

/** The control on the right of a part's heading. Only the SSH login can be tested on its own. */
export function DatabaseSectionAction({ id, adapter, sshCredentialId, configId }: { id: SectionId; adapter: AdapterDefinition; sshCredentialId: string | null; configId?: string }) {
    const transfer = useFormContext().watch("config.fileTransferMode");
    if (id === "ssh" || (id === "transfer" && transfer === "ssh")) {
        return <SshTestButton adapterId={adapter.id} sshCredentialId={sshCredentialId} configId={configId} />;
    }
    return null;
}
