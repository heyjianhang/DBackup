"use client";

import { useTranslations } from "@/i18n/client";
import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, ChevronRight, ListFilter, LogOut, MapPin, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { revokeUserSessions } from "@/app/actions/auth/user-security";
import { FactList, Section } from "@/components/adapter/connection-details-sections";
import { Notice } from "@/components/dashboard/storage/restore/restore-parts";
import { LinesSkeleton } from "@/components/dashboard/users/user-details-sections";
import { RelativeTime } from "@/components/dashboard/widgets/relative-time";
import { Button } from "@/components/ui/button";
import { CodeBlock } from "@/components/ui/code-block";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { usePageModel } from "@/hooks/use-page-model";
import { useDateFormatter } from "@/hooks/use-date-formatter";
import { listWords } from "@/lib/auth/access-summary";
import { AUDIT_ACTIONS } from "@/lib/core/audit-types";
import { wrapError } from "@/lib/logging/errors";
import { logger } from "@/lib/logging/logger";
import { cn } from "@/lib/utils";
import type { AuditDetails as AuditDetailsModel, AuditRow } from "@/services/audit/audit-types";
import { ActorFace, DeletedTag, GLYPHS, marked, NewPlaceBadge, Sentence } from "./audit-cells";
import { localizedMethodWords, ChangeRows, EntryLines } from "./audit-details-parts";

const log = logger.child({ component: "audit-details" });

interface AuditDetailsProps {
    open: boolean;
    /** Stays set while the panel slides out, so its content does not vanish halfway. */
    row: AuditRow | null;
    onClose: () => void;
    /** Shows only the entries of the record of this one. */
    onRecord: (row: AuditRow) => void;
    /** May sign people out, which changes users. */
    canSignOut: boolean;
    /** Only a platform admin signs out a platform admin, so anyone else gets no Sign out everywhere for one. */
    viewerPlatformAdmin: boolean;
}

/** Everything about one entry in a panel from the right: what changed, who did it from where, and the entries around it. */
export function AuditDetails(props: AuditDetailsProps) {
    const { open, row, onClose } = props;
    return (
        <Sheet open={open && row !== null} onOpenChange={(next) => !next && onClose()}>
            <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-xl">
                {row && <Content {...props} row={row} />}
            </SheetContent>
        </Sheet>
    );
}

