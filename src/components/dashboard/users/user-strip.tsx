"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import { LogIn, MonitorSmartphone, ShieldCheck, UserX, Users } from "lucide-react";
import { ExplorerStrip } from "@/components/dashboard/storage/explorer/explorer-strip";
import { listWords } from "@/lib/auth/access-summary";
import type { UsersModel } from "@/services/user/users-types";

/** "Sara Nguyen", "Jana Keller and Sara Nguyen", "Jana Keller and 2 more". */
export function listed(names: string[], t = english): string {
    return names.length <= 2 ? listWords(names) : t("common.andMore", { shown: names[0], value: names.length - 1 });
}

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

/**
 * The numbers above the users: who has no group, who signs in with a password alone, who never
 * signed in. In All tenants an account without a tenant is the one that sees nothing.
 */
export function UsersStrip({ model }: { model: UsersModel | null }) {
    const t = useTranslations();
    const stats = model?.stats;
    const all = model?.allTenants ?? false;
    const withoutGroup = stats?.withoutGroup ?? [];
    const passwordOnly = stats?.passwordOnly ?? [];
    const never = stats?.never ?? [];
    return (
        <ExplorerStrip joined
            cells={[
                {
                    label: t("common.users"),
                    icon: Users,
                    value: stats ? stats.users.toLocaleString() : "-",
                    extra: stats ? `${stats.inGroup.toLocaleString()} ${all ? t("users.inATenantOrOnThe") : t("users.inAGroup")}` : " ",
                },
                {
                    label: all ? t("users.inNoTenant") : t("users.withoutAGroup"),
                    icon: UserX,
                    value: stats ? withoutGroup.length.toLocaleString() : "-",
                    tone: withoutGroup.length > 0 ? "warning" : undefined,
                    extra: withoutGroup.length > 0
                        ? t("users.nothing", { listed: listed(withoutGroup, t), inflection: plural(withoutGroup.length, "can sign in but sees", "can sign in but see") })
                        : all ? t("users.everyoneWorksInATenantOr") : t("common.everyoneHasAGroup"),
                },
                {
                    label: t("users.secondFactor"),
                    icon: ShieldCheck,
                    value: stats ? stats.protected.toLocaleString() : "-",
                    unit: stats ? t("common.ofConnectionStrip", { count: stats.users.toLocaleString() }) : undefined,
                    extra: passwordOnly.length > 0
                        ? t("users.aPasswordOnly", { listed: listed(passwordOnly, t), inflection: plural(passwordOnly.length, "uses", "use") })
                        : t("users.nobodySignsInWithAPassword"),
                },
                {
                    label: t("users.signedIn"),
                    icon: LogIn,
                    value: stats ? stats.signedIn.toLocaleString() : "-",
                    unit: t("users.in30Days"),
                    extra: never.length > 0 ? t("users.never", { listed: listed(never, t) }) : t("users.everyoneAtLeastOnce"),
                },
                {
                    label: t("common.sessions"),
                    icon: MonitorSmartphone,
                    value: stats ? stats.sessions.toLocaleString() : "-",
                    unit: t("users.openSessions"),
                    extra: stats && stats.sessions > 0 ? t("users.browserCount", { count: stats.devices.toLocaleString(), suffix: stats.devices === 1 ? "" : "s" }) : t("users.noBrowserSignedIn"),
                },
            ]}
        />
    );
}
