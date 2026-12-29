"use client";

import { localized } from "@/i18n/translate";
import { useTranslations } from "@/i18n/client";
import { useMemo } from "react";
import { useTheme } from "next-themes";
import { Check, CircleCheck, Funnel, MousePointerClick, Pencil, Plus, RotateCcw, Trash2, TriangleAlert } from "lucide-react";
import { saveTaskColorsAction } from "@/app/actions/auth/profile";
import { PartFrame, SaveBar, usePartSave, usePartValues } from "@/components/dashboard/settings/settings-frame";
import { changesOf } from "@/components/dashboard/settings/settings-values";
import { Button } from "@/components/ui/button";
import {
    COLOR_PRESETS,
    DEFAULT_TASK_COLORS,
    TASK_COLOR_KEYS,
    TASK_COLOR_LABELS,
    TASK_COLOR_WHERE,
    colorName,
    presetOf,
    shadesOf,
    taskColorVars,
    type TaskColorKey,
    type TaskColors,
} from "@/lib/core/task-colors";
import { cn } from "@/lib/utils";
import { ColorPicker } from "./color-picker";
import { ColorPreview } from "./color-preview";

const ICONS: Record<TaskColorKey, React.ComponentType<{ className?: string }>> = {
    create: Plus,
    edit: Pencil,
    pick: MousePointerClick,
    filter: Funnel,
    warning: TriangleAlert,
    destructive: Trash2,
    success: CircleCheck,
};

const localizedFields = localized((t) => Object.fromEntries(TASK_COLOR_KEYS.map((key) => [key, {
    label: t.schema(TASK_COLOR_LABELS[key]),
    show: (value: TaskColors[TaskColorKey]) => t.schema(colorName(value)),
}])) as { [K in TaskColorKey]: { label: string; show: (value: TaskColors[K]) => string } });

/** A row of the colors of a choice, in the shades of one theme. */
function Stripe({ colors, theme }: { colors: TaskColors; theme: "light" | "dark" }) {
    return (
        <span className="flex h-2.5 w-full overflow-hidden rounded-full" aria-hidden="true">
            {TASK_COLOR_KEYS.map((key) => <span key={key} className="flex-1" style={{ backgroundColor: shadesOf(colors[key])[theme] }} />)}
        </span>
    );
}

/**
 * The colors of the tasks for the viewer alone: a set to start from, then every task with its shade
 * in both themes and a picker, and pieces of the app that show a choice before it is saved. Saved,
 * the dashboard layout puts it on every page.
 */
