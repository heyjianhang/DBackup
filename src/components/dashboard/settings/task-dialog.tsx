"use client";

import { useTranslations } from "@/i18n/client";
import { english } from "@/i18n/translate";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Play } from "lucide-react";
import { toast } from "sonner";
import { saveSystemTaskAction } from "@/app/actions/settings/system-tasks";
import { ChoiceCards } from "@/components/adapter/connection-mode-choice";
import { SwitchList, SwitchRow } from "@/components/adapter/setting-switches";
import { SchedulePicker } from "@/components/dashboard/jobs/schedule-picker";
import { Button } from "@/components/ui/button";
import { DIALOG_FOOTER, DIALOG_SURFACE, DialogHead, dialogNoteClass } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { wrapError } from "@/lib/logging/errors";
import { logger } from "@/lib/logging/logger";
import { cn } from "@/lib/utils";
import type { IntegritySettings, SystemTaskRow } from "@/services/system/settings-types";
import { partOf } from "./settings-parts";
import { taskIcon } from "./task-columns";
import { withSaved } from "./settings-values";

const log = logger.child({ component: "task-dialog" });

const INTEGRITY_TASK = "system.integrity_check";
const AGE_CHOICES = [0, 7, 14, 30, 90, 180, 365] as const;
const SIZE_CHOICES = [0, 100, 500, 1024, 5120, 10240, 51200] as const;

/** "No limit", "30 days", "1 year". */
export function ageText(days: number, t = english): string {
    if (days === 0) return t("common.noLimit");
    if (days % 365 === 0) return days === 365 ? t("settings.1Year") : t("common.years", { value: days / 365 });
    return days === 1 ? t("common.1Day") : t("common.days", { days });
}

/** "No limit", "500 MB", "5 GB". */
export function sizeText(megabytes: number, t = english): string {
    if (megabytes === 0) return t("common.noLimit");
    return megabytes % 1024 === 0 ? `${megabytes / 1024} GB` : `${megabytes} MB`;
}

interface TaskValues {
    enabled: boolean;
    runOnStartup: boolean;
    schedule: string;
    integrity: IntegritySettings;
}

interface TaskDialogProps {
    task: SystemTaskRow | null;
    integrity: IntegritySettings;
    onOpenChange: (open: boolean) => void;
    /** Starts the task, for Run now in the foot. */
    onRun: (task: SystemTaskRow) => void;
}

/** Edit of a system task: on or off, at start, its schedule with the picker of the jobs, and what the integrity check looks at. */
export function TaskDialog({ task, integrity, onOpenChange, onRun }: TaskDialogProps) {
    const [saving, setSaving] = useState(false);
    return (
        <Dialog open={task !== null} onOpenChange={(open) => !saving && onOpenChange(open)}>
            <DialogContent tone="edit" showCloseButton={false} className={cn(DIALOG_SURFACE, "sm:max-w-2xl")}>
                {task && <TaskForm key={task.id} task={task} integrity={integrity} saving={saving} onSavingChange={setSaving} onClose={() => onOpenChange(false)} onRun={onRun} />}
            </DialogContent>
        </Dialog>
    );
}

interface TaskFormProps {
    task: SystemTaskRow;
    integrity: IntegritySettings;
    saving: boolean;
    onSavingChange: (saving: boolean) => void;
    onClose: () => void;
    onRun: (task: SystemTaskRow) => void;
}

