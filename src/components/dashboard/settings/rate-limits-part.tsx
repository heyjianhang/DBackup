"use client";

import { useTranslations } from "@/i18n/client";
import { english, localized } from "@/i18n/translate";
import { Globe, LogIn, PenLine, RotateCcw, type LucideIcon } from "lucide-react";
import { updateRateLimitSettings } from "@/app/actions/settings/rate-limit-settings";
import { Button } from "@/components/ui/button";
import { NumberStepper } from "@/components/ui/number-stepper";
import { RATE_LIMIT_DEFAULTS } from "@/lib/rate-limit";
import type { RateLimitConfig } from "@/services/system/settings-types";
import { PartFrame, SaveBar, useSettingsFrame, usePartSave, usePartValues } from "./settings-frame";
import { changesOf } from "./settings-values";

type Kind = keyof RateLimitConfig;

/** "5 per minute" or "100 per 30 seconds". */
export function limitText(limit: { points: number; duration: number }, t = english): string {
    return limit.duration === 60
        ? t("settings.perMinute", { points: limit.points })
        : t("settings.per", { points: limit.points, detail: t("settings.seconds", { duration: limit.duration }) });
}

export const localizedRateLimitFields = localized((t) => ({
    auth: { label: t("settings.signInRequests"), show: (item: Parameters<typeof limitText>[0]) => limitText(item, t) },
    api: { label: t("settings.readsThroughTheAPI"), show: (item: Parameters<typeof limitText>[0]) => limitText(item, t) },
    mutation: { label: t("settings.changesThroughTheAPI"), show: (item: Parameters<typeof limitText>[0]) => limitText(item, t) },
} as const));
export const RATE_LIMIT_FIELDS = localizedRateLimitFields(english);

const localizedLimits = localized<{ kind: Kind; icon: LucideIcon; text: string; maxPoints: number }[]>((t) => [
    { kind: "auth", icon: LogIn, text: t("settings.slowsDownGuessingPasswordsOnThe"), maxPoints: 1000 },
    { kind: "api", icon: Globe, text: t("settings.everyGETToApiFromThe"), maxPoints: 10000 },
    { kind: "mutation", icon: PenLine, text: t("settings.everyPOSTPUTAndDELETETo"), maxPoints: 1000 },
]);

const DEFAULTS: RateLimitConfig = {
    auth: { ...RATE_LIMIT_DEFAULTS.auth },
    api: { ...RATE_LIMIT_DEFAULTS.api },
    mutation: { ...RATE_LIMIT_DEFAULTS.mutation },
};

/** Each limit as a sentence with two numbers and its default beside it. */
export function RateLimitsPart({ saved }: { saved: RateLimitConfig }) {
    const t = useTranslations();
    const { readOnly } = useSettingsFrame();
    const form = usePartValues("rate-limits", saved);
    const save = usePartSave("rate-limits");
    const { values, set } = form;
    const atDefaults = JSON.stringify(values) === JSON.stringify(DEFAULTS);

    return (
        <>
            <PartFrame
                part="rate-limits"
                action={!readOnly && (
                    <Button variant="outline" size="sm" onClick={() => form.replace(DEFAULTS)} disabled={atDefaults}>
                        <RotateCcw />
                        {t("settings.resetToDefaults")}
                    </Button>
                )}
            >
                <fieldset disabled={readOnly} className="min-w-0 space-y-3">
                    {localizedLimits(t).map(({ kind, icon: Icon, text, maxPoints }) => (
                        <div key={kind} data-setting={`rate.${kind}`} className="rounded-xl border p-4">
                            <div className="flex items-start gap-3">
                                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-muted/50" aria-hidden="true">
                                    <Icon className="size-4 text-muted-foreground" />
                                </span>
                                <div className="min-w-0 flex-1">
                                    <p className="text-sm font-semibold">{localizedRateLimitFields(t)[kind].label}</p>
                                    <p className="text-xs text-muted-foreground">{text}</p>
                                </div>
                                <span className="hidden shrink-0 text-xs text-muted-foreground sm:block">{t("common.default")} {limitText(DEFAULTS[kind], t)}</span>
                            </div>
                            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
                                <NumberStepper
                                    value={values[kind].points}
                                    onValueChange={(points) => set(kind, { ...values[kind], points })}
                                    min={1}
                                    max={maxPoints}
                                    aria-label={t("settings.requests", { value: localizedRateLimitFields(t)[kind].label })}
                                    decrementLabel={t("settings.fewerRequests")}
                                    incrementLabel={t("settings.moreRequests")}
                                    disabled={readOnly}
                                />
                                <span>{t("settings.requestsEvery")}</span>
                                <NumberStepper
                                    value={values[kind].duration}
                                    onValueChange={(duration) => set(kind, { ...values[kind], duration })}
                                    min={10}
                                    max={3600}
                                    step={10}
                                    aria-label={t("settings.windowInSeconds", { value: localizedRateLimitFields(t)[kind].label })}
                                    decrementLabel={t("settings.aShorterWindow")}
                                    incrementLabel={t("settings.aLongerWindow")}
                                    disabled={readOnly}
                                />
                                <span>{t("settings.secondsPerAddress")}</span>
                            </div>
                        </div>
                    ))}
                </fieldset>
                <p className="text-xs text-muted-foreground">
                    {t("settings.aChangeAppliesWithin30Seconds")}
                </p>
            </PartFrame>
            <SaveBar
                changes={changesOf(form.base, values, localizedRateLimitFields(t), t)}
                saving={save.saving}
                onDiscard={form.discard}
                onSave={() => save.run(() => updateRateLimitSettings(values), form.commit)}
            />
        </>
    );
}
