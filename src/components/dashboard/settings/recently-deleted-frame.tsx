"use client";

import { useTranslations } from "@/i18n/client";
import { localized } from "@/i18n/translate";
import { useMemo } from "react";
import type { TrashPart } from "@/services/trash/trash-types";
import { RecentlyDeletedPart } from "./recently-deleted-part";
import { SettingsFrameContext, useSettingsFrame } from "./settings-frame";
import { localizedRecentlyDeletedPart } from "./settings-parts";

const localizedReadOnlyNote = localized((t) => t("settings.youMayLookAtWhatWas"));

/**
 * Recently deleted as a part of Settings with one tenant, or of the tenant settings with more. It
 * follows rights of its own, not the ones of the page around it: whoever may read the tenant
 * settings sees it, and whoever may change them restores and deletes for good.
 */
export function RecentlyDeletedFrame({ trash }: { trash: TrashPart }) {
    const t = useTranslations();
    const { setDirty } = useSettingsFrame();
    const frame = useMemo(() => ({
        readOnly: !trash.canManage,
        setDirty,
        describe: () => localizedRecentlyDeletedPart(t),
        readOnlyNote: localizedReadOnlyNote(t),
    }), [trash.canManage, setDirty, t]);

    return (
        <SettingsFrameContext.Provider value={frame}>
            <RecentlyDeletedPart rows={trash.rows} />
        </SettingsFrameContext.Provider>
    );
}
