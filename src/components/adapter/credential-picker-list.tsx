"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import { KeyRound, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PickList, type PickEntry } from "@/components/ui/pick-list";
import type { CredentialProfileSummary } from "@/components/settings/credential-profile-dialog";
import { localizedCredentialTypeInfo } from "@/components/settings/credential-types";
import { getAdapterDefinition } from "@/lib/adapters/definitions";
import type { CredentialType } from "@/lib/core/credentials";
import { nounOf } from "@/lib/utils";

/** The kind of connection a login is picked for. */
export interface PickerAdapter {
    id: string;
    name: string;
}

interface LoginListProps {
    profiles: CredentialProfileSummary[];
    value: string | null | undefined;
    requiredType: CredentialType;
    adapter?: PickerAdapter;
    /** The label of the field, like "Login" or "SSH login", which names the button that creates one. */
    noun: string;
    /** The connection cannot work without one, so the list offers no way to clear it. */
    required: boolean;
    onPick: (id: string | null) => void;
    /** Both left out for a viewer who may not write logins. */
    onEdit?: (profile: CredentialProfileSummary) => void;
    onCreate?: () => void;
}

const byName = (a: CredentialProfileSummary, b: CredentialProfileSummary) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" });

function connections(count: number, t = english): string {
    return count === 1 ? t("adapter.usedBy1Connection") : t("adapter.usedByConnections", { count });
}

/**
 * Where a login is in use. Among the suggestions the kind goes without saying and the count is
 * shown, everywhere else the kind, so a login made for another system is not picked by mistake.
 */
function usage(profile: CredentialProfileSummary, byKind: boolean, t = english): string {
    const count = profile.usageCount ?? 0;
    if (count === 0) return t("common.notUsedYet");
    if (!byKind || !profile.usedBy?.length) return connections(count, t);
    return t("common.usedBy", { value: profile.usedBy.map((id) => getAdapterDefinition(id)?.name ?? id).join(", ") });
}

function entryOf(profile: CredentialProfileSummary, byKind: boolean, t = english): PickEntry {
    return {
        id: profile.id,
        name: profile.name,
        meta: [profile.description, usage(profile, byKind, t)].filter(Boolean).join(" · "),
        keywords: profile.description ? [profile.description] : undefined,
    };
}

/**
 * The list of saved logins behind the login field. The logins that other connections of the same
 * kind use come first, since the next one most likely wants one of them. Every row says what the
 * login is and where it is in use, so two with similar names are told apart without opening the Vault.
 */
export function LoginList({ profiles, value, requiredType, adapter, noun, required, onPick, onEdit, onCreate }: LoginListProps) {
    const t = useTranslations();
    const suggested = adapter ? profiles.filter((profile) => profile.usedBy?.includes(adapter.id)).sort(byName) : [];
    const others = profiles.filter((profile) => !suggested.includes(profile)).sort(byName);

    return (
        <PickList
            icon={KeyRound}
            title={t("common.pickFromTheVault")}
            note={localizedCredentialTypeInfo(t)[requiredType].hint}
            groups={[
                { heading: adapter && t("adapter.usedByYourConnections", { name: adapter.name }), entries: suggested.map((profile) => entryOf(profile, false, t)) },
                { heading: suggested.length > 0 ? t("adapter.others") : undefined, entries: others.map((profile) => entryOf(profile, true, t)) },
            ]}
            value={value}
            emptyText={profiles.length === 0 ? t("adapter.nothingOfThisKindIsSaved") : t("common.nothingMatches")}
            onPick={onPick}
            onEdit={
                onEdit &&
                ((id) => {
                    const profile = profiles.find((entry) => entry.id === id);
                    if (profile) onEdit(profile);
                })
            }
            createLabel={t("common.new", { value: nounOf(noun) })}
            onCreate={onCreate}
            aside={
                required ? (
                    <span className="truncate text-xs text-muted-foreground">{t("adapter.requiredFor")} {adapter?.name ?? t("adapter.thisConnection")}</span>
                ) : (
                    value && (
                        <Button type="button" variant="outline" size="sm" onClick={() => onPick(null)}>
                            <X />
                            {t("adapter.useNone")}
                        </Button>
                    )
                )
            }
        />
    );
}
