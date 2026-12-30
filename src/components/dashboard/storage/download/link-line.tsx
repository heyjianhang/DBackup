"use client";

import { useTranslations } from "@/i18n/client";
import { CircleCheck, Clock, Link2, Loader2, RefreshCw } from "lucide-react";
import { Notice } from "@/components/dashboard/storage/restore/restore-parts";
import { Button } from "@/components/ui/button";
import { useDateFormatter } from "@/hooks/use-date-formatter";
import { cn } from "@/lib/utils";
import type { DownloadLink } from "./use-download-link";

function minutes(seconds: number): string {
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function capital(text: string): string {
    return text.charAt(0).toUpperCase() + text.slice(1);
}

interface LinkLineProps {
    link: DownloadLink;
    canDownload: boolean;
    /** What holds the link, like "the command" or "the commands". */
    holder: string;
    plural?: boolean;
    onCreate: () => void;
    /** Why no link can be made yet, like a pick that is still empty. */
    blocked?: string | null;
}

/**
 * Whether the commands hold a link that works, with the way to make one or a new one. A link
 * works for one download, so the line says when it was fetched and asks for a new one then.
 */
export function LinkLine({ link, canDownload, holder, plural = false, onCreate, blocked }: LinkLineProps) {
    const t = useTranslations();
    const { formatDate } = useDateFormatter();
    if (!canDownload) {
        return (
            <Notice tone="warning" title={t("download.theLinkNeedsTheDownloadPermission")}>
                {t("download.commandFetches", { holder: capital(holder), suffix: plural ? "" : "es" })}
            </Notice>
        );
    }

    const make = (label: string, Icon: typeof Link2) => (
        <Button variant="outline" size="sm" onClick={onCreate} disabled={link.creating || !!blocked} className="flex-1 sm:flex-none">
            {link.creating ? <Loader2 className="animate-spin" /> : <Icon />}
            {label}
        </Button>
    );
    const line = (tone: "muted" | "success" | "warning", Icon: typeof Link2, title: string, text: React.ReactNode, action: React.ReactNode) => (
        <div
            className={cn(
                "flex flex-wrap items-center gap-3 rounded-lg border px-3 py-2.5 text-sm",
                tone === "success" ? "border-success/30 bg-success/5" : tone === "warning" ? "border-warning/30 bg-warning/5" : "bg-muted/40",
            )}
        >
            <Icon className={cn("size-4 shrink-0", tone === "success" ? "text-success" : tone === "warning" ? "text-warning" : "text-muted-foreground")} aria-hidden="true" />
            <div className="min-w-0 flex-1">
                <p className="font-medium">{title}</p>
                <p className="text-muted-foreground">{text}</p>
            </div>
            {action}
        </div>
    );

    if (link.fetched) {
        const where = link.fetched.from ? t("common.fromAuditStrip", { ipAddress: link.fetched.from }) : "";
        return line("warning", CircleCheck, t("download.fetchedAt", { formatDate: formatDate(new Date(link.fetched.at), "p"), where }),
            t("download.aLinkWorksForOneDownload", { inflection: plural ? "them" : "it" }), make(t("download.newLink"), RefreshCw));
    }
    if (link.expired) {
        return line("warning", Clock, t("download.theLinkInRanOut", { holder }), t("download.nobodyFetchedItWithinFiveMinutes"), make(t("download.newLink"), RefreshCw));
    }
    if (link.url) {
        return line("success", CircleCheck, t("download.theLinkIsIn", { holder }), (
            <>
                {t("download.itWorksForOneDownloadAnd")} <span className="tabular-nums">{minutes(link.secondsLeft)}</span>{t("download.nobodyHasFetchedItYet")}
            </>
        ), make(t("download.newLink"), RefreshCw));
    }
    return line("muted", Link2, t("download.needADownloadLink", { capital: capital(holder), suffix: plural ? "" : "s" }),
        blocked ?? t("download.itWorksForOneDownloadWithin", { inflection: plural ? "them" : "it" }), make(t("download.makeTheLink"), Link2));
}
