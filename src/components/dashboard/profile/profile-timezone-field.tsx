"use client";

import { useTranslations } from "@/i18n/client";
import { useMemo, useState } from "react";
import { Globe, MonitorSmartphone } from "lucide-react";
import { regionGroups, zoneEntry } from "@/components/dashboard/settings/timezone-field";
import { offsetLabel } from "@/components/dashboard/settings/settings-values";
import { PickList, PickTrigger, type PickGroup } from "@/components/ui/pick-list";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/** The id of the row that stands for the zone of the browser, which is stored as empty. */
const AUTOMATIC = "automatic";

const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

/**
 * The time zone of a person like the one of the scheduler under Settings, with This browser on top,
 * which follows whatever zone the browser is in and is stored as empty.
 */
export function ProfileTimezoneField({ id, value, onChange }: { id: string; value: string; onChange: (zone: string) => void }) {
    const t = useTranslations();
    const [open, setOpen] = useState(false);
    const groups = useMemo((): PickGroup[] => {
        if (!open) return [];
        const zone = browserZone();
        const automatic = { id: AUTOMATIC, value: AUTOMATIC, name: t("common.thisBrowser"), meta: `${zone} · ${offsetLabel(zone)}`, glyph: MonitorSmartphone, editable: false, keywords: ["automatic", zone] };
        const zones = Intl.supportedValuesOf("timeZone").filter((entry) => entry !== value);
        return [
            { heading: t("profile.followsTheBrowser"), entries: [automatic] },
            ...(value ? [{ heading: t("common.inUse"), entries: [zoneEntry(value)] }] : []),
            ...regionGroups(zones, t),
        ];
    }, [open, value, t]);
    const shown = value || browserZone();

    return (
        <Popover open={open} onOpenChange={setOpen} modal>
            <PopoverTrigger asChild>
                <PickTrigger id={id} icon={value ? Globe : MonitorSmartphone} aria-expanded={open} className="w-full max-w-md flex-none">
                    <span className="truncate font-medium">{value ? value : t("common.thisBrowser")}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{value ? offsetLabel(value) : `${shown} · ${offsetLabel(shown)}`}</span>
                </PickTrigger>
            </PopoverTrigger>
            <PopoverContent tone="pick" align="start" className="w-(--radix-popover-trigger-width) min-w-80 overflow-hidden p-0">
                <PickList
                    icon={Globe}
                    title={t("common.pickATimeZone")}
                    note={t("profile.orFollowTheBrowser")}
                    groups={groups}
                    value={value || AUTOMATIC}
                    emptyText={t("common.noTimeZoneMatches")}
                    searchPlaceholder={t("common.searchByCityOrZone")}
                    onPick={(zone) => {
                        onChange(zone === AUTOMATIC ? "" : zone);
                        setOpen(false);
                    }}
                />
            </PopoverContent>
        </Popover>
    );
}
