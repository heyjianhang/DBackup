"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import { useId, useState } from "react";
import { Network, Plus, X } from "lucide-react";
import { SwitchList, SwitchRow } from "@/components/adapter/setting-switches";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MAX_ALLOWED_RANGES, MAX_RANGE_LENGTH, parseCidr } from "@/lib/network/local-network";
import { cn } from "@/lib/utils";
import type { TenantRow } from "@/services/tenant/tenant-service";
import { Note } from "./tenant-edit-panes";

type TenantNetwork = TenantRow["network"];

/** What the field of a new range holds: a range to add in its short form, or why it cannot be added. Both null while it is empty. */
export function rangeDraft(input: string, allowed: readonly string[], t = english): { range: string | null; problem: string | null } {
    if (!input.trim()) return { range: null, problem: null };
    const parsed = parseCidr(input);
    if (!parsed.ok) return { range: null, problem: parsed.error };
    if (allowed.includes(parsed.text)) return { range: null, problem: t("tenants.isInTheListAlready", { text: parsed.text }) };
    if (allowed.length >= MAX_ALLOWED_RANGES) return { range: null, problem: t("tenants.aTenantHasAtMostAllowed", { RANGES: MAX_ALLOWED_RANGES }) };
    return { range: parsed.text, problem: null };
}

interface NetworkPaneProps {
    tenant: Pick<TenantRow, "name">;
    value: TenantNetwork;
    onChange: (next: TenantNetwork) => void;
    disabled: boolean;
}

/**
 * Whether the connections of a customer reach the local network of the server DBackup runs on, and
 * the ranges they reach anyway, each checked as it is typed. Saved with Save changes.
 */
export function NetworkPane({ tenant, value, onChange, disabled }: NetworkPaneProps) {
    const t = useTranslations();
    const fieldId = useId();
    const [draft, setDraft] = useState("");
    const { range, problem } = rangeDraft(draft, value.allowed, t);

    const add = () => {
        if (!range) return;
        onChange({ ...value, allowed: [...value.allowed, range] });
        setDraft("");
    };
    const remove = (entry: string) => onChange({ ...value, allowed: value.allowed.filter((allowed) => allowed !== entry) });

    return (
        <div className="space-y-4">
            <SwitchList>
                <SwitchRow
                    title={t("tenants.blockTheLocalNetwork")}
                    description={t("tenants.itsConnectionsReachNoLoopbackPrivate")}
                    checked={value.blocks}
                    onCheckedChange={(blocks) => onChange({ ...value, blocks })}
                    disabled={disabled}
                />
            </SwitchList>
            <Note>
                {value.blocks
                    ? t("tenants.savingTestingAndEveryRunCheck")
                    : t("tenants.offTheConnectionsOfReachThe", { name: tenant.name })}
            </Note>

            <section className="space-y-3 border-t pt-4">
                <div className="space-y-1">
                    <h4 className="text-sm font-medium">{t("tenants.allowedRanges")}</h4>
                    <p className="text-xs text-muted-foreground">{value.blocks ? t("tenants.itsConnectionsReachTheseAddressesAnyway") : t("tenants.theyCountWhileTheBlockIs")}</p>
                </div>
                {!disabled && (
                    <div className="space-y-2">
                        <Label htmlFor={fieldId} className="sr-only">{t("tenants.rangeToAllow")}</Label>
                        <div className="flex gap-2">
                            <Input
                                id={fieldId}
                                value={draft}
                                maxLength={MAX_RANGE_LENGTH}
                                placeholder="10.10.10.0/24"
                                onChange={(event) => setDraft(event.target.value)}
                                onKeyDown={(event) => {
                                    if (event.key !== "Enter") return;
                                    event.preventDefault();
                                    add();
                                }}
                                autoComplete="off"
                                spellCheck={false}
                                className="font-mono"
                                aria-invalid={problem ? true : undefined}
                                aria-describedby={`${fieldId}-message`}
                            />
                            <Button type="button" tone="create" onClick={add} disabled={!range}>
                                <Plus />
                                {t("common.add")}
                            </Button>
                        </div>
                        <p id={`${fieldId}-message`} className={cn("text-xs", problem ? "text-destructive" : "text-muted-foreground")}>
                            {problem ?? t("tenants.aRangeLike101010")}
                        </p>
                    </div>
                )}
                {value.allowed.length === 0 ? (
                    <p className="text-sm text-muted-foreground">{value.blocks ? t("tenants.noneReachesNoAddressOfThe", { name: tenant.name }) : t("tenants.none")}</p>
                ) : (
                    <ul className="divide-y rounded-lg border" aria-label={t("tenants.allowedRanges")}>
                        {value.allowed.map((entry) => (
                            <li key={entry} className="flex min-w-0 items-center gap-3 px-3 py-1.5">
                                <Network className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                                <span className={cn("min-w-0 flex-1 truncate font-mono text-sm", !value.blocks && "text-muted-foreground")}>{entry}</span>
                                {!disabled && (
                                    <Button type="button" variant="ghost" size="icon-sm" className="shrink-0" onClick={() => remove(entry)} aria-label={t("common.remove", { name: entry })}>
                                        <X />
                                    </Button>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </div>
    );
}
