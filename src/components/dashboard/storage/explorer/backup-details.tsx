"use client";

import { useTranslations } from "@/i18n/client";
import { localized } from "@/i18n/translate";
import Link from "next/link";
import { Building2, Calendar, Database, Download, FolderOpen, Layers, Lock, RefreshCw, RotateCcw, ShieldCheck, TriangleAlert, Unlink } from "lucide-react";
import { AdapterIcon } from "@/components/adapter/adapter-icon";
import { DetailStats, FactList, Section, type DetailStat } from "@/components/adapter/connection-details-sections";
import { TenantLine } from "@/components/tenant/tenant-column";
import { useTenantName, useTenantView } from "@/components/tenant/tenant-view";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { DateDisplay } from "@/components/utils/date-display";
import { cn, formatBytes, formatDuration } from "@/lib/utils";
import type { CopyState, ExplorerDestination, ExplorerFile, ExplorerJob, RunExecution } from "@/services/storage/explorer-types";
import { backupActions, type BackupActionHandlers } from "./backup-actions";
import { BackupRowMenu } from "./backup-menus";
import { AnswerDot, answerOf, AnswerText, DestinationTile, IntegrityBadge, JobTile, TypeChip } from "./explorer-cells";
import { contentsOf, count, madeAt, snapshotBytes, startedBy } from "./explorer-format";
import { runHref } from "@/components/dashboard/history/run-links";

export interface BackupDetailsData {
    /** The copy the panel is about. */
    file: ExplorerFile;
    destinationId: string;
    /** Every copy of the backup, this one included, in the upload order of its job. */
    copies: { destinationId: string; state: CopyState; file?: ExplorerFile }[];
    job: ExplorerJob | null;
    /** The backups of its incremental chain, oldest first, when it is part of one. */
    chain: ExplorerFile[] | null;
    execution: RunExecution | null;
}

interface BackupDetailsProps {
    data: BackupDetailsData;
    destinations: Map<string, ExplorerDestination>;
    /** The actions of one copy, by the destination it lies at. */
    handlersFor: (file: ExplorerFile, destinationId: string) => BackupActionHandlers;
    /** Deletes every copy of the backup, from the list by job. */
    onDeleteEverywhere?: () => void;
    /** Lists a destination again, for a copy whose destination does not answer. */
    onCheckDestination?: (destinationId: string) => void;
    canViewHistory: boolean;
    /** "panel" for a card beside a list, like the one of a day in the Database Explorer, the Sheet otherwise. */
    frame?: "sheet" | "panel";
    /** The database the backup was opened for, marked among what it holds and restored on its own. */
    picked?: { name: string; onRestore?: () => void } | null;
}

const localizedVerifiedBy = localized<Record<string, string>>((t) => ({
    "post-upload": t("common.afterTheUpload"),
    manual: t("backups.checkedByHand"),
    scheduled: t("backups.byTheIntegrityCheckTask"),
}));

const localizedCompression = localized<Record<string, string>>((t) => ({ GZIP: "Gzip", BROTLI: "Brotli", ZSTD: "Zstandard", NONE: t("common.none") }));

/** The backups of a chain as boxes: F for the full, the number for each incremental. */
function ChainStrip({ chain, current }: { chain: ExplorerFile[]; current: number }) {
    const t = useTranslations();
    const pitch = 3.25; // rem between two boxes
    return (
        <div className="shrink-0">
            <div className="relative flex">
                <span
                    className="absolute top-4.5 h-0.5 bg-border"
                    style={{ left: `${pitch / 2}rem`, width: `${pitch * (chain.length - 1)}rem` }}
                    aria-hidden="true"
                />
                {chain.map((member, index) => (
                    <div key={member.path} className="relative flex w-13 flex-col items-center gap-1.5">
                        <span
                            className={cn(
                                "flex size-9 items-center justify-center rounded-lg text-sm font-semibold",
                                index === 0 ? "bg-foreground text-background" : "border bg-muted",
                                index === current && index !== 0 && "border-2 border-foreground ring-4 ring-foreground/10",
                                index === current && index === 0 && "ring-4 ring-foreground/20",
                                index > current && "border-dashed bg-transparent text-muted-foreground"
                            )}
                        >
                            {index === 0 ? "F" : member.chain?.index ?? index}
                        </span>
                        <span className={cn("text-[11px] whitespace-nowrap tabular-nums", index === current ? "font-medium" : "text-muted-foreground")}>
                            <DateDisplay date={madeAt(member)} format="MMM d" />
                        </span>
                    </div>
                ))}
            </div>
            {current > 0 && (
                <div className="mt-2 ml-2" style={{ width: `${pitch * current + 2.25}rem` }}>
                    <div className="h-2 rounded-b-md border border-t-0 border-muted-foreground/60" />
                    <p className="mt-1 text-center text-xs whitespace-nowrap text-muted-foreground">
                        {t("backups.aRestoreReadsThese")} {current + 1}
                    </p>
                </div>
            )}
        </div>
    );
}

