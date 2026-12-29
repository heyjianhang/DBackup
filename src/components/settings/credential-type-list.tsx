"use client";

import { useTranslations } from "@/i18n/client";
import { useMemo, useState } from "react";
import { ChevronRight, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DIALOG_FOOTER, DialogHead, dialogNoteClass } from "@/components/ui/confirm-dialog";
import { DialogClose, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { CredentialType } from "@/lib/core/credentials";
import { cn } from "@/lib/utils";
import { localizedCredentialTypeInfo, CREDENTIAL_TYPE_ORDER, servicesOf } from "./credential-types";

/**
 * The first step of a new profile from the Vault: which kind it is. Every row names the
 * services that log in with the kind, which is how a user knows what to pick, and the search
 * finds a kind by a service as well. Looks and works like the type picker before a connection.
 */
export function CredentialTypeList({ onPick }: { onPick: (type: CredentialType) => void }) {
    const t = useTranslations();
    const [search, setSearch] = useState("");
    const types = useMemo(() => {
        const term = search.trim().toLowerCase();
        return CREDENTIAL_TYPE_ORDER.map((type) => ({ type, info: localizedCredentialTypeInfo(t)[type], services: servicesOf(type, t) })).filter(
            ({ info, services }) => !term || `${info.title} ${info.hint} ${services}`.toLowerCase().includes(term)
        );
    }, [search, t]);

    return (
        <>
            <DialogHead tone="create" icon={Plus} className="px-5 py-4">
                <DialogTitle className="text-base">{t("settings.newCredentialProfile")}</DialogTitle>
                <DialogDescription className={dialogNoteClass("create")}>{t("settings.whatDoYouWantToSave")}</DialogDescription>
            </DialogHead>

            <div className="px-5 pt-4">
                <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                    <Input
                        placeholder={t("settings.searchByNameOrService")}
                        aria-label={t("settings.searchByNameOrService")}
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        className="pl-8"
                    />
                </div>
            </div>

            {/* Block instead of Radix's `display: table` wrapper, so the long service lines are cut off. */}
            <ScrollArea className="*:data-[slot=scroll-area-viewport]:max-h-[calc(95dvh-12rem)] [&>[data-slot=scroll-area-viewport]>div]:block!">
                <div className="px-5 py-3">
                    {types.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">{t("settings.nothingMatchesYourSearch")}</p>}
                    {types.map(({ type, info, services }) => (
                        <button
                            key={type}
                            type="button"
                            onClick={() => onPick(type)}
                            className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left outline-none transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring/50"
                        >
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-muted/50">
                                <info.icon className="size-4" aria-hidden="true" />
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium">{info.title}</span>
                                <span className="block truncate text-xs text-muted-foreground">{services}</span>
                            </span>
                            <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        </button>
                    ))}
                </div>
            </ScrollArea>

            <div className={cn(DIALOG_FOOTER, "flex items-center justify-between gap-3")}>
                <span className="text-xs text-muted-foreground">{t("common.step1Of2")}</span>
                <DialogClose asChild>
                    <Button variant="outline" size="sm">
                        {t("common.cancel")}
                    </Button>
                </DialogClose>
            </div>
        </>
    );
}
