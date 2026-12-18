"use client";

import type { ReactNode } from "react";
import { Search, X } from "lucide-react";

// Small list controls for the Accounts portal, drawn in the portal's original idiom:
// white rounded cards, amber accents, rounded pills and plain bordered buttons.

export const PAGE_SIZE = 10;

export function getPageItems(current: number, total: number): (number | "gap")[] {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    if (current <= 4) return [1, 2, 3, 4, 5, "gap", total];
    if (current >= total - 3) return [1, "gap", total - 4, total - 3, total - 2, total - 1, total];
    return [1, "gap", current - 1, current, current + 1, "gap", total];
}

/** Slice a list into pages; the page is clamped when the list shrinks. */
export function paginate<T>(rows: T[], page: number, pageSize = PAGE_SIZE) {
    const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
    const current = Math.min(Math.max(1, page), pageCount);
    return { pageCount, current, pageRows: rows.slice((current - 1) * pageSize, current * pageSize) };
}

const pageBtn = "min-h-10 px-3 py-1.5 border border-gray-200 bg-white rounded-lg text-sm font-medium text-gray-700 hover:bg-amber-50 hover:text-amber-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-white disabled:hover:text-gray-700";

/** "Showing 1–10 of 34" and a windowed pager. */
export function Pager({ total, page, pageCount, pageSize = PAGE_SIZE, onPage, className = "" }: { total: number; page: number; pageCount: number; pageSize?: number; onPage: (n: number) => void; className?: string }) {
    if (total === 0) return null;
    return (
        <div className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-gray-100 bg-gray-50 ${className}`}>
            <p className="text-sm text-gray-600">
                Showing <span className="font-semibold text-gray-800">{(page - 1) * pageSize + 1}&ndash;{Math.min(page * pageSize, total)}</span> of <span className="font-semibold text-gray-800">{total.toLocaleString("en-IN")}</span>
            </p>
            {pageCount > 1 && (
                <nav aria-label="Pagination" className="flex flex-wrap items-center gap-1">
                    <button type="button" onClick={() => onPage(page - 1)} disabled={page === 1} className={pageBtn}>
                        Prev
                    </button>
                    {getPageItems(page, pageCount).map((n, i) =>
                        n === "gap" ? (
                            <span key={`gap-${i}`} aria-hidden="true" className="px-2 text-sm text-gray-500">
                                &hellip;
                            </span>
                        ) : (
                            <button
                                key={n}
                                type="button"
                                onClick={() => onPage(n)}
                                aria-label={`Page ${n}`}
                                aria-current={page === n ? "page" : undefined}
                                className={`min-h-10 min-w-10 px-3 py-1.5 border rounded-lg text-sm font-medium transition-colors ${page === n ? "bg-amber-500 border-amber-500 text-white" : "bg-white border-gray-200 text-gray-700 hover:bg-amber-50 hover:text-amber-700"}`}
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

/** A filter pill: a rounded button with an optional count. */
export function Pill({ active, onClick, count, children }: { active: boolean; onClick: () => void; count?: number | string; children: ReactNode }) {
    return (
        <button
            type="button"
            aria-pressed={active}
            onClick={onClick}
            className={`inline-flex min-h-10 shrink-0 items-center gap-2 px-4 py-1.5 rounded-full md:min-h-8 text-sm font-semibold border transition-colors ${active ? "bg-amber-500 border-amber-500 text-white shadow-sm" : "bg-white border-gray-200 text-gray-600 hover:bg-amber-50 hover:text-amber-700"}`}
        >
            {children}
            {count !== undefined && <span className={`text-xs font-bold ${active ? "text-amber-100" : "text-gray-500"}`}>{count}</span>}
        </button>
    );
}

/** A row of pills that wraps on small screens. */
export function PillRow({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div role="group" aria-label={label} className="flex flex-wrap gap-2">
            {children}
        </div>
    );
}

/** A search input with a clear button. Escape clears it. */
export function SearchField({ id, label, value, onChange, placeholder, className = "" }: { id: string; label: string; value: string; onChange: (v: string) => void; placeholder: string; className?: string }) {
    return (
        <div className={`relative ${className}`}>
            <Search size={16} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
            <label htmlFor={id} className="sr-only">{label}</label>
            <input
                id={id}
                type="text"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Escape") onChange(""); }}
                placeholder={placeholder}
                className="h-10 w-full pl-10 pr-10 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none text-gray-900 bg-white"
            />
            {value && (
                <button type="button" onClick={() => onChange("")} aria-label="Clear search" className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded text-gray-500 hover:bg-gray-100">
                    <X size={14} aria-hidden="true" />
                </button>
            )}
        </div>
    );
}

/** "Today", "Yesterday" or "Monday 3 November" (the year is added when it isn't this year). */
export function dayHeading(value: string) {
    const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const date = new Date(value);
    const diff = Math.round((start(date) - start(new Date())) / 86_400_000);
    if (diff === 0) return "Today";
    if (diff === -1) return "Yesterday";
    if (diff === 1) return "Tomorrow";
    return date.toLocaleDateString("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "long",
        ...(date.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}),
    });
}

/** Group an already-sorted list under day headings. */
export function groupByDay<T>(items: T[], dateOf: (item: T) => string) {
    const groups: { label: string; items: T[] }[] = [];
    for (const item of items) {
        const label = dayHeading(dateOf(item));
        const last = groups[groups.length - 1];
        if (last?.label === label) last.items.push(item);
        else groups.push({ label, items: [item] });
    }
    return groups;
}
