/**
 * The names a choice of an adapter form shows for the values its schema stores, which are often
 * codes like `fsn1` or `STANDARD_IA`. Keyed by the field, since a value like `default` means
 * something else in every field. A value without a name here shows with a capital first letter.
 */
import { english, localized } from "@/i18n/translate";
const localizedEnumLabels = localized<Record<string, Record<string, string>>>((t) => ({
    // Hetzner Object Storage
    region: { fsn1: "Falkenstein (fsn1)", nbg1: "Nuremberg (nbg1)", hel1: "Helsinki (hel1)", ash: "Ashburn (ash)" },
    // Amazon S3
    storageClass: { STANDARD: t("adapter.standard"), STANDARD_IA: t("adapter.standardInfrequentAccess"), GLACIER: "Glacier", DEEP_ARCHIVE: "Glacier Deep Archive" },
    // Cloudflare R2
    jurisdiction: { default: t("adapter.standard"), eu: "EU", fedramp: "FedRAMP" },
    // Cloudflare D1, where a restore creates a new database
    newDatabaseLocation: {
        auto: t("adapter.automatic"),
        eu: t("adapter.eUJurisdiction"),
        fedramp: t("adapter.fedRAMPJurisdiction"),
        weur: t("adapter.westernEuropeHint"),
        eeur: t("adapter.easternEuropeHint"),
        wnam: t("adapter.westernNorthAmericaHint"),
        enam: t("adapter.easternNorthAmericaHint"),
        apac: t("adapter.asiaPacificHint"),
        oc: t("adapter.oceaniaHint"),
    },
    // Pushover
    priority: { lowest: t("adapter.lowestNoAlert"), low: t("adapter.lowNoSound"), normal: t("adapter.normal"), high: t("adapter.highBypassesQuietHours") },
    failurePriority: { normal: t("adapter.normal"), high: t("adapter.highBypassesQuietHours"), emergency: t("adapter.emergencyRepeatsUntilAcknowledged") },
    // Email
    secure: { none: t("adapter.noneInsecure"), ssl: "SSL / TLS", starttls: "STARTTLS" },
}));

export function enumLabel(fieldKey: string, value: string, t = english): string {
    return localizedEnumLabels(t)[fieldKey]?.[value] ?? value.charAt(0).toUpperCase() + value.slice(1);
}