function Content({ row, onRecord, canSignOut, viewerPlatformAdmin }: AuditDetailsProps & { row: AuditRow }) {
    const t = useTranslations();
    const { model } = usePageModel<AuditDetailsModel>(`/api/audit/${encodeURIComponent(row.id)}`, "The entry could not be loaded.");
    const details = model?.id === row.id ? model : null;
    const { formatDate } = useDateFormatter();
    const [asking, setAsking] = useState(false);
    const [showStored, setShowStored] = useState(false);
    const Icon = GLYPHS[row.glyph];
    const isSignIn = row.action === AUDIT_ACTIONS.LOGIN;
    const failed = row.action === AUDIT_ACTIONS.LOGIN_FAILED;
    const userId = row.actor.kind === "person" && row.actor.key.startsWith("user:") ? row.actor.key.slice(5) : null;
    const time = (at: string) => formatDate(at, "p");

    return (
        <>
            <SheetHeader className="gap-4 border-b p-5 pr-12">
                <div className="flex min-w-0 items-start gap-3">
                    <span
                        className={cn(
                            "flex size-11 shrink-0 items-center justify-center rounded-lg border",
                            marked(row.kind) ? "border-warning/35 bg-warning/10 text-warning" : "bg-muted"
                        )}
                        aria-hidden="true"
                    >
                        <Icon className="size-5" />
                    </span>
                    <div className="min-w-0">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                            <SheetTitle className="min-w-0 text-base font-semibold">
                                {!failed && row.actor.kind !== "unknown" && <span className="text-muted-foreground">{row.actor.name} </span>}
                                <Sentence parts={failed || row.actor.kind === "unknown" ? row.parts : lowered(row.parts)} />
                            </SheetTitle>
                            {row.newPlace && <NewPlaceBadge />}
                        </div>
                        <SheetDescription className="text-sm text-muted-foreground">
                            {formatDate(row.at, "PP pp")} · <RelativeTime date={row.at} />
                        </SheetDescription>
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {details?.record && (
                        <Button asChild variant="outline" size="sm">
                            <Link href={details.record.href}>
                                <ArrowUpRight />
                                {details.record.label}
                            </Link>
                        </Button>
                    )}
                    {row.resourceId && !isSignIn && (
                        <Button variant="outline" size="sm" onClick={() => onRecord(row)}>
                            <ListFilter />
                            {t("audit.everyEntryOfThisRecord")}
                        </Button>
                    )}
                    {isSignIn && canSignOut && userId && (viewerPlatformAdmin || !row.actor.superAdmin) && (
                        <Button variant="ghost-destructive" size="sm" onClick={() => setAsking(true)}>
                            <LogOut />
                            {t("common.signOutEverywhere")}
                        </Button>
                    )}
                </div>
            </SheetHeader>

            <ScrollArea className="min-h-0 flex-1">
                <div className="space-y-6 p-5">
                    {row.newPlace && details && (
                        <Notice tone="warning" icon={MapPin}>
                            {t("history.networkFirstLogin", { name: row.actor.name, days: details.keptDays })}
                            {details.usualNetworks.length > 0 && t("audit.beforeTheySignedInFrom", { listWords: listWords(details.usualNetworks) })}
                        </Notice>
                    )}

                    {!details ? (
                        <LinesSkeleton rows={3} />
                    ) : (
                        <>
                            {details.changes.length > 0 && (
                                <Section title={t("audit.whatChanged")} aside={`${details.changes.length} ${t.unit(details.changes.length, "change", "changes")}`}>
                                    <ChangeRows rows={details.changes} />
                                </Section>
                            )}

                            {(isSignIn || failed) && (
                                <Section title={t("audit.whereFrom")}>
                                    <FactList
                                        columns={1}
                                        facts={[
                                            { label: t("common.address"), value: row.ipAddress ?? t("audit.notKnown") },
                                            { label: t("audit.browser"), value: <span title={details.browser ?? undefined}>{row.device ?? t("audit.notKnown")}</span> },
                                            ...(isSignIn && details.session
                                                ? [{
                                                      label: t("audit.session"),
                                                      value: details.session.endedAt
                                                          ? t("common.at", { detail: details.session.signedOut ? t("audit.signedOut") : t("audit.untilTheNextSignIn"), time: time(details.session.endedAt) })
                                                          : t("audit.noSignOutOrNewSign"),
                                                  }]
                                                : []),
                                        ]}
                                    />
                                    {failed && (
                                        <p className="flex items-center gap-2 text-xs text-muted-foreground">
                                            <ShieldAlert className="size-3.5 shrink-0" aria-hidden="true" />
                                            {t("audit.settingsRateLimitsDecidesHowMany")}
                                        </p>
                                    )}
                                </Section>
                            )}

                            {!isSignIn && !failed && (
                                <Section title={t("audit.who")}>
                                    <div className="flex min-w-0 items-center gap-3">
                                        <ActorFace actor={row.actor} size="md" />
                                        <div className="min-w-0">
                                            <div className="flex min-w-0 items-center gap-1.5 text-sm font-medium">
                                                <span className="truncate">{row.actor.name}</span>
                                                {row.actor.deleted && <DeletedTag />}
                                                {row.actor.sub && !row.actor.deleted && <span className="truncate text-xs font-normal text-muted-foreground">{row.actor.sub}</span>}
                                            </div>
                                            <div className="truncate text-xs text-muted-foreground">
                                                {details.signIn
                                                    ? t("audit.signedInAt", { time: time(details.signIn.at), detail: details.signIn.method && localizedMethodWords(t)[details.signIn.method] ? t("audit.with", { value: localizedMethodWords(t)[details.signIn.method] }) : "", detail3: details.signIn.device ? `, ${details.signIn.device}` : "", detail4: details.signIn.ipAddress ? `, ${details.signIn.ipAddress}` : "" })
                                                    : row.actor.kind === "key" ? t("audit.throughTheAPIWithThePermissions") : [row.device, row.ipAddress].filter(Boolean).join(", ") || t("audit.whereFromIsNotKnown")}
                                            </div>
                                        </div>
                                    </div>
                                </Section>
                            )}

                            {isSignIn && details.session && (
                                <Section title={t("audit.inThisSession")} aside={details.session.endedAt ? t("common.toAuditDetails", { time: time(row.at), time2: time(details.session.endedAt) }) : t("audit.since", { time: time(row.at) })}>
                                    {details.session.lines.length === 0 ? (
                                        <p className="text-sm text-muted-foreground">{t("audit.nothingInTheLog")}</p>
                                    ) : (
                                        <EntryLines lines={details.session.lines} withWho={false} time={time} />
                                    )}
                                </Section>
                            )}

                            {details.earlier.length > 0 && (
                                <Section title={t("audit.earlierEntriesOfThisRecord")} aside={t("common.theAuditLogKeepsDays", { keptDays: details.keptDays })}>
                                    <EntryLines lines={details.earlier} />
                                </Section>
                            )}

                            {details.stored && (
                                <Section
                                    title={t("audit.storedDetails")}
                                    aside={
                                        <button type="button" onClick={() => setShowStored((current) => !current)} className="inline-flex items-center gap-1 rounded-sm font-medium text-foreground outline-none hover:underline hover:underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring/50">
                                            <ChevronRight className={cn("size-3.5 transition-transform", showStored && "rotate-90")} aria-hidden="true" />
                                            {showStored ? t("common.hide") : t("common.show")}
                                        </button>
                                    }
                                >
                                    {showStored ? <CodeBlock name="details.json" code={details.stored} language="json" /> : <p className="text-sm text-muted-foreground">{t("audit.whatTheEntryHoldsAsIt")}</p>}
                                </Section>
                            )}
                        </>
                    )}
                </div>
            </ScrollArea>

            {asking && userId && (
                <ConfirmDialog
                    open
                    onOpenChange={(next) => !next && setAsking(false)}
                    title={t("common.signOutEverywhereAuditDetails", { name: row.actor.name })}
                    note={t("common.everyBrowserHasToSignIn")}
                    description={t("audit.theirSessionsEndAtOnceThe")}
                    icon={LogOut}
                    confirmLabel={t("common.signOutEverywhere")}
                    destructive
                    onConfirm={async () => {
                        try {
                            const result = await revokeUserSessions(userId);
                            if (result.success) toast.success(t("common.isSignedOut", { name: row.actor.name }));
                            else toast.error(result.error || t("common.thatDidNotWork"));
                        } catch (error) {
                            // Without the right to change users the action throws instead of answering.
                            log.warn("Signing a user out failed", { userId }, wrapError(error));
                            toast.error(t("common.thatDidNotWork"));
                        }
                        setAsking(false);
                    }}
                />
            )}
        </>
    );
}

/** "Changed the job" after a name reads "Manu changed the job". */
function lowered(parts: AuditRow["parts"]): AuditRow["parts"] {
    if (parts.length === 0 || parts[0].strong) return parts;
    const [first, ...rest] = parts;
    return [{ ...first, text: first.text.charAt(0).toLowerCase() + first.text.slice(1) }, ...rest];
}
