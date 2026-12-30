"use client";

import { useTranslations } from "@/i18n/client";
import { ShieldCheck, XCircle } from "lucide-react";
import { ConnectionPicker } from "@/components/dashboard/jobs/connection-picker";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Notice, Section } from "./restore-parts";
import type { RestoreDatabases } from "./use-restore-databases";

/**
 * The server the databases go to: only servers of the kind of the backup, each with its logo, and
 * whether its version can take the backup. A newer backup on an older server is turned down here
 * already, since the server would turn it down too, and so is a server DBackup cannot connect to.
 */
export function DatabaseTarget({ databases }: { databases: RestoreDatabases }) {
    const t = useTranslations();
    const { engine, options, target, setTarget, loadingServer, compatibility, connectionsLoaded, problem, retryServer } = databases;
    const name = options.find((option) => option.id === target)?.name ?? t("restore.theServer");
    return (
        <Section title={t("restore.target")} note={t("restore.aServerOfYourConnectionsOnly", { engine })}>
            <div className="max-w-xl">
                <ConnectionPicker kind="database" options={options} value={target} onChange={setTarget} placeholder={t("restore.pickAServer", { engine })} aria-label={t("restore.serverToRestoreInto")} />
            </div>
            {target && loadingServer && <Skeleton className="mt-3 h-4 w-72" />}
            {target && problem && (
                <div className="mt-3">
                    <Notice tone="destructive" icon={XCircle} title={t("restore.dBackupCannotConnectTo", { value: name })}>
                        {problem}{" "}
                        <Button variant="link" className="h-auto p-0" onClick={retryServer}>{t("common.tryAgain")}</Button>
                    </Notice>
                </div>
            )}
            {target && !loadingServer && compatibility && (
                <p className={cn("mt-3 flex items-start gap-2 text-sm", compatibility.ok ? "text-foreground" : "text-destructive")}>
                    {compatibility.ok ? <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" /> : <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />}
                    {compatibility.text}
                </p>
            )}
            {connectionsLoaded && options.length === 0 && (
                <p className="mt-3 text-sm text-muted-foreground">
                    {t("restore.thereIsNo")} {engine} {t("restore.serverInYourConnectionsYetThe")}
                </p>
            )}
        </Section>
    );
}
