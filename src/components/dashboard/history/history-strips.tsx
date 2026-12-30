"use client";

import { useTranslations } from "@/i18n/client";
import { CircleCheck, CircleX, LoaderCircle, MessageSquare, ScrollText, Send, TriangleAlert, Zap } from "lucide-react";
import { ExplorerStrip } from "@/components/dashboard/storage/explorer/explorer-strip";
import { RelativeTime } from "@/components/dashboard/widgets/relative-time";
import { Skeleton } from "@/components/ui/skeleton";
import { successShare } from "@/lib/core/success-share";
import type { NotificationStats } from "@/services/notifications/notification-log-service";
import type { RunStats } from "@/services/history/run-types";

/** A number that is still on its way, so the tile does not read as none. */
const LOADING = <Skeleton className="inline-block h-4 w-10 align-middle" />;

/** The numbers above the runs: the last 30 days, and what runs and waits right now. */
export function RunsStrip({ stats }: { stats: RunStats | null }) {
    const t = useTranslations();
    const live = stats ? stats.running.length + stats.queued.length : 0;
    const liveText = !stats || live === 0
        ? t("common.nothingRunsRightNow")
        : [stats.running[0] && t("stats.executing", { value: stats.running[0] }), stats.queued[0] && t("history.waits", { value: stats.queued[0] })].filter(Boolean).join(", ");
    // Of the runs that finished, like every success share of the app, see success-share.ts.
    const share = stats ? successShare(stats) : null;
    const finished = stats ? stats.succeeded + stats.partial + stats.failed : 0;
    return (
        <ExplorerStrip joined
            cells={[
                { label: t("stats.count"), icon: ScrollText, value: stats ? stats.total.toLocaleString() : LOADING, extra: t("common.inTheLast30Days") },
                { label: t("stats.rate"), icon: CircleCheck, value: share !== null ? share.toLocaleString() : stats ? "-" : LOADING, unit: share !== null ? "%" : undefined, tone: share === 100 ? "success" : undefined, extra: stats ? t("stats.finished", { ok: stats.succeeded.toLocaleString(), finished: finished.toLocaleString() }) : " " },
                {
                    label: t("run.failed"),
                    icon: CircleX,
                    value: stats ? stats.failed.toLocaleString() : LOADING,
                    tone: stats && stats.failed > 0 ? "destructive" : undefined,
                    extra: stats?.lastFailed ? <>{t("common.theLast")} <RelativeTime date={stats.lastFailed.at} />, {stats.lastFailed.name}</> : t("history.noneIn30Days"),
                },
                {
                    label: t("run.partial"),
                    icon: TriangleAlert,
                    value: stats ? stats.partial.toLocaleString() : LOADING,
                    tone: stats && stats.partial > 0 ? "warning" : undefined,
                    extra: stats?.lastPartial ? t("history.aCopyIsMissingTheLast", { name: stats.lastPartial.name }) : t("history.everyCopyStored"),
                },
                { label: t("stats.live"), icon: LoaderCircle, value: stats ? live.toLocaleString() : LOADING, extra: liveText },
            ]}
        />
    );
}

/** The numbers above the notifications, over the last 30 days. */
export function NotificationsStrip({ stats }: { stats: NotificationStats | null }) {
    const t = useTranslations();
    return (
        <ExplorerStrip joined
            cells={[
                { label: t("history.sent"), icon: Send, value: stats ? stats.sent.toLocaleString() : LOADING, extra: t("common.inTheLast30Days") },
                {
                    label: t("run.failed"),
                    icon: CircleX,
                    value: stats ? stats.failed.toLocaleString() : LOADING,
                    tone: stats && stats.failed > 0 ? "destructive" : undefined,
                    extra: stats?.lastFailed ? <>{t("history.theLastTo")} {stats.lastFailed.channelName}, <RelativeTime date={stats.lastFailed.at} /></> : t("history.everyMessageWentOut"),
                },
                { label: t("common.channels"), icon: MessageSquare, value: stats ? stats.channels.length.toLocaleString() : LOADING, extra: stats && stats.channels.length > 0 ? stats.channels.join(", ") : t("history.noneSentIn30Days") },
                { label: t("common.events"), icon: Zap, value: stats ? stats.events.toLocaleString() : LOADING, extra: t("history.kindsOfMessageSent") },
            ]}
        />
    );
}
