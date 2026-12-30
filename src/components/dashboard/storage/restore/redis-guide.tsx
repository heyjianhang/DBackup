"use client";

import { useTranslations } from "@/i18n/client";
import { localized } from "@/i18n/translate";
import { useState } from "react";
import { Download, Terminal } from "lucide-react";
import { ChoiceCards } from "@/components/adapter/connection-mode-choice";
import { SwitchList, SwitchRow } from "@/components/adapter/setting-switches";
import { madeAt } from "@/components/dashboard/storage/explorer/explorer-format";
import type { FileInfo } from "@/components/dashboard/storage/file-info";
import { Button } from "@/components/ui/button";
import { CodeBlock } from "@/components/ui/code-block";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDateFormatter } from "@/hooks/use-date-formatter";
import { Notice, Section } from "./restore-parts";
import { LinkLine } from "@/components/dashboard/storage/download/link-line";
import { useDownloadLink } from "@/components/dashboard/storage/download/use-download-link";
import { AofSteps, FoldSection, GuideSteps } from "./redis-guide-parts";
import {
    codeLanguage,
    HOST_DEFAULTS,
    hostPlace,
    redisAofCommands,
    redisScript,
    redisSteps,
    runHint,
    scriptFileName,
    type RedisEngine,
    type RedisGuideInput,
    type RedisHost,
} from "./redis-guide-script";

const HOSTS: RedisHost[] = ["docker", "compose", "service", "windows"];

const localizedHostTitles = localized<Record<RedisHost, string>>((t) => ({ docker: "Docker", compose: "Docker Compose", service: t("restore.linuxService"), windows: t("restore.windowsService") }));

/** The labels of the two fields, which name what the picked host calls them. */
const FIELDS: Record<RedisHost, { target: string; dataDir: string }> = {
    docker: { target: "Container", dataDir: "Data folder in the container" },
    compose: { target: "Service in the compose file", dataDir: "Data folder in the container" },
    service: { target: "Service", dataDir: "Data folder" },
    windows: { target: "Service", dataDir: "Data folder" },
};

type Mode = "script" | "manual";

interface RedisGuideProps {
    file: FileInfo;
    destinationId: string;
    engine: RedisEngine;
    /** Whether this user may download backups, which the one-time link needs. */
    canDownload: boolean;
}

/**
 * The restore of a Redis or Valkey backup. Redis reads a dump only while it starts, so this
 * runs by hand on the Redis host: one script written for where Redis runs, or the same
 * commands step by step, and what to do about an append only file.
 */
