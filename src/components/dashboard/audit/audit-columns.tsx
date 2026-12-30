"use client";

import { english } from "@/i18n/translate";
import type { ColumnDef } from "@tanstack/react-table";
import { ChevronRight } from "lucide-react";
import type { AuditRow } from "@/services/audit/audit-types";
import { FromCell, WhatCell, WhenCell, WhoCell } from "./audit-cells";

/** The columns of the entries. The server sorts and filters, so no column sorts on its own. */
export function auditColumns({ now }: { now: number }, t = english): ColumnDef<AuditRow>[] {
    return [
        { id: "when", accessorFn: (row) => row.at, header: t("common.when"), enableSorting: false, meta: { pin: "start" }, cell: ({ row }) => <WhenCell at={row.original.at} now={now} /> },
        { id: "who", accessorFn: (row) => row.actor.key, header: t("audit.who"), enableSorting: false, cell: ({ row }) => <WhoCell actor={row.original.actor} /> },
        { id: "what", accessorFn: (row) => row.parts.map((part) => part.text).join(""), header: t("common.what"), enableSorting: false, cell: ({ row }) => <WhatCell row={row.original} /> },
        { id: "area", accessorFn: (row) => row.area ?? "", header: t("common.area"), enableSorting: false, cell: ({ row }) => <span className="text-sm whitespace-nowrap">{row.original.area ?? "-"}</span> },
        { id: "from", accessorFn: (row) => row.ipAddress ?? "", header: t("common.from"), enableSorting: false, cell: ({ row }) => <FromCell row={row.original} /> },
        {
            id: "open",
            header: () => <span className="sr-only">{t("common.open")}</span>,
            enableSorting: false,
            enableHiding: false,
            meta: { pin: "end", label: t("common.open") },
            cell: () => <ChevronRight className="ml-auto size-4 text-muted-foreground" aria-hidden="true" />,
        },
        // Only here for its filter, which the server applies.
        { id: "action", accessorFn: (row) => row.action, meta: { filterOnly: true } },
    ];
}
