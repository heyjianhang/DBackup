"use client";

import { useTranslations } from "@/i18n/client";
import { localized } from "@/i18n/translate";
import { useFormContext } from "react-hook-form";
import { Info } from "lucide-react";
import { ChoiceCards, type ModeOption } from "@/components/adapter/connection-mode-choice";
import { FormControl, FormField, FormItem, FormLabel } from "@/components/ui/form";
import { Slider } from "@/components/ui/slider";
import { PG_LEVELS, type JobFormValues, type PgCompressionAlgo } from "./job-form-schema";
import { PartSection } from "./job-part-section";

type DumpAlgo = Exclude<PgCompressionAlgo, "LEGACY">;

/** What pg_dump can compress with, and the PostgreSQL each one needs. */
const localizedDump = localized<{ value: DumpAlgo; title: string; description: string; since?: number }[]>((t) => [
    { value: "GZIP", title: "Gzip", description: t("jobs.theUsualPickWorksEverywhere") },
    { value: "LZ4", title: "LZ4", description: t("jobs.fastestALittleLarger"), since: 14 },
    { value: "ZSTD", title: "Zstd", description: t("jobs.smallAndFast"), since: 16 },
    { value: "NONE", title: t("common.none"), description: t("jobs.dBackupCompressesTheDumpInstead") },
]);

/** What DBackup itself compresses a backup with. */
const localizedArchive = localized<ModeOption[]>((t) => [
    { value: "NONE", title: t("common.none"), description: t("jobs.fastestKeepsTheFullSize") },
    { value: "GZIP", title: "Gzip", description: t("jobs.smallAndFastTheUsualPick") },
    { value: "BROTLI", title: "Brotli", description: t("jobs.smallestTakesLonger") },
]);

interface CompressionPartProps {
    isPostgres: boolean;
    pgMajorVersion: number | null;
}

/**
 * How the backups are made smaller: pg_dump compresses a PostgreSQL dump itself, DBackup
 * compresses everything else, and the part says which of them does what. Every option is a card
 * with what it is good for, the level of pg_dump a slider between faster and smaller.
 */
export function CompressionPart({ isPostgres, pgMajorVersion }: CompressionPartProps) {
    const t = useTranslations();
    const form = useFormContext<JobFormValues>();
    const withFolders = form.watch("sourceMode") !== "db";
    const algo = form.watch("pgCompressionAlgo");
    // The default of older jobs lets pg_dump use gzip at level 6, which is what Gzip at 6 does too.
    const dumpAlgo: DumpAlgo = algo === "LEGACY" ? "GZIP" : algo;
    const levels = PG_LEVELS[dumpAlgo];
    const native = isPostgres && dumpAlgo !== "NONE";

    const dumpOptions: ModeOption[] = localizedDump(t).map((option) => {
        const tooOld = option.since !== undefined && pgMajorVersion !== null && pgMajorVersion < option.since;
        return {
            value: option.value,
            title: option.title,
            description: option.description,
            badge: tooOld ? t("jobs.needsPostgreSQL", { since: option.since }) : option.value === "GZIP" ? t("common.default") : undefined,
            disabled: tooOld,
        };
    });

    const pickDump = (value: string) => {
        const next = value as DumpAlgo;
        form.setValue("pgCompressionAlgo", next, { shouldDirty: true });
        const range = PG_LEVELS[next];
        if (range) form.setValue("pgCompressionLevel", range.default, { shouldDirty: true });
    };

    return (
        <>
            {isPostgres && (
                <PartSection title={t("jobs.theDump")} hint={pgMajorVersion !== null ? `pg_dump · PostgreSQL ${pgMajorVersion}` : "pg_dump"}>
                    <ChoiceCards value={dumpAlgo} onValueChange={pickDump} options={dumpOptions} aria-label={t("jobs.howPgDumpCompressesTheDump")} />
                    {levels && (
                        <FormField
                            control={form.control}
                            name="pgCompressionLevel"
                            render={({ field }) => {
                                const value = algo === "LEGACY" ? 6 : field.value;
                                const low = levels.values[0];
                                const high = levels.values[levels.values.length - 1];
                                return (
                                    <FormItem className="gap-2.5 pt-2">
                                        <div className="flex items-baseline justify-between gap-3">
                                            <FormLabel>
                                                {t("jobs.level")} {value}
                                                {value === levels.default && <span className="font-normal text-muted-foreground"> {t("jobs.theDefault")}</span>}
                                            </FormLabel>
                                            <span className="text-xs text-muted-foreground">
                                                {low} {t("common.toAssignmentOnDemandDialog")} {high}
                                            </span>
                                        </div>
                                        <FormControl>
                                            <Slider
                                                min={low}
                                                max={high}
                                                step={1}
                                                value={[value]}
                                                mark={levels.default}
                                                onValueChange={([next]) => {
                                                    // A job on the old default moves to Gzip, the same thing with a level of its own.
                                                    if (algo === "LEGACY") form.setValue("pgCompressionAlgo", "GZIP", { shouldDirty: true });
                                                    field.onChange(next);
                                                }}
                                                aria-label={t("jobs.level")}
                                            />
                                        </FormControl>
                                        <div className="flex justify-between text-xs text-muted-foreground">
                                            <span>{t("jobs.faster")}</span>
                                            <span>{t("jobs.smaller")}</span>
                                        </div>
                                        {dumpAlgo === "ZSTD" && value > 19 && (
                                            <p className="text-xs text-muted-foreground">{t("jobs.levelsAbove19NeedALot")}</p>
                                        )}
                                    </FormItem>
                                );
                            }}
                        />
                    )}
                </PartSection>
            )}

            {(!native || withFolders) && (
                <FormField
                    control={form.control}
                    name="compression"
                    render={({ field }) => (
                        <FormItem>
                            <PartSection title={native ? t("jobs.theFolders") : t("common.theBackup")} hint={isPostgres && !native ? t("jobs.compressedByDBackupInstead") : t("jobs.compressedByDBackup")}>
                                <FormControl>
                                    <ChoiceCards
                                        value={field.value}
                                        onValueChange={field.onChange}
                                        options={localizedArchive(t)}
                                        className="sm:grid-cols-3"
                                        aria-label={native ? t("jobs.howDBackupCompressesTheFolders") : t("jobs.howDBackupCompressesTheBackup")}
                                    />
                                </FormControl>
                            </PartSection>
                        </FormItem>
                    )}
                />
            )}

            {native && (
                <p className="flex gap-2.5 text-sm text-muted-foreground">
                    <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    {withFolders
                        ? t("jobs.pgDumpCompressesTheDumpWhile")
                        : t("jobs.pgDumpCompressesTheDumpWhileJobPartCompression")}
                </p>
            )}
        </>
    );
}
