import { english, localized } from "@/i18n/translate";
import { Bell, Database, FolderTree, HardDrive, type LucideIcon } from "lucide-react";
import type { ConnectionKind } from "./connection-columns";

/** What an empty tab says, with the icon of its tab and the label of its New button. */
export const localizedEmptyTabs = localized<Record<ConnectionKind, { icon: LucideIcon; title: string; description: string; action: string }>>((t) => ({
    database: {
        icon: Database,
        title: t("adapter.noDatabasesYet"),
        description: t("adapter.aDatabaseConnectionTellsDBackupWhere"),
        action: t("adapter.newDatabase"),
    },
    source: {
        icon: FolderTree,
        title: t("adapter.noDirectorySourcesYet"),
        description: t("adapter.aDirectorySourceIsAFolder"),
        action: t("adapter.newDirectorySource"),
    },
    destination: {
        icon: HardDrive,
        title: t("common.noDestinationsYet"),
        description: t("adapter.aDestinationKeepsTheBackupsOn"),
        action: t("common.newDestination"),
    },
    notification: {
        icon: Bell,
        title: t("adapter.noChannelsYet"),
        description: t("adapter.aChannelTellsYouHowBackups"),
        action: t("common.newChannel"),
    },
}));
export const EMPTY_TABS = localizedEmptyTabs(english);