function TaskForm({ task, integrity, saving, onSavingChange, onClose, onRun }: TaskFormProps) {
    const t = useTranslations();
    const router = useRouter();
    const [initial] = useState<TaskValues>(() => ({ enabled: task.enabled, runOnStartup: task.runOnStartup, schedule: task.schedule, integrity }));
    const [values, setValues] = useState<TaskValues>(initial);
    const [problem, setProblem] = useState<{ field?: string; message: string } | null>(null);
    const isIntegrity = task.id === INTEGRITY_TASK;
    const dirty = JSON.stringify(values) !== JSON.stringify(initial);
    const followed = task.follows ? partOf(task.follows.part, t).label : null;

    const set = <K extends keyof TaskValues>(key: K, value: TaskValues[K]) => {
        setValues((current) => ({ ...current, [key]: value }));
        setProblem(null);
    };
    const setIntegrity = <K extends keyof IntegritySettings>(key: K, value: IntegritySettings[K]) => set("integrity", { ...values.integrity, [key]: value });

    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!dirty) return onClose();
        onSavingChange(true);
        try {
            const result = await saveSystemTaskAction(task.id, {
                enabled: values.enabled,
                runOnStartup: values.runOnStartup,
                schedule: values.schedule,
                ...(isIntegrity ? { integrity: values.integrity } : {}),
            });
            if (!result.success) {
                setProblem({ field: result.field, message: result.error });
                toast.error(result.error);
                return;
            }
            toast.success(t("common.saved", { trimmed: task.name }));
            router.refresh();
            onClose();
        } catch (error: unknown) {
            log.warn("Saving a system task failed", { taskId: task.id }, wrapError(error));
            toast.error(t("settings.theTaskCouldNotBeSaved"));
        } finally {
            onSavingChange(false);
        }
    };

    const errorOf = (field: string) => (problem?.field === field ? problem.message : null);

    return (
        <form onSubmit={(event) => void submit(event)} noValidate className="flex min-h-0 flex-1 flex-col">
            <DialogHead tone="edit" icon={taskIcon(task.id)}>
                <DialogTitle className="truncate text-base">{t("common.edit")} {task.name}</DialogTitle>
                <DialogDescription className={dialogNoteClass("edit")}>{t("settings.aChangeAppliesToTheNextTaskDialog")}</DialogDescription>
            </DialogHead>

            <ScrollArea className="min-h-0 flex-1 *:data-[slot=scroll-area-viewport]:max-h-[calc(90dvh-9rem)]">
                <div className="space-y-6 p-5">
                    <p className="text-sm text-muted-foreground">{task.description}</p>

                    <div className="space-y-2">
                        <SwitchList>
                            <SwitchRow
                                title={t("settings.runOnTheSchedule")}
                                description={followed ? t("settings.theSameSwitchAsUnder", { setting: task.follows?.setting, followed }) : values.enabled ? t("settings.itRunsOnTheScheduleBelow") : t("settings.offItOnlyRunsWithRun")}
                                checked={values.enabled}
                                onCheckedChange={(checked) => set("enabled", checked)}
                            />
                            <SwitchRow
                                title={t("settings.runWhenDBackupStarts")}
                                description={t("settings.tenSecondsAfterAStartWhile")}
                                checked={values.runOnStartup}
                                onCheckedChange={(checked) => set("runOnStartup", checked)}
                            />
                        </SwitchList>
                        {errorOf("enabled") && <p className="text-xs text-destructive">{errorOf("enabled")}</p>}
                    </div>

                    <div className="space-y-2">
                        <p className="text-sm font-medium">{t("job.schedule")}</p>
                        <SchedulePicker value={values.schedule} onChange={(schedule) => set("schedule", schedule)} withClashes={false} />
                        {errorOf("schedule") && <p className="text-xs text-destructive">{errorOf("schedule")}</p>}
                    </div>

                    {isIntegrity && (
                        <div className="space-y-4">
                            <div className="space-y-2">
                                <p className="text-sm font-medium">{t("settings.whatItChecks")}</p>
                                <ChoiceCards
                                    value={values.integrity.scanMode}
                                    onValueChange={(mode) => setIntegrity("scanMode", mode === "destinations" ? "destinations" : "jobs")}
                                    options={[
                                        { value: "jobs", title: t("settings.backupsOfJobs"), description: t("settings.onlyFilesThatBelongToA") },
                                        { value: "destinations", title: t("settings.everyFile"), description: t("settings.everyFileOfEveryDestinationAnd") },
                                    ]}
                                    aria-label={t("settings.whatItChecks")}
                                />
                            </div>
                            <SwitchList>
                                <SwitchRow
                                    title={t("settings.skipBackupsThatPassed")}
                                    description={t("settings.checksOnlyBackupsNeverCheckedOr")}
                                    checked={values.integrity.skipPassed}
                                    onCheckedChange={(checked) => setIntegrity("skipPassed", checked)}
                                />
                            </SwitchList>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div className="space-y-2">
                                    <Label htmlFor="integrity-age">{t("settings.onlyBackupsNewerThan")}</Label>
                                    <Select value={String(values.integrity.maxAgeDays)} onValueChange={(days) => setIntegrity("maxAgeDays", Number(days))}>
                                        <SelectTrigger id="integrity-age" className="w-full">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {withSaved(AGE_CHOICES, values.integrity.maxAgeDays).map((days) => (
                                                <SelectItem key={days} value={String(days)}>{ageText(days, t)}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <p className="text-xs text-muted-foreground">{t("settings.olderOnesCountAsSkipped")}</p>
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="integrity-size">{t("settings.skipFilesLargerThan")}</Label>
                                    <Select value={String(values.integrity.maxFileSizeMb)} onValueChange={(size) => setIntegrity("maxFileSizeMb", Number(size))}>
                                        <SelectTrigger id="integrity-size" className="w-full">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {withSaved(SIZE_CHOICES, values.integrity.maxFileSizeMb).map((size) => (
                                                <SelectItem key={size} value={String(size)}>{sizeText(size, t)}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <p className="text-xs text-muted-foreground">{t("settings.aDestinationWithoutAChecksumOf")}</p>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </ScrollArea>

            <div className={cn(DIALOG_FOOTER, "flex flex-wrap items-center gap-2")}>
                <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                        onRun(task);
                        onClose();
                    }}
                    disabled={saving || dirty || task.running}
                    title={dirty ? t("settings.saveFirst") : undefined}
                >
                    <Play />
                    {t("job.trigger")}
                </Button>
                <div className="ml-auto flex gap-2">
                    <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
                        {t("common.cancel")}
                    </Button>
                    <Button type="submit" disabled={saving}>
                        {saving && <Loader2 className="animate-spin" />}
                        {t("jobs.save")}
                    </Button>
                </div>
            </div>
        </form>
    );
}
