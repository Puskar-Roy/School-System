"use client";

// Small list controls for the Teacher portal, drawn in the portal's original idiom:
// white cards, gray borders, emerald accents (see the old Super Admin users list for the pager and search).
import { Search, X } from "lucide-react";
import { PAGE_SIZE, getPageItems } from "@/components/teacher/helpers";

/** Search box with a magnifier, as on the old lists. Escape clears it. */
export function OldSearch({ label, value, onChange, placeholder, className = "" }: { label: string; value: string; onChange: (v: string) => void; placeholder: string; className?: string }) {
    return (
        <div className={`relative ${className}`}>
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
            <input
                type="text"
                value={value}
                aria-label={label}
                onChange={(e) => onChange(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Escape") onChange(""); }}
                placeholder={placeholder}
                className="w-full min-h-10 pl-10 pr-9 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 focus:outline-none text-sm text-gray-800"
            />
            {value && (
                <button type="button" onClick={() => onChange("")} aria-label="Clear search" className="absolute right-1 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded text-gray-400 hover:text-gray-600 hover:bg-gray-100">
                    <X size={14} />
                </button>
            )}
        </div>
    );
}

/** Filter pills with counts: rounded-full buttons, emerald when selected. */
export function OldPills<T extends string>({ label, value, options, onChange, className = "" }: { label: string; value: T; options: { value: T; label: string; count?: number }[]; onChange: (v: T) => void; className?: string }) {
    return (
        <div role="group" aria-label={label} className={`flex flex-wrap gap-2 ${className}`}>
            {options.map((o) => {
                const active = value === o.value;
                return (
                    <button
                        key={o.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onChange(o.value)}
                        className={`min-h-10 px-3.5 py-1.5 rounded-full text-sm font-medium transition-colors ${active ? "bg-emerald-600 text-white shadow-sm" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}
                    >
                        {o.label}
                        {o.count !== undefined && <span className={`ml-1.5 text-xs ${active ? "text-emerald-100" : "text-gray-500"}`}>{o.count}</span>}
                    </button>
                );
            })}
        </div>
    );
}

/** "Showing 1 – 10 of 34" with Prev, page numbers and Next. */
export function OldPager({ total, page, pageCount, onPage }: { total: number; page: number; pageCount: number; onPage: (n: number) => void }) {
    if (total === 0) return null;
    return (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4 border-t border-gray-200">
            <p className="text-sm text-gray-500">
                Showing <span className="font-medium">{(page - 1) * PAGE_SIZE + 1}</span>
                {" – "}
                <span className="font-medium">{Math.min(page * PAGE_SIZE, total)}</span>
                {" of "}
                <span className="font-medium">{total.toLocaleString("en-IN")}</span>
            </p>
            {pageCount > 1 && (
                <nav aria-label="Pagination" className="flex flex-wrap items-center gap-1">
                    <button
                        onClick={() => onPage(page - 1)}
                        disabled={page === 1}
                        className="h-10 px-3 text-sm border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                        Prev
                    </button>
                    <span className="px-2 text-sm text-gray-600 sm:hidden">Page {page} of {pageCount}</span>
                    {getPageItems(page, pageCount).map((n, i) =>
                        n === "gap" ? (
                            <span key={`gap-${i}`} aria-hidden="true" className="hidden w-6 text-center text-gray-400 sm:inline">&hellip;</span>
                        ) : (
                            <button
                                key={n}
                                onClick={() => onPage(n)}
                                aria-label={`Page ${n}`}
                                aria-current={page === n ? "page" : undefined}
                                className={`hidden sm:inline-flex items-center justify-center w-10 h-10 text-sm rounded-lg transition-colors ${page === n ? "bg-emerald-600 text-white" : "border border-gray-200 hover:bg-gray-50"}`}
                            >
                                {n}
                            </button>
                        )
                    )}
                    <button
                        onClick={() => onPage(page + 1)}
                        disabled={page === pageCount}
                        className="h-10 px-3 text-sm border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                        Next
                    </button>
                </nav>
            )}
        </div>
    );
}
