"use client";

import { useTranslations } from "@/i18n/client";
import { ArrowRightLeft, Download, Info, Loader2, Lock, Play, RotateCcw, ShieldCheck } from "lucide-react";
import { AdapterIcon } from "@/components/adapter/adapter-icon";
import { kindNames } from "@/components/adapter/connection-columns";
import { FactList, Section } from "@/components/adapter/connection-details-sections";
import { IntegrityBadge } from "@/components/dashboard/storage/explorer/explorer-cells";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { DateDisplay } from "@/components/utils/date-display";
import { formatBytes } from "@/lib/utils";
import { checkOf, FormerTag, ProviderChip } from "./shared-cells";
import { formerLabel, isFormer, madeAt, madeAtText, onDemandLine, starterOf, type SharedRow } from "./shared-model";

interface SharedDetailsProps {
    row: SharedRow;
    /** Left out for a viewer who may not download. */
    onDownload?: () => void;
    /** Left out for a viewer who may not restore and for a database that is no longer theirs. */
    onRestore?: () => void;
    downloading: boolean;
    /** Back up now, left out where the provider allows none or the viewer may not start one. */
    onBackUp?: () => void;
    /** Whether a backup can start right now: room left today and none running. */
    backUpReady: boolean;
    backingUp: boolean;
}

function Note({ icon: Icon, children }: { icon: typeof Info; children: React.ReactNode }) {
    return (
        <p className="flex gap-2.5 rounded-lg border bg-muted/30 px-3 py-2.5 text-sm">
            <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span>{children}</span>
        </p>
    );
}

