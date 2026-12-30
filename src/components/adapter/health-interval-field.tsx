"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import { useId } from "react";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { HEALTH_INTERVAL_CHOICES } from "@/lib/core/health-pacing";

/** The value of the select for a connection that follows the setting under General. */
const FOLLOWS = "general";

function intervalText(minutes: number, t = english): string {
    if (minutes === 1) return t("common.everyMinute");
    if (minutes % 60 !== 0) return t("common.everyMinutes", { minutes });
    const hours = minutes / 60;
    return hours === 1 ? t("common.everyHour") : t("common.everyHours", { hours });
}

/**
 * How often the health check looks at this connection while it answers, its own interval or the one
 * of Settings > General. A connection that failed its last check is checked every minute either way.
 */
export function HealthIntervalField({ value, onChange, what }: { value: number | null; onChange: (minutes: number | null) => void; what: string }) {
    const t = useTranslations();
    const id = useId();
    const choices: number[] = value === null || (HEALTH_INTERVAL_CHOICES as readonly number[]).includes(value)
        ? [...HEALTH_INTERVAL_CHOICES]
        : [...HEALTH_INTERVAL_CHOICES, value].sort((a, b) => a - b);

    return (
        <div className="space-y-2">
            <Label htmlFor={id}>{t("adapter.healthChecks")}</Label>
            <Select value={value === null ? FOLLOWS : String(value)} onValueChange={(next) => onChange(next === FOLLOWS ? null : Number(next))}>
                <SelectTrigger id={id} className="w-full sm:w-64">
                    <SelectValue />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value={FOLLOWS}>{t("adapter.likeSettingsGeneral")}</SelectItem>
                    {choices.map((minutes) => (
                        <SelectItem key={minutes} value={String(minutes)}>
                            {intervalText(minutes, t)}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
                {t("adapter.healthInterval", { what: t.schema(what) })}
            </p>
        </div>
    );
}
