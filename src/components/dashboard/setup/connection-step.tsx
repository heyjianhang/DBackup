"use client";

import { localized } from "@/i18n/translate";
import { useTranslations } from "@/i18n/client";
import { useMemo, useState } from "react";
import { AddConnectionDialogs } from "@/components/adapter/add-connection-dialogs";
import { AdapterTiles } from "@/components/adapter/adapter-picker";
import { useMayAdd, useTenantView } from "@/components/tenant/tenant-view";
import { Button } from "@/components/ui/button";
import { ADAPTER_DEFINITIONS, type AdapterDefinition } from "@/lib/adapters/definitions";
import { STORAGE_ROLES, supportsStorageRole, type StorageRole } from "@/lib/core/storage-roles";
import type { AllowanceKind } from "@/lib/tenant/allowances";
import { ExistingList, useExistingConnections } from "./existing-list";
import type { SetupEntry, SetupStep } from "./setup-model";
import { OpenSection } from "./setup-sections";

export type ConnectionStepId = "database" | "destination" | "notification";

interface ConnectionKind {
    /** The kind of connection the form adds. */
    type: "database" | "storage" | "notification";
    noun: string;
    plural: string;
    /** Where the connections of this kind that exist are listed. */
    url: string;
    offers: (adapter: AdapterDefinition) => boolean;
    /** Storage is added as a destination and nothing else. */
    role?: StorageRole;
    /** The limit of the platform that decides whether the tenant adds one itself. */
    allowance: AllowanceKind;
}

const localizedKinds = localized<Record<ConnectionStepId, ConnectionKind>>((t) => ({
    database: {
        type: "database",
        noun: t("common.databaseConnectionNoun"),
        plural: t("setup.databaseConnections"),
        url: "/api/adapters?type=database",
        offers: (adapter) => adapter.type === "database",
        allowance: "databases",
    },
    destination: {
        type: "storage",
        noun: t("common.destination"),
        plural: t("setup.lowerDestinations"),
        url: "/api/adapters?type=storage&role=DESTINATION",
        // A connection that can only be read from, like a container runtime, has no place here.
        offers: (adapter) => adapter.type === "storage" && supportsStorageRole(adapter.supportedRoles, STORAGE_ROLES.DESTINATION),
        role: STORAGE_ROLES.DESTINATION,
        allowance: "destinations",
    },
    notification: {
        type: "notification",
        noun: t("setup.lowerChannel"),
        plural: t("setup.lowerChannels"),
        url: "/api/adapters?type=notification",
        offers: (adapter) => adapter.type === "notification",
        allowance: "channels",
    },
}));

interface ConnectionStepProps {
    number: number;
    step: SetupStep & { id: ConnectionStepId };
    /** What the part holds already, when it is opened again. */
    picked: SetupEntry | null;
    /** Only an optional part can be skipped. */
    onSkip?: () => void;
    onDone: (entry: SetupEntry) => void;
}

/**
 * A part that picks a connection: the ones of this kind that exist, and the types to add a new
 * one. A type opens the form of the Connections page, and saving it finishes the part.
 */
export function ConnectionStep({ number, step, picked, onSkip, onDone }: ConnectionStepProps) {
    const t = useTranslations();
    const kind = localizedKinds(t)[step.id];
    const adapters = useMemo(() => ADAPTER_DEFINITIONS.filter(kind.offers), [kind]);
    const existing = useExistingConnections(kind.url);
    const [adding, setAdding] = useState<AdapterDefinition | null>(null);
    const [selected, setSelected] = useState<string | null>(picked?.id ?? null);
    const selectedEntry = existing?.find((entry) => entry.id === selected);
    const hasExisting = existing === null || existing.length > 0;
    // The platform may not let the tenant add this kind itself, then it picks from what it has.
    const mayAdd = useMayAdd(kind.allowance);
    const { platformName } = useTenantView();

    return (
        <OpenSection
            number={number}
            step={step}
            actions={
                <>
                    {onSkip && (
                        <Button type="button" variant="ghost" onClick={onSkip}>
                            {t("setup.skip")}
                        </Button>
                    )}
                    {hasExisting && (
                        <Button
                            type="button"
                            variant="outline"
                            disabled={!selectedEntry}
                            onClick={() => selectedEntry && onDone({
                                id: selectedEntry.id,
                                name: selectedEntry.name,
                                adapterId: selectedEntry.adapterId,
                                ...(selectedEntry.encryptedOnly ? { encryptedOnly: true } : {}),
                            })}
                        >
                            {t("setup.useThis", { noun: kind.noun })}
                        </Button>
                    )}
                </>
            }
        >
            {hasExisting && (
                <div className="mb-5">
                    <p className="mb-2 text-xs font-medium text-muted-foreground">{t("setup.useOneYouHave")}</p>
                    <ExistingList entries={existing} value={selected} onValueChange={setSelected} label={t("setup.your", { plural: kind.plural })} />
                </div>
            )}
            {mayAdd ? (
                <>
                    {hasExisting && <p className="mb-2 text-xs font-medium text-muted-foreground">{t("setup.orAddANewOne")}</p>}
                    <AdapterTiles adapters={adapters} onSelect={setAdding} />
                </>
            ) : (
                <p className="rounded-lg border border-dashed px-3 py-2.5 text-sm text-muted-foreground">
                    {t("setup.tenantConnectionProvider", { platform: platformName ?? t("common.thePlatformDatabaseExplorer"), kind: kind.plural })}
                    {existing !== null && existing.length === 0 && (onSkip ? t("setup.thereIsNoneYetSkipThis") : t("setup.thereIsNoneYetAskThem"))}
                </p>
            )}
            <AddConnectionDialogs
                open={adding !== null}
                onOpenChange={(open) => !open && setAdding(null)}
                type={kind.type}
                role={kind.role}
                title={t("common.new", { value: kind.noun })}
                start={adding}
                onSaved={(saved) => onDone({ id: saved.id, name: saved.name, adapterId: saved.adapterId })}
            />
        </OpenSection>
    );
}
