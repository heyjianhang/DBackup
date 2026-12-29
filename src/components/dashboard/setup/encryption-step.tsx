"use client";

import { useTranslations } from "@/i18n/client";
import { useId, useState } from "react";
import { KeyRound, Loader2, ShieldCheck, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { createEncryptionProfile } from "@/app/actions/backup/encryption";
import { freeKeyName } from "@/components/settings/encryption-key-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ExistingList, type ExistingEntry } from "./existing-list";
import type { SetupEntry, SetupStep } from "./setup-model";
import { OpenSection } from "./setup-sections";

function Fact({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) {
    return (
        <li className="flex gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground" aria-hidden="true">
                <Icon className="size-4" />
            </span>
            <span className="pt-1.5 text-sm text-muted-foreground">{children}</span>
        </li>
    );
}

interface EncryptionStepProps {
    number: number;
    step: SetupStep;
    /** The keys in the Vault, the ones made during the setup included. */
    keys: ExistingEntry[];
    /** May make a new key, else the part only picks one. */
    canCreate?: boolean;
    /** The destination that takes only encrypted backups, which leaves no way to skip the part. */
    requiredBy?: string | null;
    picked: SetupEntry | null;
    onSkip: () => void;
    onDone: (entry: SetupEntry) => void;
}

/**
 * A key for the backups, picked from the Vault or made here by whoever may. The part can be
 * skipped, unless the destination takes only encrypted backups.
 */
export function EncryptionStep({ number, step, keys, canCreate = true, requiredBy = null, picked, onSkip, onDone }: EncryptionStepProps) {
    const t = useTranslations();
    const nameId = useId();
    const [name, setName] = useState(() => freeKeyName(keys.map((key) => key.name), t));
    const [creating, setCreating] = useState(false);
    const [selected, setSelected] = useState<string | null>(picked?.id ?? null);
    const selectedKey = keys.find((key) => key.id === selected);

    const create = async () => {
        const trimmed = name.trim();
        if (!trimmed) return;
        setCreating(true);
        try {
            const result = await createEncryptionProfile(trimmed);
            if (result.success && result.data) {
                toast.success(t("common.keyCreated"));
                onDone({ id: result.data.id, name: trimmed });
                return;
            }
            toast.error(result.error || t("common.theKeyCouldNotBeCreated"));
        } catch {
            toast.error(t("common.theKeyCouldNotBeCreated"));
        }
        setCreating(false);
    };

    return (
        <OpenSection
            number={number}
            step={step}
            actions={
                <>
                    {!requiredBy && (
                        <Button type="button" variant="ghost" onClick={onSkip}>
                            {t("setup.skip")}
                        </Button>
                    )}
                    {keys.length > 0 && (
                        <Button type="button" variant="outline" disabled={!selectedKey} onClick={() => selectedKey && onDone({ id: selectedKey.id, name: selectedKey.name })}>
                            {t("common.useThisKey")}
                        </Button>
                    )}
                </>
            }
        >
            {requiredBy && (
                <p className="mb-5 rounded-lg border border-dashed px-3 py-2.5 text-sm text-muted-foreground">
                    {requiredBy} {t("setup.takesOnlyEncryptedBackupsSoThe")}
                </p>
            )}
            {keys.length > 0 && (
                <div className="mb-5">
                    <p className="mb-2 text-xs font-medium text-muted-foreground">{t("setup.useAKeyYouHave")}</p>
                    <ExistingList entries={keys} value={selected} onValueChange={setSelected} label={t("setup.keysInTheVault")} />
                </div>
            )}
            {!canCreate && keys.length === 0 && (
                <p className="rounded-lg border border-dashed px-3 py-2.5 text-sm text-muted-foreground">
                    {t("setup.thereIsNoKeyInThe")}
                </p>
            )}
            {canCreate && keys.length > 0 && <p className="mb-2 text-xs font-medium text-muted-foreground">{t("setup.orCreateANewOne")}</p>}
            {canCreate && <div className="grid gap-2">
                <Label htmlFor={nameId}>{t("common.name")}</Label>
                <div className="flex flex-wrap gap-2">
                    <Input
                        id={nameId}
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        // Enter creates the key, the part is no form of its own.
                        onKeyDown={(event) => {
                            if (event.key !== "Enter") return;
                            event.preventDefault();
                            void create();
                        }}
                        autoComplete="off"
                        className="min-w-0 flex-1 sm:max-w-sm"
                    />
                    <Button type="button" tone="create" disabled={creating || !name.trim()} onClick={() => void create()}>
                        {creating && <Loader2 className="animate-spin" />}
                        {t("common.createKey")}
                    </Button>
                </div>
                <p className="text-xs text-muted-foreground">{t("setup.shownInTheVaultAndOn")}</p>
            </div>}
            <ul className="mt-5 grid gap-4">
                <Fact icon={ShieldCheck}>{t("setup.dBackupEncryptsEveryBackupWithThis")}</Fact>
                <Fact icon={KeyRound}>
                    {t("setup.theKeyStaysInTheVault")}
                </Fact>
            </ul>
        </OpenSection>
    );
}
