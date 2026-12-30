"use client";

import { useTranslations } from "@/i18n/client";
import { CircleDashed, Eye, Trash2, UserCheck, Users } from "lucide-react";
import { ExplorerStrip } from "@/components/dashboard/storage/explorer/explorer-strip";
import { listed } from "@/components/dashboard/users/user-strip";
import type { GroupsModel } from "@/services/user/groups-types";

/**
 * The numbers above the groups: who is in none, which groups may delete backups or reveal secrets,
 * which have nobody in them. On the Platform the groups of every tenant, with their members.
 */
export function GroupsStrip({ model }: { model: GroupsModel | null }) {
    const t = useTranslations();
    const stats = model?.stats;
    const everyTenant = model?.allTenants ?? false;
    const here = everyTenant ? t("groups.inItsTenant") : "here";
    const outside = stats ? stats.people - stats.inGroup : 0;
    const builtIn = model?.groups.filter((group) => group.superAdmin).length ?? 0;
    const members = model?.groups.reduce((sum, group) => sum + group.members.length, 0) ?? 0;
    const tenants = new Set(model?.groups.map((group) => group.tenantId)).size;
    return (
        <ExplorerStrip joined
            cells={[
                {
                    label: t("common.groups"),
                    icon: Users,
                    value: stats ? stats.groups.toLocaleString() : "-",
                    extra: stats ? t("common.builtInOfYours", { builtIn, value: (stats.groups - builtIn).toLocaleString() }) : " ",
                },
                everyTenant ? {
                    label: t("common.memberships"),
                    icon: UserCheck,
                    value: stats ? members.toLocaleString() : "-",
                    extra: stats ? t("groups.inAPersonHoldsOneGroup", { tenants: tenants.toLocaleString(), value: t.unit(tenants, "tenant", "tenants") }) : " ",
                } : {
                    label: t("groups.peopleInAGroup"),
                    icon: UserCheck,
                    value: stats ? stats.inGroup.toLocaleString() : "-",
                    unit: stats ? t("common.ofConnectionStrip", { count: stats.people.toLocaleString() }) : undefined,
                    extra: outside === 0
                        ? t("common.everyoneHasAGroup")
                        : stats && stats.withoutGroup.length > 0
                          ? t("groups.inNone", { listed: listed(stats.withoutGroup, t), inflection: stats.withoutGroup.length === 1 ? "is" : "are" })
                          : t("groups.inNoneGroupStrip", { outside: outside.toLocaleString() }),
                },
                {
                    label: t("groups.canDeleteBackups"),
                    icon: Trash2,
                    value: stats ? stats.canDelete.length.toLocaleString() : "-",
                    unit: stats ? (t.unit(stats.canDelete.length, "group", "groups")) : undefined,
                    extra: stats && stats.canDelete.length > 0 ? listed(stats.canDelete, t) : t("common.noGroupGroupStrip"),
                },
                {
                    label: t("groups.canRevealSecrets"),
                    icon: Eye,
                    value: stats ? stats.canReveal.length.toLocaleString() : "-",
                    unit: stats ? (t.unit(stats.canReveal.length, "group", "groups")) : undefined,
                    extra: stats && stats.canReveal.length > 0 ? listed(stats.canReveal, t) : t("common.noGroupGroupStrip"),
                },
                {
                    label: t("common.empty"),
                    icon: CircleDashed,
                    value: stats ? stats.empty.length.toLocaleString() : "-",
                    unit: stats ? (t.unit(stats.empty.length, "group", "groups")) : undefined,
                    tone: stats && stats.empty.length > 0 ? "warning" : undefined,
                    extra: stats && stats.empty.length > 0
                        ? t("groups.noMembers", { listed: listed(stats.empty, t), inflection: stats.empty.length === 1 ? "has" : "have", here })
                        : t("groups.everyGroupHasMembers", { here }),
                },
            ]}
        />
    );
}
