"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import { Building2, Globe, Share2, ShieldCheck, UserCheck } from "lucide-react";
import { ExplorerStrip } from "@/components/dashboard/storage/explorer/explorer-strip";
import { listed } from "@/components/dashboard/users/user-strip";
import { PERMISSIONS } from "@/lib/auth/permissions";
import type { PlatformGroupsModel } from "@/services/user/platform-groups-types";

const groupsWord = (count: number, t = english) => (t.unit(count, "group", "groups"));

/**
 * The numbers above the platform groups: how many there are, how many accounts hold one, which
 * reach every tenant, which share with customers and which change tenants. Platform admin counts as one
 * of them, built in.
 */
export function PlatformGroupStrip({ model }: { model: PlatformGroupsModel | null }) {
    const t = useTranslations();
    const groups = model?.groups ?? [];
    const custom = groups.filter((group) => !group.builtIn);
    const holders = new Set(groups.flatMap((group) => group.members.map((member) => member.id))).size;
    const everywhere = groups.filter((group) => group.allTenants && (group.builtIn || group.tenantPermissions.length > 0));
    const sharing = groups.filter((group) => group.builtIn || group.platformPermissions.includes(PERMISSIONS.PLATFORM.SHARING_WRITE));
    const tenants = groups.filter((group) => group.builtIn || group.platformPermissions.includes(PERMISSIONS.PLATFORM.TENANTS_WRITE));
    const names = (list: typeof groups) => (list.length > 0 ? listed(list.map((group) => group.name), t) : t("common.noGroupGroupStrip"));

    return (
        <ExplorerStrip
            joined
            cells={[
                {
                    label: t("platform.platformGroups1BuiltIn"),
                    icon: Globe,
                    value: model ? groups.length.toLocaleString() : "-",
                    extra: model ? t("platform.platformAdminAndOfYours", { count: custom.length.toLocaleString() }) : " ",
                },
                {
                    label: t("platform.accountsWithAPlatformGroup"),
                    icon: UserCheck,
                    value: model ? holders.toLocaleString() : "-",
                    unit: model ? t("common.ofConnectionStrip", { count: model.accounts.toLocaleString() }) : undefined,
                    extra: t("platform.aPersonHoldsOnePlatformGroup"),
                },
                {
                    label: t("platform.inEveryTenantNewOnesToo"),
                    icon: Building2,
                    value: model ? everywhere.length.toLocaleString() : "-",
                    unit: model ? groupsWord(everywhere.length, t) : undefined,
                    extra: model ? names(everywhere) : " ",
                },
                {
                    label: t("platform.shareWithCustomers"),
                    icon: Share2,
                    value: model ? sharing.length.toLocaleString() : "-",
                    unit: model ? groupsWord(sharing.length, t) : undefined,
                    extra: model ? names(sharing) : " ",
                },
                {
                    label: t("platform.changeTenants"),
                    icon: ShieldCheck,
                    value: model ? tenants.length.toLocaleString() : "-",
                    unit: model ? groupsWord(tenants.length, t) : undefined,
                    extra: model ? names(tenants) : " ",
                },
            ]}
        />
    );
}
