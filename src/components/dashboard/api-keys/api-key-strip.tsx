"use client";

import { useTranslations } from "@/i18n/client";
import { CircleDashed, Hourglass, KeyRound, PenLine, UserRound } from "lucide-react";
import { ExplorerStrip } from "@/components/dashboard/storage/explorer/explorer-strip";
import { listed } from "@/components/dashboard/users/user-strip";
import type { ApiKeysModel } from "@/services/auth/api-keys-types";

/** The numbers above the keys: which run out soon, which were never used, which do more than read, and whose they are. */
export function ApiKeysStrip({ model }: { model: ApiKeysModel | null }) {
    const t = useTranslations();
    const stats = model?.stats;
    const parts = stats
        ? [t("apikeys.active", { working: stats.working }), ...(stats.disabled > 0 ? [t("apikeys.disabled", { disabled: stats.disabled })] : []), ...(stats.expired > 0 ? [t("apikeys.expired", { expired: stats.expired })] : [])]
        : [];
    return (
        <ExplorerStrip joined
            cells={[
                { label: t("common.keys"), icon: KeyRound, value: stats ? stats.keys.toLocaleString() : "-", extra: stats ? (stats.keys === 0 ? t("common.noneYetConnectionStrip") : parts.join(", ")) : " " },
                {
                    label: t("apikeys.runOutSoon"),
                    icon: Hourglass,
                    value: stats ? stats.soon.length.toLocaleString() : "-",
                    tone: stats && stats.soon.length > 0 ? "warning" : undefined,
                    extra: stats && stats.soon.length > 0 ? t("apikeys.withinTwoWeeks", { listed: listed(stats.soon, t) }) : t("apikeys.noneWithinTwoWeeks"),
                },
                {
                    label: t("apikeys.neverUsed"),
                    icon: CircleDashed,
                    value: stats ? stats.never.length.toLocaleString() : "-",
                    extra: stats && stats.never.length > 0 ? listed(stats.never, t) : t("apikeys.everyKeyWasUsed"),
                },
                {
                    label: t("apikeys.moreThanReading"),
                    icon: PenLine,
                    value: stats ? stats.beyondReading.length.toLocaleString() : "-",
                    unit: stats ? (t.unit(stats.beyondReading.length, "key", "keys")) : undefined,
                    extra: stats && stats.beyondReading.length > 0 ? listed(stats.beyondReading, t) : t("apikeys.everyKeyOnlyReads"),
                },
                {
                    label: t("apikeys.owners"),
                    icon: UserRound,
                    value: stats ? stats.owners.length.toLocaleString() : "-",
                    extra: stats && stats.owners.length > 0 ? listed(stats.owners, t) : " ",
                },
            ]}
        />
    );
}
