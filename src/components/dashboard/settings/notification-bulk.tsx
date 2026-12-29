"use client";

import { useTranslations } from "@/i18n/client";
import { useState } from "react";
import { Bell, Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { ChoiceCards } from "@/components/adapter/connection-mode-choice";
import { Button } from "@/components/ui/button";
import { DIALOG_FOOTER, DIALOG_SURFACE, DialogHead, DialogItemList, dialogNoteClass } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { BulkDialogProps } from "@/components/ui/data-table-types";
import type { AdapterListItemDTO } from "@/lib/adapters/dto";
import { wrapError } from "@/lib/logging/errors";
import { logger } from "@/lib/logging/logger";
import { cn } from "@/lib/utils";
import type { NotificationEventRow } from "@/services/notifications/notification-settings-service";
import { useNotificationsApi } from "./notification-api";
import { ChannelChecklist } from "./notification-channels";
import { localizedAreas } from "./notification-words";

const log = logger.child({ component: "notification-bulk" });

interface SendToDialogProps extends BulkDialogProps<NotificationEventRow> {
    channels: AdapterListItemDTO[];
    defaultChannels: string[];
}

/** Send to of several ticked events at once: the default channels, or the same own channels for all of them. */
export function SendToDialog({ rows, onClose, onDone, channels, defaultChannels }: SendToDialogProps) {
    const t = useTranslations();
    const api = useNotificationsApi();
    const [own, setOwn] = useState(false);
    const [picked, setPicked] = useState<string[]>(defaultChannels);
    const [saving, setSaving] = useState(false);
    const [problem, setProblem] = useState<string | null>(null);
    const ids = rows.map((row) => row.id);
    const noun = rows.length === 1 ? t("settings.1Event") : t("settings.events", { count: rows.length });

    const save = async () => {
        if (own && picked.length === 0) return setProblem(t("settings.pickAtLeastOneChannelOr"));
        setSaving(true);
        try {
            const result = await api.saveEvents(ids, { channels: own ? picked : null });
            onDone(result.success ? { succeeded: ids, failed: [] } : { succeeded: [], failed: rows.map((row) => ({ id: row.id, name: row.name, error: result.error })) });
        } catch (error: unknown) {
            log.warn("Saving where several events go failed", { count: ids.length }, wrapError(error));
            onDone({ succeeded: [], failed: rows.map((row) => ({ id: row.id, name: row.name, error: t("settings.theEventsCouldNotBeSaved") })) });
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
            <DialogContent tone="edit" showCloseButton={false} className={cn(DIALOG_SURFACE, "sm:max-w-xl")}>
                <DialogHead tone="edit" icon={Send}>
                    <DialogTitle className="text-base">{t("settings.send")} {noun} {t("common.toAssignmentOnDemandDialog")}</DialogTitle>
                    <DialogDescription className={dialogNoteClass("edit")}>{t("settings.theirRemindersAndTheRestStay")}</DialogDescription>
                </DialogHead>
                <ScrollArea className="*:data-[slot=scroll-area-viewport]:max-h-[calc(90dvh-9rem)]">
                    <div className="space-y-4 p-5">
                        <DialogItemList size="small" items={rows.map((row) => ({ name: row.name, detail: localizedAreas(t)[row.category].label, icon: localizedAreas(t)[row.category].icon }))} />
                        <ChoiceCards
                            value={own ? "own" : "default"}
                            onValueChange={(mode) => {
                                setOwn(mode === "own");
                                setProblem(null);
                            }}
                            aria-label={t("settings.sendThemTo")}
                            options={[
                                { value: "default", title: t("settings.theDefaultChannels"), description: t("settings.andWhatTheDefaultChannelsGet") },
                                { value: "own", title: t("settings.theSameOwnChannels"), description: t("settings.onlyTheChannelsTickedBelowFor") },
                            ]}
                        />
                        {own && channels.length > 0 && <ChannelChecklist channels={channels} value={picked} onChange={(next) => { setPicked(next); setProblem(null); }} />}
                        {problem && <p className="text-xs text-destructive">{problem}</p>}
                    </div>
                </ScrollArea>
                <div className={cn(DIALOG_FOOTER, "flex justify-end gap-2")}>
                    <Button variant="outline" onClick={onClose} disabled={saving}>
                        {t("common.cancel")}
                    </Button>
                    <Button onClick={() => void save()} disabled={saving}>
                        {saving && <Loader2 className="animate-spin" />}
                        {t("common.save")} {noun}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}

interface DefaultChannelsDialogProps {
    open: boolean;
    channels: AdapterListItemDTO[];
    value: string[];
    onOpenChange: (open: boolean) => void;
    onSaved: () => void;
}

/** The channels every event goes to unless it has its own. */
export function DefaultChannelsDialog({ open, channels, value, onOpenChange, onSaved }: DefaultChannelsDialogProps) {
    const t = useTranslations();
    const api = useNotificationsApi();
    const [picked, setPicked] = useState(value);
    const [saving, setSaving] = useState(false);

    const save = async () => {
        setSaving(true);
        try {
            const result = await api.saveDefaults(picked);
            if (!result.success) {
                toast.error(result.error);
                return;
            }
            toast.success(t("settings.defaultChannelsSaved"));
            onSaved();
            onOpenChange(false);
        } catch (error: unknown) {
            log.warn("Saving the default channels failed", {}, wrapError(error));
            toast.error(t("settings.theDefaultChannelsCouldNotBe"));
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog
            open={open}
            onOpenChange={(next) => {
                if (saving) return;
                if (next) setPicked(value);
                onOpenChange(next);
            }}
        >
            <DialogContent tone="edit" showCloseButton={false} className={cn(DIALOG_SURFACE, "sm:max-w-lg")}>
                <DialogHead tone="edit" icon={Bell}>
                    <DialogTitle className="text-base">{t("common.defaultChannels")}</DialogTitle>
                    <DialogDescription className={dialogNoteClass("edit")}>{t("settings.everyEventWithoutChannelsOfIts")}</DialogDescription>
                </DialogHead>
                <ScrollArea className="*:data-[slot=scroll-area-viewport]:max-h-[calc(90dvh-9rem)]">
                    <div className="space-y-3 p-5">
                        {channels.length === 0 ? (
                            <p className="rounded-lg border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">{t("settings.thereIsNoNotificationChannelYet")}</p>
                        ) : (
                            <ChannelChecklist channels={channels} value={picked} onChange={setPicked} />
                        )}
                        <p className="text-xs text-muted-foreground">{t("settings.withNoneTickedOnlyTheEvents")}</p>
                    </div>
                </ScrollArea>
                <div className={cn(DIALOG_FOOTER, "flex justify-end gap-2")}>
                    <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
                        {t("common.cancel")}
                    </Button>
                    <Button onClick={() => void save()} disabled={saving || channels.length === 0}>
                        {saving && <Loader2 className="animate-spin" />}
                        {t("jobs.save")}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
