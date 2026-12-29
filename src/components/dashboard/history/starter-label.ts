import type { Translate } from "@/i18n/translate";

/** Only translate built-in fallback names. An actor can legitimately be named "Schedule". */
export function starterLabel(key: string, label: string, t: Translate): string {
    switch (key) {
        case "schedule": return t("job.schedule");
        case "none": return t("backups.notRecorded");
        case "manual:": return t("backups.byHand");
        case "api:": return t("vault.api");
        default: return label;
    }
}
