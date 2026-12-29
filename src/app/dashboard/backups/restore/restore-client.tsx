"use client";

import { useTranslations } from "@/i18n/client";
import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { HardDrive } from "lucide-react";
import { EncryptionKeyResolutionDialog, type KeyResolutionResult } from "@/components/common/encryption-key-resolution-dialog";
import type { FileInfo } from "@/components/dashboard/storage/file-info";
import { startPreparedArchiveDownload } from "@/components/dashboard/storage/prepared-download";
import { normalizeRestoreScope, parseRestoreScope } from "@/components/dashboard/storage/restore-scope";
import { DatabaseStep } from "@/components/dashboard/storage/restore/database-step";
import { FolderStep } from "@/components/dashboard/storage/restore/folder-step";
import { RestoreConfirm } from "@/components/dashboard/storage/restore/restore-confirm";
import { RestoreBar, RestoreFailureCard, RestoreSteps, type RestoreStep } from "@/components/dashboard/storage/restore/restore-frame";
import { RedisGuide } from "@/components/dashboard/storage/restore/redis-guide";
import { RestoreHead } from "@/components/dashboard/storage/restore/restore-head";
import { databaseSentence, pickedCount, plural, restoreBlocker, restoreLabel } from "@/components/dashboard/storage/restore/restore-model";
import { Notice, RestorePlaceholder } from "@/components/dashboard/storage/restore/restore-parts";
import { DatabaseCopyRestore, isDatabaseCopyFile } from "@/components/dashboard/storage/restore/database-copy-restore";
import { SystemRestore } from "@/components/dashboard/storage/restore/system-restore";
import { useRestoreAnalysis } from "@/components/dashboard/storage/restore/use-restore-analysis";
import { useRestoreDatabases } from "@/components/dashboard/storage/restore/use-restore-databases";
import { useRestoreFolders } from "@/components/dashboard/storage/restore/use-restore-folders";
import { useRestoreStart } from "@/components/dashboard/storage/restore/use-restore-start";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ViewSwitch } from "@/components/ui/view-switch";
import type { ViewMode } from "@/lib/core/table-preferences";
import { decodeUrlPayload } from "@/lib/url-payload";
import { formatBytes } from "@/lib/utils";
import { computeRestoreValidity } from "./restore-validation";

const VIEWS: ViewMode[] = ["table", "lines"];

interface RestoreClientProps {
    /** Whether this user may create vault profiles, which key recovery does. */
    canManageVault?: boolean;
    /** Whether this user may download backups, which offers each database as a dump. */
    canDownload?: boolean;
    /** Only a platform admin restores a config backup, since it brings back users and groups. */
    canRestoreConfig?: boolean;
}

/**
 * The restore page. The databases of a backup and the folders are two steps when a backup holds
 * both, first the databases, then the files. Each shows as rows beside what is there now, or as
 * lines from the backup to where it goes. The bar at the foot says what happens and starts it.
 */
