"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import { useEffect, useState } from "react";
import { Unlink, X } from "lucide-react";
import { RelativeTime } from "@/components/dashboard/widgets/relative-time";
import { Button } from "@/components/ui/button";
import type { WithdrawnConnection } from "@/services/sharing/withdrawn";

const HIDDEN_KEY = "dbackup.connections.withdrawn-hidden";

const plural = (count: number, one: string, many: string, t = english) => t.count(count, one, many);

/** The names of a list, the first three and how many more. */
function listed(names: string[], t = english): string {
    if (names.length <= 3) return names.join(", ");
    return t("common.andMore", { shown: names.slice(0, 3).join(", "), value: names.length - 3 });
}

/** What the tenant lost with the connection, in one sentence. */
export function lossOf(note: WithdrawnConnection, t = english): string {
    const parts: string[] = [];
    if (note.kind === "destination") {
        if (note.backups > 0) parts.push(t("adapter.ofThisTenantOnItDeleted", { items: plural(note.backups, "backup", "backups", t), inflection: note.backups === 1 ? "was" : "were" }));
        if (note.jobs.length > 0) parts.push(t("adapter.toItGiveAnotherDestination", { items: plural(note.jobs.length, "job no longer writes", "jobs no longer write", t), listed: listed(note.jobs, t), inflection: note.jobs.length === 1 ? "it" : "them" }));
    } else {
        if (note.jobs.length > 0) parts.push(t("adapter.it", { items: plural(note.jobs.length, "job no longer tells", "jobs no longer tell", t), listed: listed(note.jobs, t) }));
        if (note.templates.length > 0) parts.push(t("adapter.toIt", { items: plural(note.templates.length, "template no longer sends", "templates no longer send", t), listed: listed(note.templates, t) }));
    }
    return parts.join(" ") || t("adapter.nothingOfThisTenantUsedIt");
}

/**
 * The destinations or channels another tenant stopped sharing with this one in the last two weeks,
 * above the list they were in. Hide keeps a note away in this browser.
 */
export function WithdrawnNotes({ notes }: { notes: WithdrawnConnection[] }) {
    const t = useTranslations();
    const [hidden, setHidden] = useState<string[] | null>(null);

    useEffect(() => {
        try {
            const stored = JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? "[]");
            setHidden(Array.isArray(stored) ? stored.filter((entry): entry is string => typeof entry === "string") : []);
        } catch {
            // A private window or cleared storage shows every note.
            setHidden([]);
        }
    }, []);

    // Nothing until the hidden ones are known, so a hidden note never flashes up.
    if (hidden === null) return null;
    const shown = notes.filter((note) => !hidden.includes(note.id));
    if (shown.length === 0) return null;

    const hide = (id: string) => {
        // Only the notes still listed are kept, so the list never grows.
        const next = [...hidden.filter((entry) => notes.some((note) => note.id === entry)), id];
        setHidden(next);
        try {
            localStorage.setItem(HIDDEN_KEY, JSON.stringify(next));
        } catch {
            // Without storage the note shows again on the next visit.
        }
    };

    return (
        <div className="grid gap-2">
            {shown.map((note) => (
                <div key={note.id} role="status" className="flex gap-3 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2.5 text-sm">
                    <Unlink className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                        <p className="font-medium">
                            {note.name} {t("adapter.isNoLongerSharedWithThis")} <span className="font-normal text-muted-foreground">· <RelativeTime date={note.at} /></span>
                        </p>
                        <p className="text-muted-foreground">{lossOf(note, t)}</p>
                    </div>
                    <Button variant="ghost" className="size-7 shrink-0 p-0" aria-label={t("adapter.hideTheNoteAbout", { name: note.name })} onClick={() => hide(note.id)}>
                        <X className="size-4" />
                    </Button>
                </div>
            ))}
        </div>
    );
}
