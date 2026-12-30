"use client";

import { useTranslations } from "@/i18n/client";
import { useId } from "react";
import { Lock, LogIn, Mail } from "lucide-react";
import { SwitchList, SwitchRow } from "@/components/adapter/setting-switches";
import { NO_GROUP } from "@/components/dashboard/users/user-columns";
import { GroupPicker } from "@/components/dashboard/users/user-group-picker";
import { Label } from "@/components/ui/label";
import { normalizeDomain } from "@/lib/auth/sso-domain";
import { HOME_TENANT_ID } from "@/lib/tenant/home";
import { cn } from "@/lib/utils";
import type { SsoProvidersModel, SsoTenant } from "@/services/sso/sso-providers-types";
import { OptionalMark, ProviderField } from "./sign-in-fields";
import type { SignInValues } from "./sign-in-form-values";
import { BelongsToPicker } from "./sign-in-tenant-picker";

interface LoginPageWayProps {
    tenant: SsoTenant | null;
    domain: string | null;
    name: string;
}

/**
 * How the login page reaches the provider, which follows from who it belongs to: a provider of the
 * platform is a button, one of a tenant only the email reaches. Shown as the two ways with the one
 * that applies picked, the other locked.
 */
function LoginPageWay({ tenant, domain, name }: LoginPageWayProps) {
    const t = useTranslations();
    const ways = [
        {
            key: "button",
            icon: LogIn,
            title: t("signin.asAButton"),
            text: tenant
                ? t("signin.onlyTheProvidersOfThePlatform")
                : domain
                  ? t("signin.forEveryoneAndAnEmailOf", { domain })
                  : t("signin.forEveryoneWhoOpensTheLogin"),
            on: !tenant,
        },
        {
            key: "email",
            icon: Mail,
            title: t("signin.byTheEmailOnly"),
            text: tenant ? t("signin.signsInWithUnderTheEmail", { value: domain ?? t("signin.itsDomain"), name }) : t("signin.onlyTheProvidersOfTenantsLeave"),
            on: Boolean(tenant),
        },
    ];
    return (
        <div className="space-y-2">
            <p className="text-sm leading-none font-medium">{t("signin.onTheLoginPage")}</p>
            <ul className="grid gap-2">
                {ways.map(({ key, icon: Icon, title, text, on }) => (
                    <li key={key} className={cn("flex items-start gap-3 rounded-lg border px-3 py-2.5", on ? "border-tone/30 bg-tone/12" : "text-muted-foreground")}>
                        <Icon className={cn("mt-0.5 size-4 shrink-0", on && "text-tone")} aria-hidden="true" />
                        <span className="min-w-0 flex-1">
                            <span className={cn("block text-sm font-medium", on && "text-foreground")}>{title}</span>
                            <span className="block text-xs text-muted-foreground">{text}</span>
                        </span>
                        {on ? <span className="sr-only">{t("signin.applies")}</span> : <Lock className="mt-0.5 size-3.5 shrink-0" aria-label={t("signin.doesNotApply")} />}
                    </li>
                ))}
            </ul>
        </div>
    );
}

interface WhoFieldsProps {
    values: SignInValues;
    set: <K extends keyof SignInValues>(key: K, value: SignInValues[K]) => void;
    model: SsoProvidersModel;
    /** The name of the provider type, like Keycloak. */
    adapterName: string;
    errorOf: (field: string) => string | null;
}

/**
 * The part of the provider form about who signs in: the tenant it belongs to, its email domain,
 * how the login page reaches it and where new people land. With one tenant only the domain and the
 * new people, as before there were tenants.
 */
export function WhoFields({ values, set, model, adapterName, errorOf }: WhoFieldsProps) {
    const t = useTranslations();
    const tenantFieldId = useId();
    const groupFieldId = useId();
    const multiTenant = model.tenants.length > 1;
    const home = model.tenants.find((entry) => entry.id === HOME_TENANT_ID) ?? { id: HOME_TENANT_ID, name: t("signin.theHomeTenant") };
    const tenant = values.tenantId ? model.tenants.find((entry) => entry.id === values.tenantId) ?? { id: values.tenantId, name: values.tenantId } : null;
    const landsIn = tenant ?? home;
    const groups = (model.manage?.groups ?? []).filter((group) => group.tenantId === landsIn.id);
    const name = values.name.trim() || adapterName;
    const domain = normalizeDomain(values.domain);
    const noGroup = values.groupId === NO_GROUP;

    return (
        <div className="space-y-4">
            <div>
                <p className="text-sm font-semibold">{t("signin.whoSignsIn")}</p>
                <p className="text-xs text-muted-foreground">
                    {multiTenant ? t("signin.whichTenantItBelongsToWho") : t("signin.whoReachesItAndWhereNew")}
                </p>
            </div>

            {multiTenant && (
                <div className="space-y-2">
                    <Label htmlFor={tenantFieldId}>{t("signin.belongsTo")}</Label>
                    <BelongsToPicker
                        id={tenantFieldId}
                        tenants={model.tenants}
                        value={values.tenantId}
                        onChange={(tenantId) => {
                            if (tenantId === values.tenantId) return;
                            set("tenantId", tenantId);
                            // A group belongs to one tenant, so another tenant asks for its own.
                            set("groupId", "");
                        }}
                    />
                    <p className="text-xs text-muted-foreground">
                        {tenant
                            ? t("signin.onlyPeopleOfSignInThrough", { name: tenant.name })
                            : t("signin.everyoneSeesItOnTheLogin")}
                    </p>
                </div>
            )}

            <ProviderField
                label={t("signin.emailDomain")}
                value={values.domain}
                onChange={(value) => set("domain", value)}
                placeholder="example.com"
                mono
                aside={tenant ? undefined : <OptionalMark />}
                error={errorOf("domain")}
                description={t("signin.someoneWhoTypesAnEmailOf", { name })}
            />

            {multiTenant && <LoginPageWay tenant={tenant} domain={domain} name={name} />}

            <SwitchList>
                <SwitchRow
                    title={t("signin.addNewPeopleOnTheirFirst")}
                    description={
                        tenant
                            ? t("signin.withoutItOnlyMembersOfSign", { name: tenant.name, adapterName })
                            : t("signin.withoutItOnlyPeopleWithAn", { adapterName })
                    }
                    checked={values.allowProvisioning}
                    onCheckedChange={(checked) => set("allowProvisioning", checked)}
                />
            </SwitchList>
            {values.allowProvisioning && (
                <div className="space-y-2">
                    <Label htmlFor={groupFieldId}>{multiTenant ? t("signin.theyLandInWithTheGroup", { name: landsIn.name }) : t("signin.groupOfNewPeople")}</Label>
                    {/* Only a platform admin changes providers, so every group of the tenant can be picked. */}
                    <GroupPicker id={groupFieldId} groups={groups} viewerPlatformAdmin allowNone={!tenant} value={values.groupId} onChange={(id) => set("groupId", id)} />
                    {errorOf("group") ? (
                        <p className="text-xs text-destructive">{errorOf("group")}</p>
                    ) : (
                        <p className={cn("text-xs", noGroup ? "text-warning" : "text-muted-foreground")}>
                            {noGroup
                                ? t("signin.theySignInButSeeAndSignInWhoFields")
                                : tenant
                                  ? t("signin.theySignInAtOnceAnd", { name: tenant.name })
                                  : t("signin.theySignInAtOnceAndSignInWhoFields")}
                        </p>
                    )}
                </div>
            )}
        </div>
    );
}
