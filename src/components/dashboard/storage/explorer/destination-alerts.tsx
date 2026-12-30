"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import { useState } from "react";
import { toast } from "sonner";
import { Bell, Loader2, Pencil } from "lucide-react";
import { updateStorageAlertSettings } from "@/app/actions/storage/storage-alerts";
import { Button } from "@/components/ui/button";
import { DIALOG_FOOTER, DIALOG_SURFACE, DialogHead } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { NumberStepper } from "@/components/ui/number-stepper";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { cn, formatBytes } from "@/lib/utils";
import type { DestinationAlerts, ExplorerDestination } from "@/services/storage/explorer-types";

export const UNITS = { MB: 1024 ** 2, GB: 1024 ** 3, TB: 1024 ** 4 } as const;
export type Unit = keyof typeof UNITS;

/** A limit in the largest unit it is a whole number of, GB when it is not one. */
export function splitBytes(bytes: number): { value: number; unit: Unit } {
    for (const unit of ["TB", "GB", "MB"] as const) {
        if (bytes >= UNITS[unit] && bytes % UNITS[unit] === 0) return { value: bytes / UNITS[unit], unit };
    }
    return { value: Math.max(1, Math.round(bytes / UNITS.GB)), unit: "GB" };
}

interface AlertLine {
    name: string;
    rule: string;
    enabled: boolean;
    active: boolean;
    /** The color of an alert that fires: red when backups are missing, amber else. */
    tone: "warning" | "destructive";
}

function linesOf(alerts: DestinationAlerts, t = english): AlertLine[] {
    return [
        // The spike compares every measurement with the one before it, and a shrinking destination counts too.
        { name: t("backups.usageSpike"), rule: t("backups.aChangeOfMoreThanBetween", { percent: alerts.usageSpike.percent }), ...alerts.usageSpike, tone: "warning" },
        { name: t("common.storageLimit"), rule: alerts.storageLimit.bytes > 0 ? t("backups.aboveDestinationAlerts", { size: formatBytes(alerts.storageLimit.bytes) }) : t("backups.noLimitSet"), ...alerts.storageLimit, tone: "warning" },
        { name: t("common.missingBackup"), rule: t("backups.nothingNewForHours", { hours: alerts.missingBackup.hours }), ...alerts.missingBackup, tone: "destructive" },
    ];
}

/** The three alerts of a destination with what they watch and whether they fire, beside its storage history. */
export function DestinationAlertsCard({ destination, onEdit }: { destination: ExplorerDestination; onEdit?: () => void }) {
    const t = useTranslations();
    const lines = linesOf(destination.alerts, t);
    const on = lines.filter((line) => line.enabled).length;
    const active = lines.filter((line) => line.enabled && line.active).length;
    return (
        <section className="min-w-0 rounded-xl border bg-card p-4 text-card-foreground shadow-sm md:p-5">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <h3 className="font-semibold">{t("backups.alerts")}</h3>
                    <p className="text-sm text-muted-foreground">{on === 0 ? t("common.noneOn") : t("backups.onActive", { on, detail: active === 0 ? "none" : active })}</p>
                </div>
                {onEdit && (
                    <Button variant="outline" size="sm" onClick={onEdit}>
                        <Pencil />
                        {t("common.edit")}
                    </Button>
                )}
            </div>
            <ul className="mt-3 divide-y">
                {lines.map((line) => (
                    <li key={line.name} className="flex items-center gap-3 py-2.5">
                        <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium">{line.name}</p>
                            <p className="truncate text-xs text-muted-foreground">{line.rule}</p>
                        </div>
                        <span
                            className={cn(
                                "inline-flex shrink-0 items-center gap-1.5 text-xs",
                                !line.enabled ? "text-muted-foreground" : line.active ? (line.tone === "destructive" ? "font-medium text-destructive" : "font-medium text-warning") : "text-muted-foreground"
                            )}
                        >
                            {line.enabled && (
                                <span className={cn("size-1.5 rounded-full", line.active ? (line.tone === "destructive" ? "bg-destructive" : "bg-warning") : "bg-success")} aria-hidden="true" />
                            )}
                            {!line.enabled ? t("common.off") : line.active ? t("common.active") : t("backups.allWell")}
                        </span>
                    </li>
                ))}
            </ul>
        </section>
    );
}

interface DialogProps {
    destination: ExplorerDestination;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onSaved: () => void;
}

/** Edits the alerts of a destination. The notifications go out through the channels set up in Settings. */
export function DestinationAlertsDialog({ destination, open, onOpenChange, onSaved }: DialogProps) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent tone="edit" showCloseButton={false} className={cn(DIALOG_SURFACE, "sm:max-w-lg")}>
                {/* A fresh form each time it opens, from what the destination has now. */}
                {open && <AlertsForm destination={destination} onClose={() => onOpenChange(false)} onSaved={onSaved} />}
            </DialogContent>
        </Dialog>
    );
}