function Fact({ icon: Icon, children }: { icon: typeof Layers; children: React.ReactNode }) {
    return (
        <p className="flex gap-2.5 text-sm">
            <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span>{children}</span>
        </p>
    );
}

function ChainSection({ chain, file }: { chain: ExplorerFile[]; file: ExplorerFile }) {
    const t = useTranslations();
    const current = Math.max(0, chain.findIndex((member) => member.path === file.path));
    const later = chain.slice(current + 1);
    const readBytes = chain.slice(0, current + 1).reduce((sum, member) => sum + member.size, 0);
    return (
        <Section title={t("backups.itsChain")} aside={<>{t("backups.chainOf")} <DateDisplay date={madeAt(chain[0])} format="P" /> · {count(chain.length, "backup", undefined, t)}</>}>
            <div className="space-y-3 rounded-lg border p-3">
                {/* A long chain, like an hourly one, scrolls sideways instead of widening the panel. */}
                <ScrollArea horizontal className="max-w-full">
                    <div className="pb-2">
                        <ChainStrip chain={chain} current={current} />
                    </div>
                </ScrollArea>
                <div className="min-w-0 space-y-2">
                    {current === 0 ? (
                        <Fact icon={Layers}>{t("backups.theFullBackupOfTheChain")} {later.length > 0 ? t("backups.theAfterItBuildOnIt", { count: count(later.length, "incremental", undefined, t) }) : t("backups.nothingBuildsOnItYet")}</Fact>
                    ) : (
                        <Fact icon={Layers}>{t("backups.chainReadTotal", { index: current, size: formatBytes(readBytes, 1) })}</Fact>
                    )}
                    {later.length > 0 && (
                        <Fact icon={Lock}>
                            {t("backups.deleteWithDependents", { indexes: later.map((member) => member.chain?.index).join(t.locale === "zh-CN" ? "、" : ", "), suffix: later.length === 1 ? "" : "s", inflection: later.length === 1 ? "builds" : "build", inflection2: later.length === 1 ? "it" : "them" })}.
                        </Fact>
                    )}
                </div>
            </div>
        </Section>
    );
}

/** Where a restore and a download read from, and whether that works right now. */
function ReadFrom({ here, alternative }: { here: ExplorerDestination; alternative?: string }) {
    const t = useTranslations();
    const answer = answerOf(here);
    return (
        <p className={cn("flex items-center gap-2 text-xs", answer === "online" || answer === "away" ? "text-muted-foreground" : answer === "missed" ? "text-warning" : "text-destructive")}>
            <AnswerDot answer={answer} />
            <span className="min-w-0">
                {answer === "online" && <>{t("backups.restoreAndDownloadReadFrom")} <span className="font-medium text-foreground">{here.name}</span>{t("backups.whichAnswersRightNow")}</>}
                {answer === "missed" && <>{t("backups.restoreAndDownloadReadFrom")} {here.name}{t("backups.whichMissedItsLastCheck")}</>}
                {answer === "away" && (alternative
                    ? <>{here.name} {t("backups.isAirGappedAndNotConnected")} {alternative} {t("backups.holdsTheSameBackupAndAnswers")}</>
                    : <>{here.name} {t("backups.isAirGappedAndNotConnectedBackupDetails")}</>)}
                {answer === "offline" && (alternative
                    ? <>{here.name} {t("backups.isOffline")} {alternative} {t("backups.holdsTheSameBackupAndAnswers")}</>
                    : <>{t("backups.noCopyAnswersRightNowRestore")} {here.name} {t("backups.answersAgain")}</>)}
            </span>
        </p>
    );
}

