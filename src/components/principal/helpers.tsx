"use client";

import type { ReactNode } from "react";

// Small building blocks for the Principal portal, drawn in the portal's original look
// (white cards with a purple top border, grey pill filters, grey pager buttons).

export const PAGE_SIZE = 10;

/** Slice a list into pages; the page is clamped when the list shrinks. */
export function paginate<T>(rows: T[], page: number, size = PAGE_SIZE) {
    const pageCount = Math.max(1, Math.ceil(rows.length / size));
    const current = Math.min(Math.max(1, page), pageCount);
    return { pageCount, current, pageRows: rows.slice((current - 1) * size, current * size) };
}

function getPageItems(current: number, total: number): (number | "gap")[] {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    if (current <= 4) return [1, 2, 3, 4, 5, "gap", total];
    if (current >= total - 3) return [1, "gap", total - 4, total - 3, total - 2, total - 1, total];
    return [1, "gap", current - 1, current, current + 1, "gap", total];
}

const pagerBtn = "min-h-10 px-3 py-2 rounded-lg bg-gray-100 text-gray-700 hover:bg-gray-200 transition text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed";

/** "Showing: 1–10 of 34" with a windowed pager. */
export function Pager({ total, page, pageCount, size = PAGE_SIZE, onPage, noun = "" }: { total: number; page: number; pageCount: number; size?: number; onPage: (n: number) => void; noun?: string }) {
    if (total === 0) return null;
    return (
        <div className="px-4 sm:px-6 py-4 border-t border-gray-100 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-gray-500">
                Showing: <span className="font-semibold text-gray-800">{(page - 1) * size + 1}&ndash;{Math.min(page * size, total)}</span> of{" "}
                <span className="font-semibold text-gray-800">{total.toLocaleString("en-IN")}</span>
                {noun ? ` ${noun}` : ""}
            </p>
            {pageCount > 1 && (
                <nav aria-label="Pagination" className="flex flex-wrap items-center gap-1">
                    <button type="button" onClick={() => onPage(page - 1)} disabled={page === 1} className={pagerBtn}>
                        Prev
                    </button>
                    {getPageItems(page, pageCount).map((n, i) =>
                        n === "gap" ? (
                            <span key={`gap-${i}`} aria-hidden="true" className="px-1 text-gray-400">
                                &hellip;
                            </span>
                        ) : (
                            <button
                                key={n}
                                type="button"
                                onClick={() => onPage(n)}
                                aria-label={`Page ${n}`}
                                aria-current={page === n ? "page" : undefined}
                                className={`min-h-10 min-w-10 px-3 py-2 rounded-lg text-sm font-medium transition ${page === n ? "bg-purple-600 text-white shadow-md" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}
                            >
                                {n}
                            </button>
                        )
                    )}
                    <button type="button" onClick={() => onPage(page + 1)} disabled={page === pageCount} className={pagerBtn}>
                        Next
                    </button>
                </nav>
            )}
        </div>
    );
}

/** Row of grey pills; the selected one turns purple. Buttons carry aria-pressed. */
export function FilterPills<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string; count?: number }[]; onChange: (v: T) => void }) {
    return (
        <div role="group" aria-label={label} className="flex flex-wrap gap-2">
            {options.map((o) => {
                const active = value === o.value;
                return (
                    <button
                        key={o.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onChange(o.value)}
                        className={`min-h-10 sm:min-h-0 px-3 py-1.5 rounded-full text-sm font-medium transition ${active ? "bg-purple-600 text-white shadow-sm" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}
                    >
                        {o.label}
                        {o.count !== undefined && <span className={`ml-1.5 text-xs ${active ? "text-purple-100" : "text-gray-500"}`}>{o.count}</span>}
                    </button>
                );
            })}
        </div>
    );
}

/** A figure card: white, purple top border, big number. */
export function StatCard({ label, value, note, tone = "text-gray-800", action }: { label: string; value: ReactNode; note?: ReactNode; tone?: string; action?: ReactNode }) {
    return (
        <div className="bg-white rounded-xl shadow-md border-t-4 border-purple-600 p-4 sm:p-5 min-w-0">
            <p className="text-sm font-medium text-gray-500">{label}</p>
            <p className={`mt-1 text-2xl sm:text-3xl font-bold ${tone}`}>{value}</p>
            {(note || action) && (
                <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    {note && <p className="text-xs text-gray-500">{note}</p>}
                    {action}
                </div>
            )}
        </div>
    );
}

// ─── Class order ───────────────────────────────────────────────────

/** School order for a grade: Nursery, LKG/KG, UKG, then 1 to 12. Unknown grades go last. */
export function gradeRank(grade: string) {
    const g = grade.trim().toUpperCase().replace(/^(GRADE|CLASS)\s*/, "");
    const named: Record<string, number> = { NURSERY: -3, LKG: -2, KG: -2, UKG: -1 };
    if (g in named) return named[g];
    const n = Number.parseInt(g, 10);
    return Number.isFinite(n) ? n : 99;
}

type ClassOrder = { name: string; grade: string; section: string };

/** One order across every classroom: grade (Nursery … 12), then section, then name. */
export const bySchoolOrder = (a: ClassOrder, b: ClassOrder) =>
    gradeRank(a.grade) - gradeRank(b.grade) ||
    a.section.localeCompare(b.section, "en-IN", { numeric: true, sensitivity: "base" }) ||
    a.name.localeCompare(b.name, "en-IN", { numeric: true });

// ─── Dates ─────────────────────────────────────────────────────────

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const daysFromToday = (value: string) => Math.round((startOfDay(new Date(value)) - startOfDay(new Date())) / 86_400_000);

/** "Today", "Yesterday", or "Monday 3 November" (year added when it isn't this year). */
export function dayHeading(value: string) {
    const diff = daysFromToday(value);
    if (diff === 0) return "Today";
    if (diff === -1) return "Yesterday";
    if (diff === 1) return "Tomorrow";
    const d = new Date(value);
    return d.toLocaleDateString("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "long",
        ...(d.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}),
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
