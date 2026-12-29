"use client";

import { useTranslations } from "@/i18n/client";
import { localized } from "@/i18n/translate";
import { saveTableDefaults } from "@/app/actions/auth/table-preferences";
import { Field, PartFrame, SaveBar, usePartSave, usePartValues } from "@/components/dashboard/settings/settings-frame";
import { changesOf } from "@/components/dashboard/settings/settings-values";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PAGE_SIZES, type TableDefaults, type TableDensity } from "@/lib/core/table-preferences";

const localizedDensities = localized<Record<TableDensity, string>>((t) => ({ comfortable: t("common.comfortable"), compact: t("common.compact") }));

const localizedFields = localized((t) => ({
    pageSize: { label: t("common.rowsPerPage"), show: (size: number) => String(size) },
    density: { label: t("common.rowHeight"), show: (density: TableDensity) => localizedDensities(t)[density] ?? density },
}));

/** The rows per page and the row height every table of the viewer starts with. */
export function TablesPart({ saved }: { saved: TableDefaults }) {
    const t = useTranslations();
    const form = usePartValues("tables", saved);
    const save = usePartSave("tables");
    const { values, set } = form;

    return (
        <>
            <PartFrame part="tables">
                <div className="grid max-w-xl gap-6 sm:grid-cols-2">
                    <Field label={t("common.rowsPerPage")} setting="profile.rows" hint={t("profile.howManyRowsATableShows")}>
                        {(id) => (
                            <Select value={String(values.pageSize)} onValueChange={(size) => set("pageSize", Number(size) as TableDefaults["pageSize"])}>
                                <SelectTrigger id={id} className="w-full">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {PAGE_SIZES.map((size) => <SelectItem key={size} value={String(size)}>{size}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        )}
                    </Field>
                    <Field label={t("common.rowHeight")} setting="profile.density" hint={t("profile.compactFitsMoreRowsOnThe")}>
                        {(id) => (
                            <Tabs value={values.density} onValueChange={(density) => set("density", density as TableDensity)}>
                                <TabsList id={id} className="h-9">
                                    {(Object.keys(localizedDensities(t)) as TableDensity[]).map((density) => (
                                        <TabsTrigger key={density} value={density} className="px-3">{localizedDensities(t)[density]}</TabsTrigger>
                                    ))}
                                </TabsList>
                            </Tabs>
                        )}
                    </Field>
                </div>
                <p className="text-xs text-muted-foreground">{t("profile.aTableYouChangedInIts")}</p>
            </PartFrame>
            <SaveBar
                changes={changesOf(form.base, values, localizedFields(t), t)}
                saving={save.saving}
                onDiscard={form.discard}
                onSave={() => save.run(async () => {
                    const result = await saveTableDefaults(values);
                    return result.success ? { success: true } : { success: false, error: result.error || t("profile.theDefaultsCouldNotBeSaved") };
                }, form.commit)}
            />
        </>
    );
}
