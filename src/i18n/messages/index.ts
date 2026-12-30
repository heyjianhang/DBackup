import enAdapter from "./en/adapter.json";
import enAuth from "./en/auth.json";
import enBackups from "./en/backups.json";
import enCommon from "./en/common.json";
import enExplorer from "./en/explorer.json";
import enHistory from "./en/history.json";
import enIntegrity from "./en/integrity.json";
import enInvite from "./en/invite.json";
import enJobs from "./en/jobs.json";
import enLayout from "./en/layout.json";
import enProfile from "./en/profile.json";
import enRestore from "./en/restore.json";
import enSettings from "./en/settings.json";
import enSetup from "./en/setup.json";
import enShared from "./en/shared.json";
import enTemplates from "./en/templates.json";
import enUsers from "./en/users.json";
import enVault from "./en/vault.json";
import enWidgets from "./en/widgets.json";
import zhAdapter from "./zh-CN/adapter.json";
import zhAuth from "./zh-CN/auth.json";
import zhBackups from "./zh-CN/backups.json";
import zhCommon from "./zh-CN/common.json";
import zhExplorer from "./zh-CN/explorer.json";
import zhHistory from "./zh-CN/history.json";
import zhIntegrity from "./zh-CN/integrity.json";
import zhInvite from "./zh-CN/invite.json";
import zhJobs from "./zh-CN/jobs.json";
import zhLayout from "./zh-CN/layout.json";
import zhProfile from "./zh-CN/profile.json";
import zhRestore from "./zh-CN/restore.json";
import zhSettings from "./zh-CN/settings.json";
import zhSetup from "./zh-CN/setup.json";
import zhShared from "./zh-CN/shared.json";
import zhTemplates from "./zh-CN/templates.json";
import zhUsers from "./zh-CN/users.json";
import zhVault from "./zh-CN/vault.json";
import zhWidgets from "./zh-CN/widgets.json";

export const en = {
    ...enAdapter,
    ...enAuth,
    ...enBackups,
    ...enCommon,
    ...enExplorer,
    ...enHistory,
    ...enIntegrity,
    ...enInvite,
    ...enJobs,
    ...enLayout,
    ...enProfile,
    ...enRestore,
    ...enSettings,
    ...enSetup,
    ...enShared,
    ...enTemplates,
    ...enUsers,
    ...enVault,
    ...enWidgets,
};

export const zh = {
    ...zhAdapter,
    ...zhAuth,
    ...zhBackups,
    ...zhCommon,
    ...zhExplorer,
    ...zhHistory,
    ...zhIntegrity,
    ...zhInvite,
    ...zhJobs,
    ...zhLayout,
    ...zhProfile,
    ...zhRestore,
    ...zhSettings,
    ...zhSetup,
    ...zhShared,
    ...zhTemplates,
    ...zhUsers,
    ...zhVault,
    ...zhWidgets,
} satisfies Record<keyof typeof en, string>;