/** A banner in the look of the job panel: a colored edge, an icon, a title and one line. */
const BANNER_TONES = {
    warning: { box: "border-warning/30 bg-warning/5", bar: "bg-warning", icon: "text-warning" },
    destructive: { box: "border-destructive/30 bg-destructive/5", bar: "bg-destructive", icon: "text-destructive" },
    neutral: { box: "bg-muted/40", bar: "bg-muted-foreground/40", icon: "text-muted-foreground" },
} as const;

export function Banner({ tone, icon: Icon, title, children, action }: { tone: keyof typeof BANNER_TONES; icon: typeof Layers; title: string; children: React.ReactNode; action?: React.ReactNode }) {
    const colors = BANNER_TONES[tone];
    return (
        <div className={cn("relative flex gap-3 overflow-hidden rounded-lg border p-3 pl-4", colors.box)}>
            <span className={cn("absolute inset-y-0 left-0 w-1", colors.bar)} aria-hidden="true" />
            <Icon className={cn("mt-0.5 size-4 shrink-0", colors.icon)} aria-hidden="true" />
            <div className="min-w-0 flex-1 space-y-1 text-sm">
                <p className="font-medium">{title}</p>
                <p className="text-muted-foreground">{children}</p>
                {action}
            </div>
        </div>
    );
}