/** Everything about one shared backup: where it comes from, the backup itself and what it can do. */
function SharedDetails({ row, onDownload, onRestore, downloading, onBackUp, backUpReady, backingUp }: SharedDetailsProps) {
    const t = useTranslations();
    const { database } = row;
    const former = isFormer(database);
    const made = madeAt(row);
    const kind = kindNames.get(database.adapterId) ?? database.adapterId;
    const size = row.dump
        ? `${formatBytes(row.dump.stored, 1)}${row.dump.unpacked > row.dump.stored ? t("shared.unpackedSharedDetails", { size: formatBytes(row.dump.unpacked, 1) }) : ""}`
        : "Not read yet";
    const starter = starterOf(row, t);

    return (
        <>
            <SheetHeader className="gap-4 border-b p-5 pr-12">
                <div className="flex min-w-0 items-start gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border bg-muted/50" aria-hidden="true">
                        <AdapterIcon adapterId={database.adapterId} className="size-5" />
                    </span>
                    <div className="min-w-0">
                        <SheetTitle className="flex min-w-0 items-center gap-2 text-lg font-semibold">
                            <span className="truncate">{database.databaseName}</span>
                            {former && <FormerTag label={formerLabel(database, t)} />}
                        </SheetTitle>
                        <SheetDescription className="truncate text-sm text-muted-foreground tabular-nums">
                            <DateDisplay date={row.createdAt} format="PPp" />
                            {row.dump && <> · {formatBytes(row.dump.stored, 1)}</>}
                        </SheetDescription>
                    </div>
                </div>
                {(onDownload || onRestore || onBackUp) && (
                    <div className="flex flex-wrap items-center gap-2">
                        {onDownload && (
                            <Button variant="outline" size="sm" onClick={onDownload} disabled={downloading}>
                                {downloading ? <Loader2 className="animate-spin" /> : <Download />}
                                {downloading ? t("shared.preparing") : t("common.download")}
                            </Button>
                        )}
                        {onRestore && (
                            <Button variant="outline" size="sm" onClick={onRestore}>
                                <RotateCcw />
                                {t("restore.target")} {database.databaseName}
                            </Button>
                        )}
                        {onBackUp && (
                            <Button variant="outline" size="sm" onClick={onBackUp} disabled={!backUpReady}>
                                {backingUp ? <Loader2 className="animate-spin" /> : <Play />}
                                {t("common.backUpNow")}
                            </Button>
                        )}
                        {onBackUp && database.onDemand && <span className="text-xs text-muted-foreground">{onDemandLine(database.onDemand, t)}</span>}
                    </div>
                )}
            </SheetHeader>

            <ScrollArea className="min-h-0 flex-1">
                <div className="space-y-6 p-5">
                    <Section title={t("shared.whereItComesFrom")}>
                        <FactList
                            columns={1}
                            facts={[
                                { label: t("common.database"), value: database.databaseName },
                                { label: t("common.server"), value: `${database.serverName} · ${kind}${database.serverGone ? t("shared.deleted") : ""}` },
                                ...(made ? [{ label: t("shared.thisBackup"), value: madeAtText(made, database.databaseName, t) }] : []),
                                ...(database.movedFrom.length > 0
                                    ? [{
                                        label: t("shared.movedFrom"),
                                        value: (
                                            <span className="grid justify-items-end gap-0.5">
                                                {database.movedFrom.map((place) => (
                                                    <span key={`${place.sourceId}/${place.databaseName}`}>
                                                        {place.databaseName} {t("common.on")} {place.serverName}{place.until && <>{t("common.until")} <DateDisplay date={place.until} format="P" /></>}
                                                    </span>
                                                ))}
                                            </span>
                                        ),
                                    }]
                                    : []),
                                { label: t("common.providedByConnectionProvided"), value: <ProviderChip name={database.providerName} /> },
                                database.until
                                    ? { label: t("common.yours"), value: <><DateDisplay date={database.since} format="P" /> {t("common.toAssignmentOnDemandDialog")} <DateDisplay date={database.until} format="P" /></> }
                                    : { label: t("common.yoursSince"), value: <DateDisplay date={database.since} format="P" /> },
                            ]}
                        />
                    </Section>

                    <Section title={t("common.theBackup")}>
                        <FactList
                            columns={1}
                            facts={[
                                { label: t("common.made"), value: <DateDisplay date={row.createdAt} format="Pp" /> },
                                { label: t("history.starter"), value: `${starter.label} · ${starter.who}` },
                                { label: t("history.size"), value: size },
                                { label: t("backup.encrypt"), value: row.encrypted ? "Encrypted" : t("common.notEncrypted") },
                                {
                                    label: t("common.checkedRunStrip"),
                                    value: row.verification
                                        ? <span className="inline-flex items-center gap-2"><IntegrityBadge verification={checkOf(row)} /><DateDisplay date={row.verification.at} format="Pp" className="text-xs text-muted-foreground" /></span>
                                        : <IntegrityBadge verification={undefined} />,
                                },
                            ]}
                        />
                    </Section>

                    <Section title={t("shared.whatYouCanDoWithIt")}>
                        <div className="space-y-2">
                            <Note icon={Download}>{t("shared.downloadHandsOutTheDumpOf")} {row.databaseName} {t("shared.aloneUnpackedAndDecrypted")}</Note>
                            {database.serverGone ? (
                                <Note icon={Lock}>{t("shared.theServerOf")} {database.databaseName} {t("shared.wasDeletedSoThisBackupDoes")}</Note>
                            ) : former ? (
                                <Note icon={Lock}>{database.databaseName} {t("shared.isNoLongerYoursSoThis")}</Note>
                            ) : (
                                <Note icon={Lock}>{t("shared.restorePutsItBackInto")} {database.databaseName} {t("common.on")} {database.serverName}{t("shared.anotherTargetNeedsTheDownload")}</Note>
                            )}
                            {made && !former && <Note icon={ArrowRightLeft}>{t("shared.theDatabaseMovedSinceThisBackup")} {database.databaseName} {t("shared.atItsNewPlace")}</Note>}
                            {onBackUp && <Note icon={Play}>{t("shared.backUpNowStartsABackup")} {database.databaseName} {t("shared.onTheServerOf")} {database.providerName}, {database.onDemand?.perDay ?? 0} {t("shared.aDayAtMostItShows")}</Note>}
                            {row.verification?.passed && <Note icon={ShieldCheck}>{database.providerName} {t("shared.checkedThisBackupAfterItWas")}</Note>}
                        </div>
                    </Section>
                </div>
            </ScrollArea>
        </>
    );
}

interface SharedDetailsSheetProps extends Omit<SharedDetailsProps, "row"> {
    open: boolean;
    /** Stays set while the panel slides out, so its content does not vanish halfway. */
    row: SharedRow | null;
    onClose: () => void;
    /** Once the panel is gone, like the timeline, which opens its list again. */
    onCloseAutoFocus?: (event: Event) => void;
}

/** The details of one shared backup in a panel from the right, like the details of an own backup. */
export function SharedDetailsSheet({ open, row, onClose, onCloseAutoFocus, ...props }: SharedDetailsSheetProps) {
    return (
        <Sheet open={open && row !== null} onOpenChange={(next) => !next && onClose()}>
            <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-xl" onCloseAutoFocus={onCloseAutoFocus}>
                {row && <SharedDetails row={row} {...props} />}
            </SheetContent>
        </Sheet>
    );
}
