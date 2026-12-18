"use client";

import { getPageItems, PAGE_SIZE } from "./helpers";

const pageBtn = "h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400 disabled:hover:border-slate-200 disabled:hover:bg-slate-50 disabled:hover:text-slate-400";

/** "Showing 1-10 of 34" plus a windowed pager, in the portal's classic card style. `accent` picks the active page colour. */
export default function Pagination({ total, page, pageCount, onPage, accent = "blue" }: { total: number; page: number; pageCount: number; onPage: (n: number) => void; accent?: "blue" | "purple" }) {
    if (total === 0) return null;
    const active = accent === "purple" ? "border-purple-600 bg-purple-600 text-white" : "border-blue-600 bg-blue-600 text-white";
    return (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 px-4 py-4 sm:px-6">
            <p className="whitespace-nowrap text-sm text-slate-500">
                Showing <span className="font-semibold text-slate-700">{(page - 1) * PAGE_SIZE + 1}&ndash;{Math.min(page * PAGE_SIZE, total)}</span> of{" "}
                <span className="font-semibold text-slate-700">{total.toLocaleString("en-IN")}</span>
            </p>
            {pageCount > 1 && (
                <nav aria-label="Pagination" className="flex flex-wrap items-center gap-1">
                    <button type="button" onClick={() => onPage(page - 1)} disabled={page === 1} className={pageBtn}>
                        Prev
                    </button>
                    {getPageItems(page, pageCount).map((n, i) =>
                        n === "gap" ? (
                            <span key={`gap-${i}`} aria-hidden="true" className="flex h-10 w-6 select-none items-center justify-center text-sm text-slate-400">
                                &hellip;
                            </span>
                        ) : (
                            <button
                                key={n}
                                type="button"
                                onClick={() => onPage(n)}
                                aria-label={`Page ${n}`}
                                aria-current={page === n ? "page" : undefined}
                                className={`h-10 w-10 rounded-lg border text-sm font-medium transition-colors ${page === n ? active : "border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"}`}
                            >
                                {n}
                            </button>
                        )
                    )}
                    <button type="button" onClick={() => onPage(page + 1)} disabled={page === pageCount} className={pageBtn}>
                        Next
                    </button>
                </nav>
            )}
        </div>
    );
}