export function ColorsPart({ saved }: { saved: TaskColors }) {
    const t = useTranslations();
    const { resolvedTheme } = useTheme();
    const theme = resolvedTheme === "dark" ? "dark" : "light";
    const form = usePartValues("colors", saved);
    const save = usePartSave("colors");
    const { values, set, replace } = form;
    const fields = localizedFields(t);
    const preset = presetOf(values);
    const vars = useMemo(() => taskColorVars(values, theme), [values, theme]);
    const isDefault = preset?.id === "default";

    return (
        <>
            <PartFrame
                part="colors"
                flush
                action={
                    <Button type="button" variant="outline" size="sm" disabled={isDefault} onClick={() => replace(DEFAULT_TASK_COLORS)}>
                        <RotateCcw />
                        {t("profile.resetToDefault")}
                    </Button>
                }
            >
                <div data-setting="profile.colors" className="max-w-5xl space-y-6 px-4 py-5 md:px-6">
                    <div className="space-y-2.5">
                        <p className="text-sm font-medium">{t("profile.startFrom")}</p>
                        <div role="radiogroup" aria-label={t("profile.startFrom")} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                            {COLOR_PRESETS.map((option) => {
                                const picked = preset?.id === option.id;
                                return (
                                    <button
                                        key={option.id}
                                        type="button"
                                        role="radio"
                                        aria-checked={picked}
                                        onClick={() => replace(option.colors)}
                                        className={cn(
                                            "grid gap-2.5 rounded-xl border p-3.5 text-left outline-none transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring/50",
                                            // Picked like every picked card of the app: a frame and a light veil in the soft gray of a page.
                                            picked && "border-tone-control/60 bg-tone-control/5 hover:bg-tone-control/10 dark:bg-tone-control/10"
                                        )}
                                    >
                                        <span className="flex items-center gap-2">
                                            <span className="min-w-0 flex-1 text-sm font-semibold">{t.schema(option.name)}</span>
                                            {picked && <Check className="size-4 shrink-0 text-tone-control" aria-hidden="true" />}
                                        </span>
                                        <span className="text-xs text-muted-foreground">{t.schema(option.description)}</span>
                                        <Stripe colors={option.colors} theme={theme} />
                                    </button>
                                );
                            })}
                            <div className={cn("grid gap-2.5 rounded-xl border border-dashed p-3.5", !preset && "border-solid border-tone-control/60 bg-tone-control/5 dark:bg-tone-control/10")}>
                                <span className="flex items-center gap-2">
                                    <span className="min-w-0 flex-1 text-sm font-semibold">{t("common.yourOwn")}</span>
                                    {!preset && <Check className="size-4 shrink-0 text-tone-control" aria-hidden="true" />}
                                </span>
                                <span className="text-xs text-muted-foreground">{preset ? t("profile.startsOnceYouChangeOneBelow") : t("profile.yourColorsAsBelow")}</span>
                                {preset ? <span className="h-2.5 rounded-full border border-dashed" aria-hidden="true" /> : <Stripe colors={values} theme={theme} />}
                            </div>
                        </div>
                    </div>

                    <div className="overflow-hidden rounded-xl border">
                        <div className="hidden grid-cols-[minmax(0,0.8fr)_minmax(0,1.6fr)_auto_2rem] items-center gap-4 border-b bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground md:grid">
                            <span>{t("common.task")}</span>
                            <span>{t("profile.whereItShows")}</span>
                            <span>{t("profile.lightAndDarkTheme")}</span>
                            <span className="sr-only">{t("common.reset")}</span>
                        </div>
                        <ul className="divide-y">
                            {TASK_COLOR_KEYS.map((key) => {
                                const Icon = ICONS[key];
                                const label = fields[key].label;
                                const description = t.schema(TASK_COLOR_WHERE[key]);
                                const changed = values[key] !== DEFAULT_TASK_COLORS[key];
                                const color = shadesOf(values[key])[theme];
                                return (
                                    <li key={key} className="grid grid-cols-[minmax(0,1fr)_auto_2rem] items-center gap-3 px-4 py-2.5 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.6fr)_auto_2rem] md:gap-4">
                                        <div className="flex min-w-0 items-center gap-2.5">
                                            <span className="flex size-7 shrink-0 items-center justify-center rounded-md" style={{ backgroundColor: `color-mix(in oklab, ${color} 14%, transparent)`, color }} aria-hidden="true">
                                                <Icon className="size-3.5" />
                                            </span>
                                            <span className="truncate text-sm font-medium">{label}</span>
                                            {changed && <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">{t("common.yours")}</span>}
                                        </div>
                                        <p className="hidden truncate text-sm text-muted-foreground md:block" title={description}>{description}</p>
                                        <ColorPicker task={label} value={values[key]} onChange={(value) => set(key, value)} theme={theme} />
                                        {changed ? (
                                            <Button type="button" variant="ghost" size="icon" className="size-8" onClick={() => set(key, DEFAULT_TASK_COLORS[key])} aria-label={t("profile.backTo", { value: label, colorName: fields[key].show(DEFAULT_TASK_COLORS[key]) })}>
                                                <RotateCcw />
                                            </Button>
                                        ) : (
                                            <span aria-hidden="true" />
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    </div>

                    <ColorPreview vars={vars} />
                    <p className="text-xs text-muted-foreground">{t("profile.warningDeleteAndSuccessAlsoColor")}</p>
                </div>
            </PartFrame>
            <SaveBar
                changes={changesOf(form.base, values, fields, t)}
                saving={save.saving}
                onDiscard={form.discard}
                onSave={() => save.run(() => saveTaskColorsAction(values), form.commit)}
            />
        </>
    );
}
