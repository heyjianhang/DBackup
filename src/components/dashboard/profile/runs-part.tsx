"use client";

import { useTranslations } from "@/i18n/client";
import { localized } from "@/i18n/translate";
import { updateUserPreferences } from "@/app/actions/auth/user";
import { SwitchList, SwitchRow } from "@/components/adapter/setting-switches";
import { PartFrame, SaveBar, usePartSave, usePartValues } from "@/components/dashboard/settings/settings-frame";
import { changesOf } from "@/components/dashboard/settings/settings-values";
import type { ProfileUser } from "@/services/user/profile-model";

const localizedFields = localized((t) => ({ autoRedirectOnJobStart: { label: t("common.openTheRun") } }));

/** What happens after Run now: the page of the run, or a message and the page stays. */
export function RunsPart({ user }: { user: ProfileUser }) {
    const t = useTranslations();
    const form = usePartValues("runs", { autoRedirectOnJobStart: user.autoRedirectOnJobStart });
    const save = usePartSave("runs");
    const { values, set } = form;

    return (
        <>
            <PartFrame part="runs">
                <SwitchList>
                    <div data-setting="profile.open-run">
                        <SwitchRow
                            title={t("common.openTheRun")}
                            description={t("profile.afterRunNowThePageOf")}
                            checked={values.autoRedirectOnJobStart}
                            onCheckedChange={(checked) => set("autoRedirectOnJobStart", checked)}
                        />
                    </div>
                </SwitchList>
            </PartFrame>
            <SaveBar
                changes={changesOf(form.base, values, localizedFields(t), t)}
                saving={save.saving}
                onDiscard={form.discard}
                onSave={() => save.run(async () => {
                    const result = await updateUserPreferences(user.id, values);
                    return result.success ? { success: true } : { success: false, error: result.error || t("profile.theSettingCouldNotBeSaved") };
                }, form.commit)}
            />
        </>
    );
}