export function RedisGuide({ file, destinationId, engine, canDownload }: RedisGuideProps) {
    const t = useTranslations();
    const { formatDate } = useDateFormatter();
    const link = useDownloadLink(destinationId, file.path);
    const [host, setHost] = useState<RedisHost>("docker");
    const [values, setValues] = useState(() => Object.fromEntries(HOSTS.map((each) => [each, HOST_DEFAULTS[each][engine]])) as Record<RedisHost, { target: string; dataDir: string }>);
    const [password, setPassword] = useState(true);
    const [mode, setMode] = useState<Mode>("script");

    const made = Date.parse(madeAt(file));
    const job = file.jobName ?? file.name;
    const input: RedisGuideInput = {
        engine,
        host,
        target: values[host].target,
        dataDir: values[host].dataDir,
        password,
        url: link.url,
        urlExpired: link.expired,
        backup: Number.isFinite(made) ? t("common.ofSharedServerActions", { backups: job, namesFor: formatDate(new Date(made), "Pp") }) : job,
    };
    const script = redisScript(input);
    const aof = redisAofCommands(input);
    const place = hostPlace(host, engine, t);
    const language = codeLanguage(host);
    const fileName = scriptFileName(job, host);

    const setValue = (key: "target" | "dataDir", value: string) => setValues((current) => ({ ...current, [host]: { ...current[host], [key]: value } }));

    const downloadScript = () => {
        // Windows PowerShell reads a file without a byte order mark as ANSI, which breaks any
        // name with an umlaut in it.
        const text = host === "windows" ? `﻿${script.code}\r\n` : `${script.code}\n`;
        const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = fileName;
        anchor.click();
        URL.revokeObjectURL(url);
    };

    return (
        <>
            <Notice title={t("restore.readsADumpOnlyWhileIt", { engine })} tone="warning">
                {t("restore.soTheRestoreRunsOnThe")} {engine} {t("restore.hostStopItSwapTheDump")} {engine} {t("restore.isReplacedByThisBackup")}
            </Notice>

            <Section title={t("restore.whereDoesRun", { engine })} note={t("restore.theCommandsBelowFollowWhatYou")}>
                <div className="space-y-4">
                    <ChoiceCards
                        value={host}
                        onValueChange={(value) => setHost(value as RedisHost)}
                        className="sm:grid-cols-2 lg:grid-cols-4"
                        aria-label={t("restore.whereRuns", { engine })}
                        options={HOSTS.map((value) => ({
                            value,
                            title: localizedHostTitles(t)[value],
                            description: {
                                docker: t("restore.runsInAContainerOfIts", { engine }),
                                compose: t("restore.isAServiceOfACompose", { engine }),
                                service: t("restore.systemdStartsServerOnTheHost", { value: engine.toLowerCase() }),
                                windows: t("restore.runsAsAServiceOnWindows", { engine }),
                            }[value],
                        }))}
                    />
                    <div className="grid gap-4 sm:grid-cols-2">
                        {(["target", "dataDir"] as const).map((key) => (
                            <div key={key} className="min-w-0 space-y-2">
                                <Label htmlFor={`redis-${key}`}>{FIELDS[host][key]}</Label>
                                <Input
                                    id={`redis-${key}`}
                                    value={values[host][key]}
                                    onChange={(event) => setValue(key, event.target.value)}
                                    placeholder={HOST_DEFAULTS[host][engine][key]}
                                    className="font-mono"
                                    autoComplete="off"
                                    spellCheck={false}
                                />
                            </div>
                        ))}
                    </div>
                    <SwitchList>
                        <SwitchRow
                            title={t("restore.asksForAPassword", { engine })}
                            description={t("restore.theCommandsAskForItWhen")}
                            checked={password}
                            onCheckedChange={setPassword}
                        />
                    </SwitchList>
                </div>
            </Section>

            <Tabs value={mode} onValueChange={(value) => setMode(value as Mode)} className="gap-0">
                <Section
                    title={t("restore.runTheRestore")}
                    note={mode === "script"
                        ? t("restore.oneScriptThatChecksWillRead", { engine })
                        : t("restore.theSameCommandsOneAtA")}
                    action={
                        <TabsList className="h-8" aria-label={t("restore.howToRunTheRestore")}>
                            <TabsTrigger value="script" className="px-2.5 text-xs">{t("restore.script")}</TabsTrigger>
                            <TabsTrigger value="manual" className="px-2.5 text-xs">{t("common.manual")}</TabsTrigger>
                        </TabsList>
                    }
                >
                    <div className="space-y-4">
                        <LinkLine link={link} canDownload={canDownload} holder={t("restore.theCommands")} plural onCreate={() => void link.create()} />
                        <TabsContent value="script" className="space-y-3">
                            <CodeBlock name={fileName} code={script.code} language={language} icon={<Terminal />} mark={script.marks} />
                            <div className="flex flex-wrap items-center gap-3">
                                <Button variant="outline" size="sm" onClick={downloadScript} className="flex-1 sm:flex-none">
                                    <Download />
                                    {t("restore.downloadTheScript")}
                                </Button>
                                <p className="min-w-0 flex-1 text-xs text-muted-foreground">{runHint(input, fileName, t)}</p>
                            </div>
                        </TabsContent>
                        <TabsContent value="manual">
                            <GuideSteps steps={redisSteps(input, t)} place={place} language={language} engine={engine} canDownload={canDownload} onDownloadHere={() => void link.downloadHere()} />
                        </TabsContent>
                    </div>
                </Section>
            </Tabs>

            <FoldSection title={t("restore.ifWritesAnAppendOnlyFile", { engine })} note={t("restore.withAppendonlyYesLoadsThatFile", { engine })}>
                <AofSteps keep={aof.keep} turnOn={aof.turnOn} place={place} language={language} engine={engine} />
            </FoldSection>
        </>
    );
}
