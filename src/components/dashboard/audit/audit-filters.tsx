"use client";

import { english, localized } from "@/i18n/translate";
import { CircleHelp, KeyRound } from "lucide-react";
import { UserAvatar } from "@/components/dashboard/users/user-cells";
import type { DataTableFilterableColumn } from "@/components/ui/data-table";
import { ACTION_LABELS, AUDIT_AREAS } from "@/lib/core/audit-areas";
import type { AuditPage, AuditRow } from "@/services/audit/audit-types";

const localizedUnavailable = localized((t) => t("audit.noEntriesWithTheOtherFilters"));

/**
 * The filters of the entries: who, with people and API keys under headings of their own, the area
 * and the action, and in All tenants the tenant. The numbers come from the server, which counts
 * under the other filters.
 */
export function auditFilters(page: AuditPage | null, tenant: DataTableFilterableColumn<AuditRow> | null = null, t = english): DataTableFilterableColumn<AuditRow>[] {
    const facets = page?.facets;
    const shared = { note: t("audit.theNumbersCountTheEntries"), unavailableLabel: localizedUnavailable(t) };
    return [
        ...(tenant ? [{ ...tenant, ...shared, options: tenant.options.map((option) => ({ ...option, count: facets?.tenant?.[option.value] ?? 0 })) }] : []),
        {
            id: "who",
            title: t("audit.who"),
            heading: t("audit.filterByWhoDidIt"),
            ...shared,
            options: (page?.who ?? []).map((option) => ({
                value: option.value,
                label: option.deleted ? t("audit.deletedAuditFilters", { label: option.label }) : option.label,
                group: option.group,
                lead:
                    option.group === "API keys" ? <KeyRound className="size-4 shrink-0 text-muted-foreground" />
                    : option.group === "Other" ? <CircleHelp className="size-4 shrink-0 text-muted-foreground" />
                    : <UserAvatar user={{ name: option.label, image: option.image }} size="sm" />,
                count: facets?.who[option.value] ?? 0,
            })),
        },
        {
            id: "area",
            title: t("common.area"),
            ...shared,
            options: AUDIT_AREAS.map((area) => ({ value: area.id, label: area.label, count: facets?.area[area.id] ?? 0 })),
        },
        {
            id: "action",
            title: t("audit.action"),
            ...shared,
            options: Object.entries(ACTION_LABELS).map(([value, label]) => ({ value, label, count: facets?.action[value] ?? 0 })),
        },
    ];
}
