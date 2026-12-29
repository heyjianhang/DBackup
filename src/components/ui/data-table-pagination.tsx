"use client";

import { useTranslations } from "@/i18n/client";
import * as React from "react";
import { Table } from "@tanstack/react-table";

import { Button } from "@/components/ui/button";
import { PAGE_SIZES } from "@/lib/core/table-preferences";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    ChevronLeft,
    ChevronRight,
    ChevronsLeft,
    ChevronsRight,
} from "lucide-react";

interface DataTablePaginationProps<TData> {
    table: Table<TData>;
    /** Total rows behind the table. Differs from the loaded count under manual pagination. */
    totalRows: number;
    /** The first rows are still loading, so there is no total to tell yet. */
    loading?: boolean;
}

/** Row counter, page size select and pager. */
export function DataTablePagination<TData>({ table, totalRows, loading = false }: DataTablePaginationProps<TData>) {
    const t = useTranslations();
    const selectedCount = table.getFilteredSelectedRowModel().rows.length;

    return (
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-2 py-4">
            <div className="flex-1 text-sm text-muted-foreground">
                {loading
                    ? t("common.loadingRows")
                    : selectedCount > 0
                        ? t("common.ofRowSSelected", { selectedCount, totalRows })
                        : t("common.totalRowS", { totalRows })
                }
            </div>
            <div className="flex items-center space-x-6 lg:space-x-8">
                {/* A phone has no room for it, and shows the rows per page of the profile. */}
                <div className="hidden items-center space-x-2 sm:flex">
                    <p className="text-sm font-medium">{t("common.rowsPerPage")}</p>
                    <Select
                        value={`${table.getState().pagination.pageSize}`}
                        onValueChange={(value) => {
                            table.setPageSize(Number(value));
                        }}
                    >
                        <SelectTrigger className="h-8 w-17.5">
                            <SelectValue placeholder={table.getState().pagination.pageSize} />
                        </SelectTrigger>
                        <SelectContent side="top">
                            {PAGE_SIZES.map((pageSize) => (
                                <SelectItem key={pageSize} value={`${pageSize}`}>
                                    {pageSize}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="flex w-25 items-center justify-center text-sm font-medium">
                    {t("common.pageCount", { page: table.getState().pagination.pageIndex + 1, total: table.getPageCount() })}
                </div>
                <div className="flex items-center space-x-2">
                    <Button
                        variant="outline"
                        className="hidden h-8 w-8 p-0 lg:flex"
                        onClick={() => table.setPageIndex(0)}
                        disabled={!table.getCanPreviousPage()}
                    >
                        <span className="sr-only">{t("common.goToFirstPage")}</span>
                        <ChevronsLeft className="h-4 w-4" />
                    </Button>
                    <Button
                        variant="outline"
                        className="h-8 w-8 p-0"
                        onClick={() => table.previousPage()}
                        disabled={!table.getCanPreviousPage()}
                    >
                        <span className="sr-only">{t("common.goToPreviousPage")}</span>
                        <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <Button
                        variant="outline"
                        className="h-8 w-8 p-0"
                        onClick={() => table.nextPage()}
                        disabled={!table.getCanNextPage()}
                    >
                        <span className="sr-only">{t("common.goToNextPage")}</span>
                        <ChevronRight className="h-4 w-4" />
                    </Button>
                    <Button
                        variant="outline"
                        className="hidden h-8 w-8 p-0 lg:flex"
                        onClick={() => table.setPageIndex(table.getPageCount() - 1)}
                        disabled={!table.getCanNextPage()}
                    >
                        <span className="sr-only">{t("common.goToLastPage")}</span>
                        <ChevronsRight className="h-4 w-4" />
                    </Button>
                </div>
            </div>
        </div>
    );
}
