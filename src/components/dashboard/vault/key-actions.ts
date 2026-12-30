import { english } from "@/i18n/translate";
import { Download, Eye, Pencil, Trash } from "lucide-react";
import type { BackupActionGroup } from "@/components/dashboard/storage/explorer/backup-actions";
import type { VaultKey } from "@/services/vault/vault-types";

export interface KeyActionHandlers {
    onKit?: (key: VaultKey) => void;
    onReveal?: (key: VaultKey) => void;
    onEdit?: (key: VaultKey) => void;
    onDelete?: (key: VaultKey) => void;
}

/**
 * Everything one encryption key can do, as data, for the button at the end of its row, the right
 * click menu and its details. Actions the viewer may not take have no handler and are left out.
 * The details show the kit, the reveal and Edit as buttons of their own, so `inPanel` leaves them out.
 */
export function keyActions(key: VaultKey, handlers: KeyActionHandlers, inPanel = false, t = english): BackupActionGroup[] {
    const { onKit, onReveal, onEdit, onDelete } = handlers;
    const keep = inPanel ? [] : [
        ...(onKit ? [{ id: "kit", label: t("vault.recoveryKit"), icon: Download, onSelect: () => onKit(key), tone: "neutral" as const }] : []),
        ...(onReveal ? [{ id: "reveal", label: t("vault.revealKey"), icon: Eye, onSelect: () => onReveal(key), tone: "warning" as const }] : []),
    ];
    const manage = onEdit && !inPanel ? [{ id: "edit", label: t("common.edit"), icon: Pencil, onSelect: () => onEdit(key), tone: "edit" as const }] : [];
    const remove = onDelete ? [{ id: "delete", label: t("common.delete"), icon: Trash, onSelect: () => onDelete(key), tone: "destructive" as const }] : [];
    return [
        ...(keep.length > 0 ? [{ label: t("common.keep"), actions: keep }] : []),
        ...(manage.length > 0 ? [{ label: t("common.manage"), actions: manage }] : []),
        ...(remove.length > 0 ? [{ actions: remove }] : []),
    ];
}
