import { english, localized } from "@/i18n/translate";
import type { PartState } from "@/components/dashboard/settings/settings-states";
import { zoneName } from "@/components/dashboard/settings/timezone-field";
import type { TableDefaults } from "@/lib/core/table-preferences";
import { presetOf, type TaskColors } from "@/lib/core/task-colors";
import type { ProfileModel } from "@/services/user/profile-model";
import type { ProfilePartId } from "./profile-parts";

const localizedThemes = localized<Record<string, string>>((t) => ({ light: t("common.light"), dark: t("common.dark"), system: t("common.system") }));

/** The state of every part that has one, like how many sessions are open. */
export function profileStates(model: ProfileModel, extra: { theme?: string; colors: TaskColors; tables: TableDefaults }, t = english): Partial<Record<ProfilePartId, PartState>> {
    const { user } = model;
    const secondFactor = user.twoFactorEnabled || user.passkeyTwoFactor;
    const states: Partial<Record<ProfilePartId, PartState | null>> = {
        // A password alone lets anyone in who learns it, so it asks for a look.
        security: secondFactor ? { text: t("common.2FAOn") } : model.hasPassword ? { text: t("profile.2FAOff"), tone: "warning" } : null,
        sessions: { text: String(model.sessions) },
        appearance: extra.theme && localizedThemes(t)[extra.theme] ? { text: localizedThemes(t)[extra.theme] } : null,
        colors: { text: t.schema(presetOf(extra.colors)?.name ?? t("common.yours")) },
        dates: { text: user.timezone ? zoneName(user.timezone) : t("common.thisBrowser") },
        tables: { text: t("profile.rows", { pageSize: extra.tables.pageSize }) },
    };
    return Object.fromEntries(Object.entries(states).filter(([, state]) => state)) as Partial<Record<ProfilePartId, PartState>>;
}