export function RestoreClient({ canManageVault = false, canDownload = false, canRestoreConfig = false }: RestoreClientProps) {
    const t = useTranslations();
    const router = useRouter();
    const searchParams = useSearchParams();
    const file = useMemo(() => decodeUrlPayload<FileInfo>(searchParams.get("file")), [searchParams]);
    const destinationId = searchParams.get("destinationId") ?? "";
    const mode = searchParams.get("mode");
    // Absent or "all" means everything, which is also what every older link resolves to.
    const scope = normalizeRestoreScope(mode);
    const { wantsDatabases, wantsFiles } = parseRestoreScope(mode);
    const type = (file?.sourceType ?? "").toLowerCase();
    const isSystem = file?.sourceType === "SYSTEM";
    const isRedis = type === "redis" || type === "valkey";
    const back = () => router.push(destinationId ? `/dashboard/backups?at=${encodeURIComponent(destinationId)}` : "/dashboard/backups");

    const { analysis, retry, keyRecovery, interceptKeyRequest, applyKeyResolution, keyOverrideRef } = useRestoreAnalysis(file, destinationId, { databases: wantsDatabases, files: wantsFiles }, isSystem || isRedis);
    const sourceType = analysis.sourceType || file?.sourceType || "";
    // A restore started for one database, like from a day of the Database Explorer, ticks only it.
    const databases = useRestoreDatabases(file, analysis.databases, analysis.sizes, sourceType, searchParams.getAll("pick"));
    const folders = useRestoreFolders({ file, destinationId, directories: analysis.directories, applyKeyResolution, interceptKeyRequest });
    const run = useRestoreStart({
        file, destinationId, scope, sourceType, target: databases.target, choices: databases.choices, classicName: databases.classicName,
        folders: folders.folders, excludePatterns: folders.excludePatterns, keyOverrideRef,
    });
    const [step, setStep] = useState<RestoreStep>("databases");
    const [view, setView] = useState<ViewMode>("table");
    const [confirming, setConfirming] = useState(false);

    if (!file || !destinationId) {
        return (
            <RestorePlaceholder icon={HardDrive} title={t("restore.noBackupIsPicked")} action={{ label: t("restore.backToBackups"), onClick: () => router.push("/dashboard/backups") }}>
                {t("restore.openABackupOnTheBackups")}
            </RestorePlaceholder>
        );
    }

    const directoryOnly = sourceType.toLowerCase() === "directory-only" || !wantsDatabases;
    const hasFolders = analysis.directories.length > 0;
    const twoSteps = !directoryOnly && hasFolders;
    const current: RestoreStep = twoSteps ? step : directoryOnly ? "files" : "databases";
    const named = analysis.databases.length > 0;

    const validity = computeRestoreValidity({
        dbSelections: databases.choices, dirSelections: folders.folders, hasDirectories: hasFolders, analyzedDbCount: analysis.databases.length,
        isDirectoryOnly: directoryOnly, targetSourceId: databases.target, planError: folders.planError,
    });
    const serverName = databases.options.find((option) => option.id === databases.target)?.name ?? null;
    // A server DBackup cannot connect to holds the start back, unless no database goes there.
    const unreachable = validity.dbTargetNeeded && databases.problem ? t("restore.dBackupCannotConnectTo", { value: serverName ?? t("restore.theServer") }) : null;
    const dbCount = named ? pickedCount(databases.rows) : validity.classicMode ? 1 : 0;
    const folderCount = folders.folders.filter((folder) => folder.selected).length;
    const volumeCount = folders.folders.filter((folder) => folder.selected && folder.targetConfigId && folders.shapeOf(folder.targetConfigId).flat).length;
    const folderOnlyCount = folderCount - volumeCount;
    const blocker = analysis.loading
        ? t("common.readingWhatTheBackupHolds")
        : databases.loadingServer
            ? t("restore.lookingAtTheServer")
            : restoreBlocker({
                needsServer: validity.dbTargetNeeded,
                server: databases.target,
                blockedBy: unreachable ?? (databases.compatibility && !databases.compatibility.ok ? databases.compatibility.text : null),
                anything: validity.atLeastOneSelected,
                folders: folders.folders,
                planError: folders.planError,
            }, t);

    const what = [dbCount > 0 ? `${plural(dbCount, "database", t)}${serverName ? t("restore.into", { serverName }) : ""}` : null, folderOnlyCount > 0 ? plural(folderOnlyCount, "folder", t) : null, volumeCount > 0 ? plural(volumeCount, "volume", t) : null].filter(Boolean);
    const title = what.length > 0 ? t("restore.restores", { value: what.join(t("common.and")) }) : t("common.nothingIsPickedYet");
    // What happens to each database is only known once the server answered.
    const waiting = !databases.target ? t("restore.pickTheServerTheDatabasesGo") : databases.loadingServer ? t("restore.lookingAtTheServer") : unreachable;
    const detail = [
        named ? (databases.ready || !validity.dbTargetNeeded ? databaseSentence(databases.rows, t) : waiting) : validity.classicMode ? (databases.classicName ? t("restore.theDumpComesBackAs", { classicName: databases.classicName }) : t("restore.theDumpGoesBackIntoIts")) : null,
        folders.plan ? t("restore.files", { fileCount: folders.plan.fileCount.toLocaleString(), size: formatBytes(folders.plan.totalBytes) }) : null,
    ].filter(Boolean).join(" · ");

    const downloadDatabase = async (name: string, resolvedKey?: KeyResolutionResult): Promise<void> => {
        await startPreparedArchiveDownload({
            destinationId,
            body: { file: file.path, databases: [name], ...applyKeyResolution(resolvedKey) },
            intercept: (res) => interceptKeyRequest(res, (result) => void downloadDatabase(name, result)),
            preparingLabel: t("common.preparing", { name }),
        }, t);
    };

    const start = async (withAdmin: boolean, overwriteCustomerDatabases?: boolean) => {
        await run.start(withAdmin, overwriteCustomerDatabases);
        setConfirming(false);
    };

    let body: React.ReactNode;
    if (isRedis) {
        body = <RedisGuide file={file} destinationId={destinationId} engine={type === "valkey" ? "Valkey" : "Redis"} canDownload={canDownload} />;
    } else if (isSystem && file && isDatabaseCopyFile(file.name)) {
        body = <DatabaseCopyRestore file={file} destinationId={destinationId} canRestore={canRestoreConfig} canManageVault={canManageVault} onCancel={back} />;
    } else if (isSystem) {
        // A configuration file of an older version, which restores in parts.
        body = <SystemRestore file={file} destinationId={destinationId} canRestore={canRestoreConfig} onCancel={back} />;
    } else {
        body = (
            <>
                {analysis.error && (
                    <Notice tone="destructive" title={t("common.thisBackupCouldNotBeRead")}>
                        {analysis.error}{" "}
                        <Button variant="link" className="h-auto p-0" onClick={retry}>{t("common.tryAgain")}</Button>
                    </Notice>
                )}
                {run.failure && (
                    <RestoreFailureCard
                        failure={run.failure}
                        onDismiss={run.dismissFailure}
                        adminUser={run.adminUser}
                        onAdminUser={run.setAdminUser}
                        adminPassword={run.adminPassword}
                        onAdminPassword={run.setAdminPassword}
                        restoring={run.restoring}
                        onRetry={() => void start(true)}
                    />
                )}
                {twoSteps && (
                    <RestoreSteps
                        step={current}
                        onStep={setStep}
                        databases={{ detail: t("restore.ofPicked", { dbCount, count: analysis.databases.length, detail: serverName ? t("restore.intoRestoreClient", { serverName }) : t("restore.noServerYet") }), done: !validity.dbTargetNeeded || databases.ready }}
                        files={{ detail: t("restore.ofFolders", { folderCount, count: analysis.directories.length, detail: folders.plan ? ` · ${formatBytes(folders.plan.totalBytes)}` : "" }), done: validity.dirSelectionValid && folderCount > 0 }}
                    />
                )}
                {current === "databases" ? (
                    <DatabaseStep databases={databases} named={named} loading={analysis.loading} canDownload={canDownload && !!file.hasFileIndex} view={view} onView={setView} onDownload={(name) => void downloadDatabase(name)} />
                ) : analysis.loading ? (
                    <Skeleton className="h-64 w-full rounded-xl" />
                ) : hasFolders ? (
                    <FolderStep
                        folders={folders}
                        directories={analysis.directories}
                        chain={analysis.chain}
                        file={file.path}
                        destinationId={destinationId}
                        canDownload={canDownload}
                        profileIdOverride={keyRecovery.override?.profileIdOverride}
                        view={view === "lines" ? "lines" : "table"}
                        toolbarEnd={<ViewSwitch value={view} onChange={setView} views={VIEWS} />}
                    />
                ) : (
                    !analysis.error && <Notice tone="warning" title={t("restore.nothingToRestoreHere")}>{t("restore.thisBackupHoldsNoFolderThis")}</Notice>
                )}
                <RestoreBar
                    title={title}
                    detail={detail}
                    blocker={twoSteps && current === "databases" ? null : blocker}
                    onCancel={back}
                    onBack={twoSteps && current === "files" ? () => setStep("databases") : undefined}
                    next={twoSteps && current === "databases" ? { label: t("restore.nextFiles"), onClick: () => setStep("files") } : undefined}
                    action={{ label: restoreLabel(dbCount, folderOnlyCount, volumeCount, t), onClick: () => setConfirming(true), pending: run.restoring }}
                />
                <RestoreConfirm
                    open={confirming}
                    onOpenChange={setConfirming}
                    rows={databases.rows}
                    singleDump={validity.classicMode ? { name: databases.classicName.trim() } : null}
                    folders={folders.folders}
                    targets={folders.targets}
                    serverName={serverName}
                    shapeOf={folders.shapeOf}
                    label={restoreLabel(dbCount, folderOnlyCount, volumeCount, t)}
                    pending={run.restoring}
                    onConfirm={(overwriteCustomerDatabases) => void start(false, overwriteCustomerDatabases)}
                />
            </>
        );
    }

    return (
        <div className="space-y-4 md:space-y-6">
            <RestoreHead file={file} destinationId={destinationId} scopeLabel={!wantsDatabases ? t("restore.filesOnly") : !wantsFiles ? t("restore.databasesOnly") : null} mode={mode} onBack={back} />
            {body}
            {/* Opens whenever a request reports that no available key opens this backup. */}
            <EncryptionKeyResolutionDialog
                open={keyRecovery.open}
                onOpenChange={keyRecovery.onOpenChange}
                profileIdHint={keyRecovery.profileIdHint}
                backup={{ storageConfigId: destinationId, file: file.path }}
                canManageVault={canManageVault}
                onConfirm={keyRecovery.onConfirm}
                loading={keyRecovery.loading}
                error={keyRecovery.error}
            />
        </div>
    );
}