function AlertsForm({ destination, onClose, onSaved }: { destination: ExplorerDestination; onClose: () => void; onSaved: () => void }) {
    const t = useTranslations();
    const { usageSpike, storageLimit, missingBackup } = destination.alerts;
    const [spikeOn, setSpikeOn] = useState(usageSpike.enabled);
    const [percent, setPercent] = useState(usageSpike.percent);
    const [limitOn, setLimitOn] = useState(storageLimit.enabled);
    const [limit, setLimit] = useState(splitBytes(storageLimit.bytes));
    const [missingOn, setMissingOn] = useState(missingBackup.enabled);
    const [hours, setHours] = useState(missingBackup.hours);
    const [saving, setSaving] = useState(false);

    const save = async () => {
        setSaving(true);
        try {
            const result = await updateStorageAlertSettings(destination.id, {
                usageSpikeEnabled: spikeOn,
                usageSpikeThresholdPercent: percent,
                storageLimitEnabled: limitOn,
                storageLimitBytes: limit.value * UNITS[limit.unit],
                missingBackupEnabled: missingOn,
                missingBackupHours: hours,
            });
            if (!result.success) {
                toast.error(result.error ?? t("backups.theAlertsCouldNotBeSaved"));
                return;
            }
            toast.success(t("backups.alertsOfSaved", { name: destination.name }));
            onSaved();
            onClose();
        } finally {
            setSaving(false);
        }
    };

    return (
        <>
            <DialogHead tone="edit" icon={Bell}>
                <DialogTitle className="text-base">{t("backups.alertsOf")} {destination.name}</DialogTitle>
                <DialogDescription className="text-xs font-medium text-tone">{t("backups.aNotificationGoesOutWhenOne")}</DialogDescription>
            </DialogHead>
            <div className="divide-y px-5 py-1">
                <Setting title={t("backups.usageSpike")} note={t("backups.whenItsSizeGrowsOrShrinks")} on={spikeOn} onToggle={setSpikeOn}>
                    <NumberStepper value={percent} onValueChange={setPercent} min={1} max={1000} disabled={!spikeOn} aria-label={t("backups.changeInPercent")} decrementLabel={t("common.less")} incrementLabel={t("common.morePasswordsPart")} />
                    <span className="text-sm text-muted-foreground">{t("backups.betweenTwoMeasurements")}</span>
                </Setting>
                <Setting title={t("common.storageLimit")} note={t("backups.whenItStoresMoreThan")} on={limitOn} onToggle={setLimitOn}>
                    <NumberStepper value={limit.value} onValueChange={(value) => setLimit({ ...limit, value })} min={1} max={100_000} disabled={!limitOn} aria-label={t("backups.limit")} decrementLabel={t("common.less")} incrementLabel={t("common.morePasswordsPart")} />
                    <Select value={limit.unit} onValueChange={(unit) => setLimit({ ...limit, unit: unit as Unit })} disabled={!limitOn}>
                        <SelectTrigger className="h-9 w-20" aria-label={t("backups.unit")}>
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {Object.keys(UNITS).map((unit) => <SelectItem key={unit} value={unit}>{unit}</SelectItem>)}
                        </SelectContent>
                    </Select>
                </Setting>
                <Setting title={t("common.missingBackup")} note={t("backups.whenNothingNewArrivesFor")} on={missingOn} onToggle={setMissingOn}>
                    <NumberStepper value={hours} onValueChange={setHours} min={1} max={8760} disabled={!missingOn} aria-label={t("backups.hours")} decrementLabel={t("backups.fewerHours")} incrementLabel={t("backups.moreHours")} />
                    <span className="text-sm text-muted-foreground">{t("common.hours")}</span>
                </Setting>
            </div>
            <div className={cn(DIALOG_FOOTER, "flex items-center justify-end gap-2")}>
                <Button variant="outline" onClick={onClose} disabled={saving}>{t("common.cancel")}</Button>
                <Button onClick={() => void save()} disabled={saving}>
                    {saving && <Loader2 className="animate-spin" />}
                    {t("backups.saveAlerts")}
                </Button>
            </div>
        </>
    );
}

function Setting({ title, note, on, onToggle, children }: { title: string; note: string; on: boolean; onToggle: (on: boolean) => void; children: React.ReactNode }) {
    return (
        <div className="space-y-2.5 py-4">
            <div className="flex items-center gap-3">
                <Switch checked={on} onCheckedChange={onToggle} aria-label={title} />
                <div className="min-w-0">
                    <p className="text-sm font-medium">{title}</p>
                    <p className="text-xs text-muted-foreground">{note}</p>
                </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 pl-12">{children}</div>
        </div>
    );
}
