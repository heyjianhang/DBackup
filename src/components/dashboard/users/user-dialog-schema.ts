import { localizedPasswordProblem } from "@/i18n/password";
import { english } from "@/i18n/translate";
import { z } from "zod";
import { MAX_PASSWORD_LENGTH, type PasswordRules } from "@/lib/auth/password-policy";
import { HOME_TENANT_ID } from "@/lib/tenant/home";
import { NO_GROUP } from "./user-columns";

/**
 * The fields of the dialog. A new password follows the rules of Settings > Passwords once they are
 * loaded. A new account of All tenants names its tenant, and outside the home tenant its group, or
 * under Platform runs the platform with a platform group instead.
 */
export function schemaFor(creating: boolean, rules: PasswordRules | null, pickTenant: boolean, t = english) {
    return z
        .object({
            name: z.string().trim().min(2, t("users.nameMustBeAtLeast2")).max(100, t("users.nameCanHaveAtMost100")),
            email: z.string().trim().email(t("users.invalidEmailAddress")),
            password: creating
                ? z.string().min(1, t("users.enterAPasswordOrClickGenerate")).max(MAX_PASSWORD_LENGTH, t("users.thePasswordCanHaveAtMost", { LENGTH: MAX_PASSWORD_LENGTH }))
                : z.string(),
            /** Works in a tenant with a group there, or runs the platform with a platform group. */
            kind: z.enum(["tenant", "platform"]),
            tenantId: z.string(),
            groupId: z.string(),
            platform: z.string(),
        })
        .superRefine((values, ctx) => {
            const problem = creating && rules && values.password ? localizedPasswordProblem(values.password, rules, values, t) : null;
            if (problem) ctx.addIssue({ code: "custom", path: ["password"], message: problem });
            if (values.kind === "platform") {
                if (!values.platform) ctx.addIssue({ code: "custom", path: ["platform"], message: t("users.pickThePlatformGroupTheyHold") });
                return;
            }
            if (pickTenant && !values.tenantId) ctx.addIssue({ code: "custom", path: ["tenantId"], message: t("users.pickTheTenantTheyWorkIn") });
            if (!values.groupId) ctx.addIssue({ code: "custom", path: ["groupId"], message: t("users.pickAGroupOrNoGroup") });
            if (pickTenant && values.tenantId && values.tenantId !== HOME_TENANT_ID && values.groupId === NO_GROUP) {
                ctx.addIssue({ code: "custom", path: ["groupId"], message: t("users.pickTheGroupTheyWorkWith") });
            }
        });
}

export type Values = z.infer<ReturnType<typeof schemaFor>>;
