"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import { X } from "lucide-react";
import { TenantTileMark } from "@/components/tenant/tenant-pick";
import { Button } from "@/components/ui/button";
import { DateDisplay } from "@/components/utils/date-display";
import { backupsIn, daysHeld, type HoldLine, type HoldSegment } from "./assignment-timeline-model";
import { countOf, movedText } from "./assignment-model";

interface HoldDetailProps {
    line: HoldLine;
    segment: HoldSegment;
    /** The segment after it, which says how its time ended. */
    next: HoldSegment | null;
    /** When the backups of the database were made, of the ones kept. */
    dates: string[] | undefined;
    /** The tenant of the server. */
    tenantName: string;
    now: Date;
    onClose: () => void;
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div className="min-w-0">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-0.5 text-sm">{children}</dd>
        </div>
    );
}

/** How a stretch ended, by what came after it. */
function endedText(next: HoldSegment | null, tenantName: string, name: string, t = english): React.ReactNode {
    if (!next) return t("explorer.itLasts");
    if (next.movedTo) return <>{t("explorer.movedAssignmentTimelineDetail")} {movedText(next.movedTo, name, t)}</>;
    if (next.via === "assignment") return <>{next.tenantName} {t("explorer.gotItByName")}</>;
    if (next.via === "rule") return <>{t("explorer.theRuleAssignmentTimelineDetail")} <span className="font-mono">{next.pattern}</span> {t("explorer.gaveItTo")} {next.tenantName}</>;
    return <>{t("explorer.takenBackOnly")} {tenantName} {t("common.since")}</>;
}

/** The stretch picked in the timeline: who held the database, how, from when to when and the backups of that time. */
export function HoldDetail({ line, segment, next, dates, tenantName, now, onClose }: HoldDetailProps) {
    const t = useTranslations();
    const days = daysHeld(segment, now);
    const kept = backupsIn(dates, segment);
    const holder = segment.tenantName ?? t("common.onlyAuditTab", { label: tenantName });
    return (
        <section aria-label={t("explorer.withAssignmentTimelineDetail", { name: line.name, holder })} className="mx-5 mb-5 rounded-lg border bg-muted/20 p-4">
            <div className="flex items-start gap-3">
                <p className="min-w-0 flex-1 text-sm">
                    <span className="font-semibold">{line.name} {t("common.with")} {holder}</span>
                    <span className="ml-2 text-xs text-muted-foreground">{t("explorer.pickedInTheTimeline")}</span>
                </p>
                <Button variant="ghost" className="size-8 shrink-0 p-0" onClick={onClose} aria-label={t("explorer.closeTheDetails")}>
                    <X />
                </Button>
            </div>
            <dl className="mt-3 grid gap-4 sm:grid-cols-3 xl:grid-cols-6">
                <Fact label={t("common.database")}>{line.name}{!line.listed && <span className="text-muted-foreground">{t("explorer.noLongerOnTheServer")}</span>}</Fact>
                <Fact label={t("nav.tenant")}>
                    {segment.tenantName ? (
                        <span className="inline-flex min-w-0 items-center gap-1.5 rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium">
                            <TenantTileMark name={segment.tenantName} className="size-4 rounded-sm border-0 bg-transparent text-[8px]" />
                            <span className="truncate">{segment.tenantName}</span>
                        </span>
                    ) : <span className="text-muted-foreground">{t("explorer.nobodyElse")}</span>}
                </Fact>
                <Fact label={t("explorer.heldAssignmentTimelineDetail")}>
                    {segment.from === null ? t("explorer.fromTheStart") : <DateDisplay date={new Date(segment.from)} format="P" />}
                    {t("explorer.to")}
                    {segment.to === null ? t("common.now") : <DateDisplay date={new Date(segment.to)} format="P" />}
                    {days !== null && <span className="text-muted-foreground">, {countOf(days, "day", undefined, t)}</span>}
                </Fact>
                <Fact label={t("common.how")}>
                    {segment.via === "assignment"
                        ? <>{t("explorer.givenByName")}{segment.byName && <> {t("common.byAssignmentTimelineDetail")} {segment.byName}</>}</>
                        : segment.via === "rule"
                            ? <>{t("explorer.theRule")} <span className="font-mono">{segment.pattern}</span></>
                            : segment.movedTo ? <>{t("explorer.moved")} {movedText(segment.movedTo, line.name, t)}</> : t("explorer.givenToNobody")}
                </Fact>
                <Fact label={t("explorer.ended")}>
                    {segment.to === null ? t("explorer.itLasts") : <><DateDisplay date={new Date(segment.to)} format="P" />, {endedText(next, tenantName, line.name, t)}</>}
                </Fact>
                <Fact label={t("explorer.backupsOfThatTime")}>
                    {countOf(kept, "backup", undefined, t)} {t("explorer.stillKept")}{segment.tenantName && kept > 0 && segment.to !== null && <span className="text-muted-foreground">, {segment.tenantName} {t("explorer.downloadsThemAsFormer")}</span>}
                </Fact>
            </dl>
        </section>
    );
}
