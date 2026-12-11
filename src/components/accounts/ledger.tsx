"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { todayLocal } from "@/lib/dates";
import { inr } from "@/components/accounts/helpers";
import { paginate } from "@/components/accounts/controls";

// What the Income and Expenses pages share: the period switch, the category split, search, sorting and paging.
// The pages keep their own markup, in the portal's original look.

export type LedgerRow = { id: string; date: string; createdAt: string; amount: number; category: string };
export type Period = "month" | "year" | "all";
export type SortKey = "date" | "amount";
export type Sort = { key: SortKey; dir: "asc" | "desc" };
export type LedgerCategory = { key: string; label: string; swatch: string };

// Indian schools run April to March, so "this year" means the academic year.
export function academicYear(d = new Date()) {
    const start = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
    return { start: `${start}-04-01`, end: `${start + 1}-03-31`, label: `${start}–${String((start + 1) % 100).padStart(2, "0")}` };
}

export function useLedgerView<T extends LedgerRow>(records: T[], categories: LedgerCategory[], matches: (r: T, q: string) => boolean) {
    const [period, setPeriodState] = useState<Period>("year");
    const [category, setCategoryState] = useState("ALL");
    const [search, setSearchState] = useState("");
    const [sort, setSort] = useState<Sort>({ key: "date", dir: "desc" });
    const [page, setPage] = useState(1);

    const ay = academicYear();
    const monthKey = todayLocal().slice(0, 7);
    const monthLabel = new Date().toLocaleString("en-IN", { month: "long", year: "numeric" });
    const periods: { key: Period; label: string; short: string; heading: string }[] = [
        { key: "month", label: "This month", short: "This month", heading: `in ${monthLabel}` },
        { key: "year", label: `Academic year ${ay.label}`, short: ay.label, heading: `in ${ay.label}` },
        { key: "all", label: "All time", short: "All time", heading: "to date" },
    ];

    const inPeriod = records.filter((r) => {
        const d = r.date.slice(0, 10);
        if (period === "month") return d.slice(0, 7) === monthKey;
        if (period === "year") return d >= ay.start && d <= ay.end;
        return true;
    });
    const periodTotal = inPeriod.reduce((n, r) => n + r.amount, 0);
    const split = categories.map((c) => {
        const inCategory = inPeriod.filter((r) => r.category === c.key);
        return { ...c, amount: inCategory.reduce((n, r) => n + r.amount, 0), count: inCategory.length };
    });

    const q = search.trim().toLowerCase();
    const rows = inPeriod
        .filter((r) => category === "ALL" || r.category === category)
        .filter((r) => !q || matches(r, q))
        .sort((a, b) => {
            const diff = sort.key === "amount" ? a.amount - b.amount : a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt);
            return sort.dir === "asc" ? diff : -diff;
        });
    const rowsTotal = rows.reduce((n, r) => n + r.amount, 0);
    const { pageCount, current, pageRows } = paginate(rows, page);

    return {
        period,
        setPeriod: (p: Period) => { setPeriodState(p); setPage(1); },
        periods,
        activePeriod: periods.find((p) => p.key === period)!,
        periodFile: period === "month" ? monthKey : period === "year" ? ay.label.replace("–", "-") : "all",
        category,
        setCategory: (c: string) => { setCategoryState(c); setPage(1); },
        search,
        setSearch: (v: string) => { setSearchState(v); setPage(1); },
        sort,
        setSort: (s: Sort) => { setSort(s); setPage(1); },
        toggleSort: (key: SortKey) => { setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "desc" })); setPage(1); },
        clearFilters: () => { setSearchState(""); setCategoryState("ALL"); setPage(1); },
        filtered: !!q || category !== "ALL",
        inPeriod, periodTotal, split, rows, rowsTotal,
        page: current, pageCount, pageRows, setPage,
    };
}

/** The sort choices as one select value. */
export const SORT_OPTIONS: { value: string; label: string }[] = [
    { value: "date-desc", label: "Newest first" },
    { value: "date-asc", label: "Oldest first" },
    { value: "amount-desc", label: "Largest first" },
    { value: "amount-asc", label: "Smallest first" },
];

/** A column header you click to sort by. */
export function SortTh({ k, sort, onSort, children, align = "left" }: { k: SortKey; sort: Sort; onSort: (k: SortKey) => void; children: string; align?: "left" | "right" }) {
    const active = sort.key === k;
    const Icon = active && sort.dir === "asc" ? ArrowUp : ArrowDown;
    return (
        <th scope="col" aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"} className={`p-4 font-semibold text-gray-700 max-md:whitespace-nowrap! ${align === "right" ? "text-right" : "text-left"}`}>
            <button type="button" onClick={() => onSort(k)} className={`group inline-flex items-center gap-1 rounded-sm hover:text-amber-700 ${active ? "text-gray-900" : ""}`}>
                {children}
                <Icon size={14} aria-hidden="true" className={active ? "text-amber-600" : "opacity-0 group-hover:opacity-50"} />
            </button>
        </th>
    );
}

/** The period choices as three small buttons on the summary card. */
export function PeriodSwitch({ period, periods, onChange, activeText }: { period: Period; periods: { key: Period; label: string; short: string }[]; onChange: (p: Period) => void; activeText: string }) {
    return (
        <div role="group" aria-label="Period" className="grid w-full grid-cols-3 gap-1 rounded-lg bg-black/10 p-1 sm:inline-flex sm:w-auto">
            {periods.map((p) => (
                <button
                    key={p.key}
                    type="button"
                    aria-pressed={p.key === period}
                    onClick={() => onChange(p.key)}
                    className={`min-h-8 rounded-md px-3 py-1 text-xs font-semibold transition-colors max-md:min-h-10 ${p.key === period ? `bg-white ${activeText} shadow-sm` : "text-white hover:bg-white/15"}`}
                >
                    <span className="sm:hidden">{p.short}</span>
                    <span className="hidden sm:inline">{p.label}</span>
                </button>
            ))}
        </div>
    );
}

/** The period's total split by category: a thin stacked bar and one compact legend line per category. */
export function SplitSummary({ split, total, loading }: { split: (LedgerCategory & { amount: number; count: number })[]; total: number; loading: boolean }) {
    return (
        <div className="mt-4">
            <div role="img" aria-label={`By category: ${split.map((s) => `${s.label} ${inr(s.amount)}`).join(", ")}`} className="flex h-1.5 w-full gap-0.5 overflow-hidden rounded-full bg-white/25">
                {!loading && total > 0 && split.map((s) => (s.amount > 0 ? <span key={s.key} className={`h-full ${s.swatch}`} style={{ width: `${(s.amount / total) * 100}%` }} /> : null))}
            </div>
            <dl className="mt-3 grid grid-cols-1 gap-y-1.5 sm:flex sm:flex-wrap sm:gap-x-6">
                {split.map((s) => (
                    <div key={s.key} className="flex min-w-0 items-baseline justify-between gap-2 text-sm sm:justify-start">
                        <dt className="flex min-w-0 items-center gap-1.5 text-white/85">
                            <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-sm ${s.swatch}`} />
                            <span className="truncate">{s.label}</span>
                        </dt>
                        <dd className="shrink-0 font-semibold">
                            {loading ? "…" : inr(s.amount)}
                            {!loading && total > 0 && <span className="ml-1 text-xs font-normal text-white/75">{Math.round((s.amount / total) * 100)}%</span>}
                        </dd>
                    </div>
                ))}
            </dl>
        </div>
    );
}
