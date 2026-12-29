"use client";

import { useTranslations } from "@/i18n/client";
import { localized } from "@/i18n/translate";
import { ChartGantt, ClockArrowUp, LayoutGrid, LayoutPanelLeft, List, Waypoints } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ViewMode } from "@/lib/core/table-preferences";

const localizedOptions = localized<{ value: ViewMode; label: string; Icon: typeof List }[]>((t) => [
    { value: "table", label: t("common.table"), Icon: List },
    { value: "cards", label: t("common.cards"), Icon: LayoutGrid },
    { value: "split", label: t("common.listAndDetails"), Icon: LayoutPanelLeft },
    { value: "timeline", label: t("common.timeline"), Icon: ChartGantt },
    { value: "upcoming", label: t("common.upcoming"), Icon: ClockArrowUp },
    { value: "lines", label: t("common.lines"), Icon: Waypoints },
]);

/** The views of a list page that leaves them out: the ones every list can have. */
const LIST_VIEWS: ViewMode[] = ["table", "cards", "split"];

interface ViewSwitchProps {
    value: ViewMode;
    onChange: (view: ViewMode) => void;
    /** The views a page offers, table, cards and split when left out. */
    views?: ViewMode[];
}

/** Switches a list page between table, cards, the list with details beside it, a timeline, lines and the runs to come. */
export function ViewSwitch({ value, onChange, views = LIST_VIEWS }: ViewSwitchProps) {
    const t = useTranslations();
    const options = localizedOptions(t).filter((option) => views.includes(option.value));
    return (
        <Tabs value={value} onValueChange={(next) => onChange(next as ViewMode)}>
            <TabsList aria-label={t("common.view")}>
                {options.map(({ value: option, label, Icon }) => (
                    <TabsTrigger key={option} value={option} aria-label={t("common.viewViewSwitch", { label })} title={label} className="px-2.5">
                        <Icon />
                    </TabsTrigger>
                ))}
            </TabsList>
        </Tabs>
    );
}
