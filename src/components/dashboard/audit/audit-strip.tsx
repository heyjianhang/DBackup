"use client";

import { useTranslations } from "@/i18n/client";
import { zhCN } from "date-fns/locale/zh-CN";
import { english } from "@/i18n/translate";
import { LogIn, Pencil, ScrollText, ShieldAlert, ShieldX } from "lucide-react";
import { formatDistanceToNowStrict } from "date-fns";
import { ExplorerStrip } from "@/components/dashboard/storage/explorer/explorer-strip";
import { listWords } from "@/lib/auth/access-summary";
import type { AuditStats } from "@/services/audit/audit-types";

const many = (value: number, one: string, more: string, t = english) => t.count(value, one, more);

/** The numbers above the entries: everything, the sign-ins, the changes, what hands out data and the failed sign-ins. */
export function AuditStrip({ stats }: { stats: AuditStats | null }) {
    const t = useTranslations();
    const sensitive = stats
        ? [
              ...(stats.sensitive.reveals > 0 ? [many(stats.sensitive.reveals, "secret revealed", "secrets revealed", t)] : []),
              ...(stats.sensitive.downloads > 0 ? [many(stats.sensitive.downloads, "download", "downloads", t)] : []),
              ...(stats.sensitive.restores > 0 ? [many(stats.sensitive.restores, "restore", "restores", t)] : []),
          ]
        : [];
    const last = stats?.failed.last;
    return (
        <ExplorerStrip joined
            cells={[
                {
                    label: t("audit.entries"),
                    icon: ScrollText,
                    value: stats ? stats.entries.toLocaleString() : "-",
                    extra: stats ? t("audit.inTheLastDaysKeptDays", { days: stats.days, keptDays: stats.keptDays }) : " ",
                },
                {
                    label: t("common.signIns"),
                    icon: LogIn,
                    value: stats ? stats.signIns.count.toLocaleString() : "-",
                    extra: stats
                        ? t("audit.by", { many: many(stats.signIns.people, "person", "people", t), detail: stats.signIns.newPlaces > 0 ? t("audit.fromANewPlace", { newPlaces: stats.signIns.newPlaces }) : "" })
                        : " ",
                },
                {
                    label: t("common.changes"),
                    icon: Pencil,
                    value: stats ? stats.changes.count.toLocaleString() : "-",
                    extra: stats ? (stats.changes.areas.length > 0 ? t("audit.mostTo", { listWords: listWords(stats.changes.areas) }) : t("audit.nothingChanged")) : " ",
                },
                {
                    label: t("audit.sensitive"),
                    icon: ShieldAlert,
                    value: stats ? stats.sensitive.count.toLocaleString() : "-",
                    tone: stats && stats.sensitive.count > 0 ? "warning" : undefined,
                    extra: stats ? (sensitive.length > 0 ? sensitive.join(", ") : t("audit.noSecretRevealedNothingDownloaded")) : " ",
                },
                {
                    label: t("audit.failedSignIns"),
                    icon: ShieldX,
                    value: stats ? stats.failed.count.toLocaleString() : "-",
                    tone: stats && stats.failed.count > 0 ? "warning" : undefined,
                    extra: stats
                        ? last
                            ? t("audit.theLast", { time: formatDistanceToNowStrict(new Date(last.at), { locale: t.locale === "zh-CN" ? zhCN : undefined, addSuffix: true }), detail: last.ipAddress ? t("common.fromAuditStrip", { ipAddress: last.ipAddress }) : "" })
                            : "none"
                        : " ",
                },
            ]}
        />
    );
}