/** Everything about one backup: its copies, its chain, what it holds and its last check. */
export function BackupDetails({ data, destinations, handlersFor, onDeleteEverywhere, onCheckDestination, canViewHistory, frame = "sheet", picked = null }: BackupDetailsProps) {
    const t = useTranslations();
    const { file, destinationId, copies, job, chain, execution } = data;
    const handlers = handlersFor(file, destinationId);
    const groups = backupActions(file, { ...handlers, onDelete: onDeleteEverywhere ?? handlers.onDelete }, t);
    const missing = copies.filter((copy) => copy.state === "missing");
    const stored = copies.filter((copy) => copy.state === "stored");
    const here = destinations.get(destinationId);
    const answers = (id: string) => {
        const destination = destinations.get(id);
        return destination !== undefined && answerOf(destination) === "online";
    };
    const answering = stored.filter((copy) => answers(copy.destinationId));
    const alternative = answering.find((copy) => copy.destinationId !== destinationId);
    const started = startedBy(file, t);
    const took = execution?.endedAt ? Date.parse(execution.endedAt) - Date.parse(execution.startedAt) : null;
    const jobName = job?.name ?? file.jobName ?? t("backup.result");
    // In All tenants the panel names the tenant, whose backup it is.
    const { allTenants } = useTenantView();
    const tenantName = useTenantName();
    const tenant = allTenants ? tenantName(here?.tenantId ?? job?.tenantId) : null;

    const stats: DetailStat[] = [
        { label: t("backup.snapshot"), value: formatBytes(snapshotBytes(file), 1), extra: t("backups.whatARestoreBringsBack") },
        { label: t("common.stored"), value: formatBytes(file.size, 1), extra: snapshotBytes(file) > file.size ? t("backups.thisArchiveAlone") : t("backups.atEachDestination") },
        took !== null
            ? { label: t("history.took"), value: formatDuration(took), extra: started?.label ?? undefined }
            : { label: t("history.starter"), value: started?.label ?? "-", extra: execution ? undefined : t("backups.noRunInHistory") },
    ];

    const inside = file.databases && file.databases.length > 0
        ? file.databases.map((name) => ({ name, detail: file.engineVersion ? `${file.sourceType ?? ""} ${file.engineVersion}`.trim() : file.sourceName ?? "" }))
        : [];
    const folders = file.combined?.directorySources ?? 0;
    // A Sheet names itself for screen readers through its title, a panel is a plain heading.
    const Title: React.ElementType = frame === "sheet" ? SheetTitle : "h2";
    const Description: React.ElementType = frame === "sheet" ? SheetDescription : "p";
    const restorePicked = picked?.onRestore && inside.length > 1 && inside.some((entry) => entry.name === picked.name) ? picked : null;

    const facts = [
        { label: t("backup.compress"), value: file.compression ? localizedCompression(t)[file.compression] ?? file.compression : "None" },
        { label: t("backup.encrypt"), value: file.isEncrypted ? "Encrypted" : t("common.notEncrypted") },
        ...(file.engineVersion ? [{ label: t("common.engine"), value: `${file.engineEdition ? `${file.engineEdition} ` : ""}${file.engineVersion}` }] : []),
        ...(file.storageClass ? [{ label: t("common.storageClass"), value: file.storageClass }] : []),
        { label: t("common.path"), value: <span title={file.path}>{file.path}</span> },
    ];

    return (
        <>
            <SheetHeader className={cn("gap-4 border-b p-5", frame === "sheet" ? "pr-12" : "pr-5")}>
                <div className="flex min-w-0 items-start gap-3">
                    {job ? <JobTile job={job} size="lg" /> : here ? <DestinationTile destination={here} size="lg" /> : null}
                    <div className="min-w-0">
                        <Title className="truncate text-lg font-semibold">
                            <DateDisplay date={madeAt(file)} format="PPp" />
                        </Title>
                        <Description className="truncate text-sm text-muted-foreground" title={file.name}>
                            {jobName} · {file.name}
                        </Description>
                        <TenantLine name={tenant} className="mt-0.5" />
                        <div className="mt-2 flex flex-wrap gap-1.5">
                            <TypeChip file={file} />
                            {file.isEncrypted && <span className="inline-flex h-5 items-center rounded-md bg-muted px-1.5 text-[11px] font-medium">{t("common.encrypted")}</span>}
                            {file.locked && <span className="inline-flex h-5 items-center rounded-md bg-warning/10 px-1.5 text-[11px] font-medium text-warning">{t("backups.locked")}</span>}
                            {job?.kind === "deleted" && <span className="inline-flex h-5 items-center rounded-md bg-muted px-1.5 text-[11px] font-medium">{t("common.jobDeleted")}</span>}
                        </div>
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {handlers.openInTenant && (
                        <Button variant="outline" size="sm" className="min-w-0" onClick={handlers.openInTenant.onSelect}>
                            <Building2 />
                            <span className="truncate">{handlers.openInTenant.label}</span>
                        </Button>
                    )}
                    {restorePicked ? (
                        // The other databases stay a click away in the menu, as Restore.
                        <Button variant="outline" size="sm" onClick={() => restorePicked.onRestore?.()}>
                            <RotateCcw />
                            {t("restore.data")} {restorePicked.name}
                        </Button>
                    ) : handlers.onRestore && (
                        <Button variant="outline" size="sm" onClick={() => handlers.onRestore?.()}>
                            <RotateCcw />
                            {t("restore.data")}
                        </Button>
                    )}
                    {handlers.onDownload && (
                        <Button variant="outline" size="sm" onClick={() => handlers.onDownload?.()}>
                            <Download />
                            {t("common.download")}
                        </Button>
                    )}
                    {handlers.onToggleLock && (
                        <Button variant="outline" size="sm" onClick={handlers.onToggleLock}>
                            <Lock />
                            {file.locked ? t("backups.unlock") : t("backups.lock")}
                        </Button>
                    )}
                    {handlers.onVerify && (
                        <Button variant="outline" size="sm" onClick={handlers.onVerify}>
                            <ShieldCheck />
                            {t("check.verify")}
                        </Button>
                    )}
                    <BackupRowMenu name={file.name} groups={groups} variant="outline" />
                </div>
                {here && <ReadFrom here={here} alternative={alternative ? destinations.get(alternative.destinationId)?.name : undefined} />}
            </SheetHeader>

            <ScrollArea className="min-h-0 flex-1">
                <div className="space-y-6 p-5">
                    {missing.length > 0 && (
                        <Banner
                            tone="warning"
                            icon={TriangleAlert}
                            title={t("backups.ofCopiesMissing", { count: missing.length, count2: copies.length, inflection: missing.length === 1 ? "is" : "are" })}
                            action={canViewHistory && execution ? (
                                <Link href={runHref(execution.id, "backups")} className="inline-block font-medium hover:underline hover:underline-offset-4">
                                    {t("common.openTheRun")}
                                </Link>
                            ) : undefined}
                        >
                            {execution?.status === "Partial"
                                ? t("backups.theRunEndedAsPartialIts", { value: missing.map((copy) => destinations.get(copy.destinationId)?.name).join(", ") })
                                : t("backups.olderBackupsOfThisJobBut", { value: missing.map((copy) => destinations.get(copy.destinationId)?.name).join(", "), inflection: missing.length === 1 ? "holds" : "hold" })}
                        </Banner>
                    )}
                    {job?.kind === "deleted" && (
                        <Banner tone="neutral" icon={Unlink} title={t("backups.theJobWasDeleted")}>
                            {t("backups.retentionStoppedWithItSoThis")}
                        </Banner>
                    )}

                    <DetailStats stats={stats} />

                    {chain && chain.length > 1 && <ChainSection chain={chain} file={file} />}

                    <Section title={t("backups.storedAt")} aside={stored.length > 0 ? t("backups.ofAnsweringRightNow", { count: answering.length, count2: stored.length }) : undefined}>
                        <ul className="divide-y rounded-lg border">
                            {copies.map((copy) => {
                                const destination = destinations.get(copy.destinationId);
                                const copyFile = copy.file;
                                const copyHandlers = copyFile ? handlersFor(copyFile, copy.destinationId) : null;
                                const answer = copy.state === "stored" && destination !== undefined ? answerOf(destination) : null;
                                const offline = answer === "offline";
                                return (
                                    <li key={copy.destinationId} className={cn("flex items-center gap-3 px-3 py-2", copy.state === "missing" && "bg-warning/5")}>
                                        {destination ? <DestinationTile destination={destination} /> : <span className="size-8" />}
                                        <div className="min-w-0 flex-1">
                                            <span className="flex items-center gap-2 text-sm font-medium">
                                                <span className="truncate">{destination?.name ?? t("backups.removedDestination")}</span>
                                                {copy.state === "missing" && (
                                                    <span className="inline-flex h-5 shrink-0 items-center rounded-md border border-dashed border-warning/60 px-1.5 text-[11px] font-medium text-warning">{t("backups.missing")}</span>
                                                )}
                                                {copy.destinationId === destinationId && stored.length > 1 && (
                                                    <span className="inline-flex h-5 shrink-0 items-center rounded-md bg-muted px-1.5 text-[11px] font-medium">{t("backups.shownHere")}</span>
                                                )}
                                                {copy.state === "stored" && destination && <AnswerText destination={destination} />}
                                            </span>
                                            <span className="block truncate text-xs text-muted-foreground">
                                                {copy.state === "missing"
                                                    ? t("backups.notAtThisDestination")
                                                    : copyFile?.verification?.passed
                                                        ? <>{t("backups.verified")} <DateDisplay date={copyFile.verification.verifiedAt} format="Pp" /></>
                                                        : copyFile?.verification ? t("backups.checkFailed") : t("restore.unknown")}
                                                {offline
                                                    ? t("backups.aRestoreFromHereFails")
                                                    : answer === "away"
                                                        ? t("backups.connectItToRestoreFromHere")
                                                        : copy.state === "stored" && destination?.listError ? t("backups.itsListIsOld") : ""}
                                            </span>
                                        </div>
                                        {(offline || answer === "away") && onCheckDestination ? (
                                            <Button variant="outline" size="sm" className="h-7" onClick={() => onCheckDestination(copy.destinationId)}>
                                                <RefreshCw />
                                                {t("backups.checkNow")}
                                            </Button>
                                        ) : copyHandlers?.onDownload && (
                                            <Button variant="ghost" className="size-8 p-0" onClick={() => copyHandlers.onDownload?.()} aria-label={t("backups.downloadFrom", { value: destination?.name ?? t("backups.thisDestination") })}>
                                                <Download />
                                            </Button>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    </Section>

                    <Section title={t("backups.whatIsInside")} aside={contentsOf(file, t)}>
                        <ul className="divide-y rounded-lg border">
                            {inside.map((entry) => (
                                <li key={entry.name} className={cn("flex items-center gap-3 px-3 py-2", picked?.name === entry.name && "bg-muted/50")}>
                                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-muted/50">
                                        {file.sourceType ? <AdapterIcon adapterId={file.sourceType} className="size-4" /> : <Database className="size-4 text-muted-foreground" />}
                                    </span>
                                    <div className="min-w-0 flex-1">
                                        <span className="flex items-center gap-2 text-sm font-medium">
                                            <span className="truncate">{entry.name}</span>
                                            {picked?.name === entry.name && (
                                                <span className="inline-flex h-5 shrink-0 items-center rounded-md bg-muted px-1.5 text-[11px] font-medium">{t("backups.pickedOnTheTimeline")}</span>
                                            )}
                                        </span>
                                        {entry.detail && <span className="block truncate text-xs text-muted-foreground">{entry.detail}</span>}
                                    </div>
                                </li>
                            ))}
                            {inside.length === 0 && (
                                <li className="flex items-center gap-3 px-3 py-2">
                                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-muted/50">
                                        {file.sourceType && file.sourceType !== "directory-only" ? <AdapterIcon adapterId={file.sourceType} className="size-4" /> : <FolderOpen className="size-4 text-muted-foreground" />}
                                    </span>
                                    <span className="min-w-0 flex-1 truncate text-sm">{contentsOf(file, t)}</span>
                                </li>
                            )}
                            {folders > 0 && inside.length > 0 && (
                                <li className="flex items-center gap-3 px-3 py-2">
                                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-muted/50">
                                        <FolderOpen className="size-4 text-muted-foreground" />
                                    </span>
                                    <span className="min-w-0 flex-1 truncate text-sm">{count(folders, "folder", undefined, t)}</span>
                                </li>
                            )}
                        </ul>
                    </Section>

                    <Section title={t("backups.integrity")}>
                        <div className="flex items-center gap-3 rounded-lg border px-3 py-2">
                            <div className="min-w-0 flex-1">
                                <IntegrityBadge verification={file.verification} />
                                {file.verification && (
                                    <span className="block text-xs text-muted-foreground">
                                        <DateDisplay date={file.verification.verifiedAt} format="Pp" /> · {localizedVerifiedBy(t)[file.verification.trigger] ?? t("common.checked")}
                                    </span>
                                )}
                            </div>
                            {handlers.onVerify && (
                                <Button variant="ghost" size="sm" onClick={handlers.onVerify}>
                                    {file.verification ? t("backups.verifyAgain") : t("check.verify")}
                                </Button>
                            )}
                        </div>
                    </Section>

                    <Section title={t("common.morePasswordsPart")}>
                        <FactList facts={facts} />
                    </Section>

                    {execution && (
                        <p className="flex items-center gap-2 text-xs text-muted-foreground">
                            <Calendar className="size-3.5" aria-hidden="true" />
                            {t("backups.madeByTheRunOf")} <DateDisplay date={execution.startedAt} format="Pp" />
                            {canViewHistory && (
                                <Link href={runHref(execution.id, "backups")} className="font-medium text-foreground hover:underline hover:underline-offset-4">
                                    {t("common.openTheRun")}
                                </Link>
                            )}
                        </p>
                    )}
                </div>
            </ScrollArea>
        </>
    );
}

interface BackupDetailsSheetProps extends Omit<BackupDetailsProps, "data"> {
    open: boolean;
    /** Stays set while the panel slides out, so its content does not vanish halfway. */
    data: BackupDetailsData | null;
    onClose: () => void;
    /** Runs once the panel is gone, to put the focus back where the backup was opened. */
    onCloseAutoFocus?: (event: Event) => void;
}

/** The details of one backup in a panel from the right, for both lists. */
export function BackupDetailsSheet({ open, data, onClose, onCloseAutoFocus, ...props }: BackupDetailsSheetProps) {
    return (
        <Sheet open={open && data !== null} onOpenChange={(next) => !next && onClose()}>
            <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-xl" onCloseAutoFocus={onCloseAutoFocus}>
                {data && <BackupDetails data={data} {...props} />}
            </SheetContent>
        </Sheet>
    );
}
