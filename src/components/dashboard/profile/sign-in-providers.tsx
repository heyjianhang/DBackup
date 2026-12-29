"use client";

import { useTranslations } from "@/i18n/client";
import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Link2, Loader2, Unlink } from "lucide-react";
import { toast } from "sonner";
import { getMySsoConnections, initiateSsoConnect, unlinkMySsoAccount, type ConnectableProvider, type SsoConnection } from "@/app/actions/auth/sso-connections";
import { ssoProblem } from "@/components/auth/login-problems";
import { ProviderTile } from "@/components/oidc/provider-logo";
import { DateDisplay } from "@/components/utils/date-display";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { authClient } from "@/lib/auth/client";
import { wrapError } from "@/lib/logging/errors";
import { logger } from "@/lib/logging/logger";

const log = logger.child({ component: "sign-in-providers" });

/** Where a link the provider could not make ends, which brings its reason back to the profile. */
const LINK_ERROR_URL = "/api/auth/error/error?next=profile";

/**
 * The single sign-on accounts linked to the viewer, each to unlink, and the providers they can link
 * besides. Linking goes through the provider and comes back with `?connected=1`, or with `?linkError=`
 * and a code of the login page when the provider could not be linked.
 */
export function SignInProviders({ canManage }: { canManage: boolean }) {
    const t = useTranslations();
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const [connections, setConnections] = useState<SsoConnection[] | null>(null);
    const [connectable, setConnectable] = useState<ConnectableProvider[]>([]);
    const [accounts, setAccounts] = useState(0);
    const [unlinking, setUnlinking] = useState<SsoConnection | null>(null);
    const [busy, setBusy] = useState(false);
    const [linking, setLinking] = useState<string | null>(null);

    const load = useCallback(async () => {
        try {
            const result = await getMySsoConnections();
            setConnections(result.connections);
            setConnectable(result.connectableProviders);
            setAccounts(result.totalAccountCount);
        } catch (error) {
            log.warn("Loading the linked providers failed", {}, wrapError(error));
            setConnections([]);
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    // Back from linking a provider: one message, and the address without the marker.
    useEffect(() => {
        const failed = searchParams.get("linkError");
        if (searchParams.get("connected") !== "1" && !failed) return;
        if (failed) {
            const problem = ssoProblem(failed, t);
            toast.error(problem.title, { description: problem.text });
        } else {
            toast.success(t("profile.providerLinked"));
        }
        const params = new URLSearchParams(searchParams.toString());
        params.delete("connected");
        params.delete("linkError");
        const query = params.toString();
        router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
        // Only the address it came back with counts.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [t]);

    const unlink = async () => {
        if (!unlinking) return;
        setBusy(true);
        try {
            const result = await unlinkMySsoAccount(unlinking.providerId, unlinking.accountId);
            if (!result.success) {
                toast.error(result.error || t("profile.theProviderCouldNotBeUnlinked"));
                return;
            }
            toast.success(t("profile.unlinked", { providerName: unlinking.providerName }));
            await load();
        } catch (error) {
            log.warn("Unlinking a provider failed", {}, wrapError(error));
            toast.error(t("profile.theProviderCouldNotBeUnlinked"));
        } finally {
            setBusy(false);
            setUnlinking(null);
        }
    };

    const link = async (providerId: string) => {
        setLinking(providerId);
        try {
            const result = await initiateSsoConnect(providerId);
            if (!result.success) {
                toast.error(result.error);
                setLinking(null);
                return;
            }
            // The browser goes to the provider, so the spinner stays until it leaves.
            await authClient.signIn.sso({ providerId, callbackURL: result.callbackURL, errorCallbackURL: LINK_ERROR_URL, requestSignUp: false });
        } catch (error) {
            log.warn("Linking a provider failed", { providerId }, wrapError(error));
            toast.error(t("profile.theProviderCouldNotBeLinked"));
            setLinking(null);
        }
    };

    const lastWayIn = accounts <= 1;

    return (
        <div data-setting="profile.providers" className="grid gap-2">
            <p className="text-xs font-medium text-muted-foreground">{t("common.signInProviders")}</p>
            <div className="overflow-hidden rounded-lg border">
                {connections === null ? (
                    <div className="px-4 py-3">
                        <Skeleton className="h-9 w-full" />
                    </div>
                ) : (
                    <ul className="divide-y">
                        {connections.length === 0 && connectable.length === 0 && <li className="px-4 py-3 text-sm text-muted-foreground">{t("profile.noProviderIsLinkedToYou")}</li>}
                        {connections.map((connection) => (
                            <li key={connection.id} className="flex min-w-0 items-center gap-3 px-4 py-2.5">
                                <ProviderTile adapterId={connection.adapterId} />
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-medium">{connection.providerName}</p>
                                    <p className="truncate text-xs text-muted-foreground">
                                        {connection.providerAvailable ? t("common.linked") : t("profile.theProviderIsGone")} {t("common.since")} <DateDisplay date={connection.createdAt} format="P" />
                                    </p>
                                </div>
                                {canManage && (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        disabled={lastWayIn}
                                        title={lastWayIn ? t("profile.itIsYourOnlyWayIn") : undefined}
                                        onClick={() => setUnlinking(connection)}
                                    >
                                        <Unlink />
                                        {t("profile.unlink")}
                                    </Button>
                                )}
                            </li>
                        ))}
                        {connectable.map((provider) => (
                            <li key={provider.providerId} className="flex min-w-0 items-center gap-3 px-4 py-2.5">
                                <ProviderTile adapterId={provider.adapterId} />
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-medium">{provider.name}</p>
                                    <p className="truncate text-xs text-muted-foreground">{t("profile.notLinkedSignsYouInWith")}</p>
                                </div>
                                {canManage && (
                                    <Button type="button" variant="outline" size="sm" disabled={linking !== null} onClick={() => void link(provider.providerId)}>
                                        {linking === provider.providerId ? <Loader2 className="animate-spin" /> : <Link2 />}
                                        {t("profile.link")}
                                    </Button>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            <ConfirmDialog
                open={unlinking !== null}
                onOpenChange={(open) => !open && setUnlinking(null)}
                icon={Unlink}
                destructive
                title={t("profile.unlinkSignInProviders", { value: unlinking?.providerName ?? t("common.theProvider") })}
                note={t("profile.itNoLongerSignsYouIn")}
                description={t("profile.signingInThroughItAgainLinks")}
                confirmLabel={t("profile.unlink")}
                isPending={busy}
                onConfirm={() => void unlink()}
            />
        </div>
    );
}
