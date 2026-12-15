"use client";

import { useState } from "react";
import Link from "next/link";
import { TrendingUp, TrendingDown, DollarSign, Calendar, Loader2, RefreshCw } from "lucide-react";
import { useGetExpensesQuery, useGetIncomesQuery, useGetProfitAndLossQuery } from "@/redux/api/accountsApi";
import { inr, MONTH_NAMES } from "@/components/accounts/helpers";
import { Pager, Pill, PillRow, paginate } from "@/components/accounts/controls";

const MONTHS = MONTH_NAMES.map((label, i) => ({ value: i + 1, label }));

const now = new Date();
const currentYear = now.getFullYear();
const currentMonth = now.getMonth() + 1;
// The last three years, ending with this one.
const YEARS = [currentYear - 2, currentYear - 1, currentYear];

type Ym = { y: number; m: number }; // m is 1–12
const ymKey = ({ y, m }: Ym) => `${y}-${String(m).padStart(2, "0")}`;
const shiftYm = ({ y, m }: Ym, by: number): Ym => {
    const d = new Date(y, m - 1 + by, 1);
    return { y: d.getFullYear(), m: d.getMonth() + 1 };
};
const monthName = ({ y, m }: Ym, style: "long" | "short" = "long") => new Date(y, m - 1, 1).toLocaleString("en-IN", { month: style });

// Axis labels in Indian units: ₹1.2L, ₹45k, ₹2Cr.
function shortInr(n: number) {
    const trim = (v: number) => (v >= 10 ? Math.round(v).toString() : v.toFixed(1).replace(/\.0$/, ""));
    if (n >= 1e7) return `₹${trim(n / 1e7)}Cr`;
    if (n >= 1e5) return `₹${trim(n / 1e5)}L`;
    if (n >= 1e3) return `₹${trim(n / 1e3)}k`;
    return `₹${Math.round(n)}`;
}
// Round the chart ceiling up to 1, 2, 2.5 or 5 × a power of ten.
function niceCeil(n: number) {
    if (n <= 0) return 1;
    const p = 10 ** Math.floor(Math.log10(n));
    const f = n / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}
const titleCase = (s: string) => s.toLowerCase().replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
const categoryText = (category: string, name: string | null) => (category === "OTHER" && name && name.toLowerCase() !== "other" ? `Other: ${name}` : titleCase(category));
const modeLabel = (m: string) => (m === "NEFT" || m === "UPI" ? m : titleCase(m));

type Direction = "up" | "down" | "flat";
type Change = { chip: string; direction: Direction; sentence: string };

/** Income or expenses against last month: a short chip, and a plain sentence. A percentage of nothing is meaningless, so those cases are worded instead. */
function percentChange(curr: number, prev: number, prevLabel: string): Change {
    if (curr === prev) return { chip: "No change", direction: "flat", sentence: `Same as ${prevLabel}` };
    const direction: Direction = curr > prev ? "up" : "down";
    if (prev === 0) return { chip: "New", direction, sentence: `Up from nothing in ${prevLabel}` };
    const pct = Math.abs(((curr - prev) / prev) * 100);
    const text = pct >= 10 ? String(Math.round(pct)) : pct.toFixed(1);
    return { chip: `${text}%`, direction, sentence: `${text}% ${direction === "up" ? "more" : "less"} than ${prevLabel}` };
}
/** A balance can cross zero, so its change is shown in rupees rather than a percentage. */
function moneyChange(curr: number, prev: number, prevLabel: string): Change {
    if (curr === prev) return { chip: "No change", direction: "flat", sentence: `Same as ${prevLabel}` };
    const diff = inr(Math.abs(curr - prev));
    return { chip: diff, direction: curr > prev ? "up" : "down", sentence: `${diff} ${curr > prev ? "better" : "worse"} than ${prevLabel}` };
}
const ARROW = { up: "↑", down: "↓", flat: "" } as const;

const INCOME_BAR = "bg-green-500";
const EXPENSE_BAR = "bg-red-400";
const CHART_MONTHS = 6;

type TxnKind = "income" | "expense";
type Txn = { id: string; date: string; createdAt: string; label: string; detail: string; mode: string; amount: number; kind: TxnKind };

const card = "bg-white rounded-xl shadow-md p-6";
const selectClass = "px-3 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none text-sm text-gray-700";

export default function AnalysisPage() {
    const [selectedMonth, setSelectedMonth] = useState(currentMonth);
    const [selectedYear, setSelectedYear] = useState(currentYear);
    const [entryFilter, setEntryFilter] = useState<"all" | TxnKind>("all");
    const [entryPage, setEntryPage] = useState(1);
    const [hovered, setHovered] = useState<string | null>(null);

    const selected: Ym = { y: selectedYear, m: selectedMonth };
    const label = `${monthName(selected)} ${selectedYear}`;
    const prev = shiftYm(selected, -1);
    const prevLabel = prev.y === selected.y ? monthName(prev) : `${monthName(prev)} ${prev.y}`;
    const isCurrent = selectedMonth === currentMonth && selectedYear === currentYear;

    // The chart reads the same P&L endpoint as the headline, one call per month, so bars and totals always agree.
    const months = Array.from({ length: CHART_MONTHS }, (_, i) => shiftYm(selected, i - (CHART_MONTHS - 1)));
    const q0 = useGetProfitAndLossQuery({ month: months[0].m, year: months[0].y });
    const q1 = useGetProfitAndLossQuery({ month: months[1].m, year: months[1].y });
    const q2 = useGetProfitAndLossQuery({ month: months[2].m, year: months[2].y });
    const q3 = useGetProfitAndLossQuery({ month: months[3].m, year: months[3].y });
    const prevQ = useGetProfitAndLossQuery({ month: months[4].m, year: months[4].y });
    const currentQ = useGetProfitAndLossQuery({ month: months[5].m, year: months[5].y });
    const trendQs = [q0, q1, q2, q3, prevQ, currentQ];
    const incQ = useGetIncomesQuery();
    const expQ = useGetExpensesQuery();
    const incomes = incQ.data ?? [];
    const expenses = expQ.data ?? [];

    const currentPL = currentQ.data;
    const prevPL = prevQ.data;
    const loadingCurrent = currentQ.isLoading;
    const recordsLoading = incQ.isLoading || expQ.isLoading;
    const trendLoading = trendQs.some((q) => q.isLoading);

    const all = [...trendQs, incQ, expQ];
    const failed = all.some((q) => q.isError);
    const refreshAll = () => all.forEach((q) => q.refetch());

    const selectMonthYear = (ym: Ym) => {
        setSelectedMonth(ym.m);
        setSelectedYear(ym.y);
        setEntryPage(1);
    };

    const hasPrev = !!currentPL && !!prevPL;
    const incomeChange = hasPrev ? percentChange(currentPL.totalIncome, prevPL.totalIncome, prevLabel) : null;
    const expenseChange = hasPrev ? percentChange(currentPL.totalExpenses, prevPL.totalExpenses, prevLabel) : null;
    const netChange = hasPrev ? moneyChange(currentPL.netBalance, prevPL.netBalance, prevLabel) : null;

    const income = currentPL?.totalIncome ?? 0;
    const spent = currentPL?.totalExpenses ?? 0;
    const spentPct = income > 0 ? Math.round((spent / income) * 100) : spent > 0 ? 100 : 0;

    const trend = months.map((ym, i) => ({
        ym,
        key: ymKey(ym),
        income: trendQs[i].data?.totalIncome ?? 0,
        expense: trendQs[i].data?.totalExpenses ?? 0,
    }));
    const ceiling = niceCeil(Math.max(...trend.map((t) => Math.max(t.income, t.expense))));

    // Category breakdown and entries for the selected month, from the recorded entries.
    const selKey = ymKey(selected);
    const monthIncomes = incomes.filter((r) => r.date.slice(0, 7) === selKey);
    const monthExpenses = expenses.filter((r) => r.date.slice(0, 7) === selKey);
    const groupBy = (rows: { amount: number; name: string }[]) => {
        const map = new Map<string, number>();
        for (const r of rows) map.set(r.name, (map.get(r.name) ?? 0) + r.amount);
        const sorted = [...map.entries()].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount);
        // Keep the list short: anything past the fifth category folds into "Everything else".
        if (sorted.length <= 6) return sorted;
        return [...sorted.slice(0, 5), { name: "Everything else", amount: sorted.slice(5).reduce((n, r) => n + r.amount, 0) }];
    };
    // Breakdowns group by category; an "Other" entry's own description is shown with the entry below.
    const incomeCats = groupBy(monthIncomes.map((r) => ({ amount: r.amount, name: titleCase(r.category) })));
    const expenseCats = groupBy(monthExpenses.map((r) => ({ amount: r.amount, name: titleCase(r.category) })));
    const monthIncomeTotal = monthIncomes.reduce((n, r) => n + r.amount, 0);
    const monthExpenseTotal = monthExpenses.reduce((n, r) => n + r.amount, 0);

    const allEntries: Txn[] = [
        ...monthIncomes.map((r) => ({
            id: `i-${r.id}`, date: r.date, createdAt: r.createdAt, label: r.source,
            detail: categoryText(r.category, r.categoryName), mode: r.paymentMode, amount: r.amount, kind: "income" as const,
        })),
        ...monthExpenses.map((r) => ({
            id: `e-${r.id}`, date: r.date, createdAt: r.createdAt, label: r.reason,
            detail: [r.partyName, categoryText(r.category, r.categoryName)].filter(Boolean).join(" · "), mode: r.paymentMode, amount: r.amount, kind: "expense" as const,
        })),
    ].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
    const entries = allEntries.filter((t) => entryFilter === "all" || t.kind === entryFilter);
    const { pageCount: entryPages, current: entryCurrent, pageRows: entryRows } = paginate(entries, entryPage);
    const refreshing = all.some((q) => q.isFetching && !q.isLoading);
    // Green while spending is well under income, orange as it nears it, red once it passes it.
    const meterColor = spentPct >= 100 ? "bg-red-500" : spentPct > 80 ? "bg-orange-400" : "bg-green-500";

    return (
        <div className="space-y-8">
            {/* Header */}
            <div className="flex flex-wrap justify-between items-center gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-gray-800">Financial Analysis</h1>
                    <p className="text-gray-500 mt-1">Monthly income and expense reports</p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                    <Calendar className="text-gray-400" size={20} aria-hidden="true" />
                    <label htmlFor="analysis-month" className="sr-only">Month</label>
                    <select
                        id="analysis-month"
                        value={selectedMonth}
                        onChange={(e) => { setSelectedMonth(Number(e.target.value)); setEntryPage(1); }}
                        className={selectClass}
                    >
                        {MONTHS.map(m => (
                            <option key={m.value} value={m.value}>{m.label}</option>
                        ))}
                    </select>
                    <label htmlFor="analysis-year" className="sr-only">Year</label>
                    <select
                        id="analysis-year"
                        value={selectedYear}
                        onChange={(e) => { setSelectedYear(Number(e.target.value)); setEntryPage(1); }}
                        className={selectClass}
                    >
                        {[...new Set([...YEARS, selectedYear])].sort().map(y => (
                            <option key={y} value={y}>{y}</option>
                        ))}
                    </select>
                    {!isCurrent && (
                        <button type="button" onClick={() => selectMonthYear({ y: currentYear, m: currentMonth })} className="px-3 py-2 text-sm font-semibold text-amber-700 rounded-lg hover:bg-amber-50 transition-colors">
                            This month
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={refreshAll}
                        disabled={refreshing || loadingCurrent}
                        className="inline-flex items-center gap-2 px-3 py-2 border border-gray-200 bg-white rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors disabled:cursor-wait disabled:opacity-60"
                    >
                        <RefreshCw size={15} aria-hidden="true" className={refreshing ? "animate-spin" : ""} />
                        Refresh
                    </button>
                </div>
            </div>

            {failed && (
                <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                    <span>Some figures couldn&apos;t be loaded. It might be a temporary problem — try again in a moment.</span>
                    <button type="button" onClick={refreshAll} className="px-4 py-1.5 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-medium">
                        Try again
                    </button>
                </div>
            )}

            {loadingCurrent ? (
                <div className="flex justify-center py-20">
                    <Loader2 className="w-10 h-10 animate-spin text-amber-500" />
                </div>
            ) : currentPL ? (
                <>
                    {/* Summary Cards */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        {/* Total Income */}
                        <div className="bg-white rounded-xl shadow-md p-6 border-l-4 border-green-500">
                            <div className="flex items-center justify-between mb-4">
                                <div className="p-3 rounded-lg bg-green-50">
                                    <TrendingUp size={24} className="text-green-600" />
                                </div>
                                {incomeChange && (
                                    <div className={`flex items-center gap-1 text-sm font-medium ${incomeChange.direction === 'down' ? 'text-red-600' : 'text-green-600'}`}>
                                        {ARROW[incomeChange.direction]} {incomeChange.chip}
                                    </div>
                                )}
                            </div>
                            <p className="text-gray-600 text-sm font-medium">Total Income</p>
                            <h2 className="text-3xl lg:text-2xl xl:text-3xl font-bold mt-2 text-gray-800">
                                {inr(currentPL.totalIncome)}
                            </h2>
                            <p className="text-gray-500 text-xs mt-2">{incomeChange ? incomeChange.sentence : "vs previous month"}</p>
                        </div>

                        {/* Total Expenses */}
                        <div className="bg-white rounded-xl shadow-md p-6 border-l-4 border-red-500">
                            <div className="flex items-center justify-between mb-4">
                                <div className="p-3 rounded-lg bg-red-50">
                                    <TrendingDown size={24} className="text-red-600" />
                                </div>
                                {expenseChange && (
                                    <div className={`flex items-center gap-1 text-sm font-medium ${expenseChange.direction === 'down' ? 'text-green-600' : expenseChange.direction === 'up' ? 'text-red-600' : 'text-gray-500'}`}>
                                        {ARROW[expenseChange.direction]} {expenseChange.chip}
                                    </div>
                                )}
                            </div>
                            <p className="text-gray-600 text-sm font-medium">Total Expenses</p>
                            <h2 className="text-3xl lg:text-2xl xl:text-3xl font-bold mt-2 text-gray-800">
                                {inr(currentPL.totalExpenses)}
                            </h2>
                            <p className="text-gray-500 text-xs mt-2">{expenseChange ? expenseChange.sentence : "vs previous month"}</p>
                        </div>

                        {/* Net Balance */}
                        <div className={`bg-white rounded-xl shadow-md p-6 border-l-4 ${currentPL.netBalance >= 0 ? 'border-blue-500' : 'border-amber-500'}`}>
                            <div className="flex items-center justify-between mb-4">
                                <div className={`p-3 rounded-lg ${currentPL.netBalance >= 0 ? 'bg-blue-50' : 'bg-amber-50'}`}>
                                    <DollarSign size={24} className={currentPL.netBalance >= 0 ? 'text-blue-600' : 'text-amber-600'} />
                                </div>
                                {netChange && (
                                    <div className={`flex items-center gap-1 text-sm font-medium ${netChange.direction === 'down' ? 'text-red-600' : netChange.direction === 'up' ? 'text-green-600' : 'text-gray-500'}`}>
                                        {ARROW[netChange.direction]} {netChange.chip}
                                    </div>
                                )}
                            </div>
                            <p className="text-gray-600 text-sm font-medium">Net Balance (P&L)</p>
                            <h2 className={`text-3xl lg:text-2xl xl:text-3xl font-bold mt-2 ${currentPL.netBalance >= 0 ? 'text-blue-600' : 'text-amber-600'}`}>
                                {inr(currentPL.netBalance)}
                            </h2>
                            <p className="text-gray-500 text-xs mt-2">
                                {currentPL.netBalance >= 0 ? 'Profit' : 'Loss'}{netChange ? ` · ${netChange.sentence}` : " · vs previous month"}
                            </p>
                        </div>
                    </div>

                    {/* Month Info */}
                    <div className="bg-amber-50 border-l-4 border-amber-500 p-4 rounded-md">
                        <p className="text-sm text-amber-800">
                            Showing data for <strong>{label}</strong> — filtered from Income and Expense records.{" "}
                            {income === 0 && spent === 0
                                ? `Nothing recorded for ${label}.`
                                : spent > income
                                    ? `Spending was ${inr(spent - income)} more than income in ${monthName(selected)}.`
                                    : `${spentPct}% of ${monthName(selected)}'s income was spent.`}
                        </p>
                        <div
                            role="meter"
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={Math.min(spentPct, 100)}
                            aria-label={`Share of ${monthName(selected)} income spent`}
                            className="mt-3 h-2 w-full overflow-hidden rounded-full bg-amber-200/60"
                        >
                            <div className={`h-full rounded-full ${meterColor} transition-[width] duration-500`} style={{ width: `${Math.min(spentPct, 100)}%` }} />
                        </div>
                    </div>
                </>
            ) : failed ? null : (
                <div className="text-center py-12 text-gray-500">
                    No data available for {label}.
                </div>
            )}

            {/* Six-month trend */}
            <div className={card}>
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                    <h2 className="text-lg font-bold text-gray-800">Last six months</h2>
                    <ul className="flex items-center gap-4 text-sm text-gray-600">
                        <li className="flex items-center gap-2">
                            <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-sm ${INCOME_BAR}`} />
                            Income
                        </li>
                        <li className="flex items-center gap-2">
                            <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-sm ${EXPENSE_BAR}`} />
                            Expenses
                        </li>
                    </ul>
                </div>
                <div className="pt-6">
                    {trendLoading ? (
                        <div aria-hidden="true" className="h-56 w-full rounded bg-gray-100 animate-pulse" />
                    ) : (
                        <>
                            <div className="flex">
                                {/* Y axis */}
                                <div aria-hidden="true" className="relative h-48 w-12 shrink-0 text-right text-xs text-gray-500 sm:w-14">
                                    {[1, 0.5, 0].map((f) => (
                                        <span key={f} className="absolute right-2 -translate-y-1/2 sm:right-3" style={{ top: `${(1 - f) * 100}%` }}>
                                            {shortInr(ceiling * f)}
                                        </span>
                                    ))}
                                </div>
                                <div className="relative min-w-0 flex-1">
                                    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-48">
                                        {[0, 0.5, 1].map((f) => (
                                            <span key={f} className={`absolute inset-x-0 border-t ${f === 1 ? "border-gray-300" : "border-dashed border-gray-200"}`} style={{ top: `${f * 100}%` }} />
                                        ))}
                                    </div>
                                    <div className="relative flex">
                                        {trend.map((t, i) => {
                                            const active = t.key === selKey;
                                            const showYear = i === 0 || t.ym.m === 1;
                                            return (
                                                <div key={t.key} className="relative min-w-0 flex-1">
                                                    <button
                                                        type="button"
                                                        onClick={() => selectMonthYear(t.ym)}
                                                        onMouseEnter={() => setHovered(t.key)}
                                                        onMouseLeave={() => setHovered(null)}
                                                        onFocus={() => setHovered(t.key)}
                                                        onBlur={() => setHovered(null)}
                                                        aria-pressed={active}
                                                        aria-label={`${monthName(t.ym)} ${t.ym.y}: income ${inr(t.income)}, expenses ${inr(t.expense)}`}
                                                        className={`group relative block w-full rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${active ? "bg-amber-50" : "hover:bg-gray-50"}`}
                                                    >
                                                        <span className="relative flex h-48 items-end justify-center gap-0.5">
                                                            {[
                                                                { v: t.income, cls: INCOME_BAR },
                                                                { v: t.expense, cls: EXPENSE_BAR },
                                                            ].map((b, j) => (
                                                                <span
                                                                    key={j}
                                                                    aria-hidden="true"
                                                                    className={`block w-2.5 rounded-t sm:w-5 ${b.cls}`}
                                                                    style={{ height: b.v > 0 ? `max(2px, ${(b.v / ceiling) * 100}%)` : 0 }}
                                                                />
                                                            ))}
                                                        </span>
                                                        <span className={`relative block pb-1 pt-2 text-center text-xs ${active ? "font-semibold text-gray-900" : "text-gray-500"}`}>
                                                            {monthName(t.ym, "short")}
                                                            {showYear && <span className="block font-normal text-gray-500">{t.ym.y}</span>}
                                                        </span>
                                                    </button>
                                                    {hovered === t.key && (
                                                        <div
                                                            role="presentation"
                                                            // Sits just above the taller of the two bars (the plot is 12rem tall).
                                                            style={{ top: `calc(${(1 - Math.max(t.income, t.expense) / ceiling) * 12}rem - 0.5rem)` }}
                                                            className={`pointer-events-none absolute z-20 w-44 -translate-y-full rounded-lg bg-gray-900 px-3 py-2 text-xs text-white shadow-lg ${i === 0 ? "left-0" : i === trend.length - 1 ? "right-0" : "left-1/2 -translate-x-1/2"}`}
                                                        >
                                                            <p className="font-semibold">{monthName(t.ym)} {t.ym.y}</p>
                                                            <dl className="mt-1.5 space-y-1">
                                                                <div className="flex items-center justify-between gap-3">
                                                                    <dt className="flex items-center gap-1.5 text-gray-300"><span className={`h-2 w-2 rounded-sm ${INCOME_BAR}`} />Income</dt>
                                                                    <dd>{inr(t.income)}</dd>
                                                                </div>
                                                                <div className="flex items-center justify-between gap-3">
                                                                    <dt className="flex items-center gap-1.5 text-gray-300"><span className={`h-2 w-2 rounded-sm ${EXPENSE_BAR}`} />Expenses</dt>
                                                                    <dd>{inr(t.expense)}</dd>
                                                                </div>
                                                                <div className="flex items-center justify-between gap-3 border-t border-white/15 pt-1">
                                                                    <dt className="text-gray-300">Net</dt>
                                                                    <dd>{inr(t.income - t.expense)}</dd>
                                                                </div>
                                                            </dl>
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>
                            <p className="mt-3 text-xs text-gray-500">Select a month to see its figures.</p>
                        </>
                    )}
                </div>
            </div>

            {/* Category breakdown */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className={card}>
                    <h2 className="text-lg font-bold text-gray-800">Income by category</h2>
                    <p className="text-sm text-gray-500 mb-4">From the income entries recorded this month.</p>
                    <CategoryBreakdown rows={incomeCats} total={monthIncomeTotal} barClass={INCOME_BAR} loading={recordsLoading} empty={`No income was recorded in ${label}.`} />
                </div>
                <div className={card}>
                    <h2 className="text-lg font-bold text-gray-800">Expenses by category</h2>
                    <p className="text-sm text-gray-500 mb-4">From the expense entries recorded this month.</p>
                    <CategoryBreakdown rows={expenseCats} total={monthExpenseTotal} barClass={EXPENSE_BAR} loading={recordsLoading} empty={`No expenses were recorded in ${label}.`} />
                </div>
            </div>

            {/* Entries */}
            <div className="bg-white rounded-xl shadow-md overflow-hidden border-t-4 border-amber-500">
                <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-gray-100">
                    <h2 className="text-lg font-bold text-gray-800">Entries in {monthName(selected)}</h2>
                    <PillRow label="Show entries">
                        <Pill active={entryFilter === "all"} onClick={() => { setEntryFilter("all"); setEntryPage(1); }} count={recordsLoading ? "…" : allEntries.length}>All</Pill>
                        <Pill active={entryFilter === "income"} onClick={() => { setEntryFilter("income"); setEntryPage(1); }} count={recordsLoading ? "…" : monthIncomes.length}>Income</Pill>
                        <Pill active={entryFilter === "expense"} onClick={() => { setEntryFilter("expense"); setEntryPage(1); }} count={recordsLoading ? "…" : monthExpenses.length}>Expenses</Pill>
                    </PillRow>
                </div>
                {recordsLoading ? (
                    <div className="flex justify-center py-10">
                        <Loader2 className="w-6 h-6 animate-spin text-amber-500" />
                    </div>
                ) : entries.length === 0 ? (
                    <p className="p-8 text-center text-gray-500">
                        {entryFilter === "income" ? `No income was recorded in ${label}.` : entryFilter === "expense" ? `No expenses were recorded in ${label}.` : `Nothing was recorded in ${label}.`}
                    </p>
                ) : (
                    <>
                    {/* Phones: one entry per row */}
                    <ul className="divide-y divide-gray-100 lg:hidden">
                        {entryRows.map((t) => (
                            <li key={t.id} className="flex items-start justify-between gap-3 px-4 py-3">
                                <div className="min-w-0">
                                    <Link href={t.kind === "income" ? "/accounts/income" : "/accounts/expenses"} className="font-medium text-gray-900 hover:text-amber-700 hover:underline">
                                        {t.label}
                                    </Link>
                                    <p className="mt-0.5 text-sm text-gray-600">{t.detail}</p>
                                    <p className="mt-0.5 text-xs text-gray-500">
                                        {new Date(`${t.date.slice(0, 10)}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })} · {modeLabel(t.mode)} · {t.kind === "income" ? "Income" : "Expense"}
                                    </p>
                                </div>
                                <p className={`shrink-0 font-bold ${t.kind === "income" ? "text-green-600" : "text-red-600"}`}>
                                    <span className="sr-only">{t.kind === "income" ? "Income " : "Expense "}</span>
                                    {t.kind === "income" ? "+" : "−"}{inr(t.amount)}
                                </p>
                            </li>
                        ))}
                    </ul>
                    <div className="relative hidden overflow-x-auto lg:block">
                        <table className="w-full">
                            <thead className="bg-gray-50 border-b border-gray-200">
                                <tr>
                                    <th className="text-left p-4 font-semibold text-gray-700 max-md:whitespace-nowrap!">Date</th>
                                    <th className="text-left p-4 font-semibold text-gray-700 max-md:whitespace-nowrap!">Entry</th>
                                    <th className="text-left p-4 font-semibold text-gray-700 max-md:whitespace-nowrap!">Type</th>
                                    <th className="text-left p-4 font-semibold text-gray-700 max-md:whitespace-nowrap!">Paid By</th>
                                    <th className="text-right p-4 font-semibold text-gray-700 max-md:whitespace-nowrap!">Amount</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {entryRows.map((t) => (
                                    <tr key={t.id} className="hover:bg-gray-50 transition-colors">
                                        <td className="p-4 text-sm text-gray-600 max-md:whitespace-nowrap!">
                                            {new Date(`${t.date.slice(0, 10)}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                                        </td>
                                        <td className="p-4 min-w-[180px]">
                                            <Link href={t.kind === "income" ? "/accounts/income" : "/accounts/expenses"} className="text-sm font-medium text-gray-900 hover:text-amber-700 hover:underline">
                                                {t.label}
                                            </Link>
                                            <p className="text-xs text-gray-500">{t.detail}</p>
                                        </td>
                                        <td className="p-4 max-md:whitespace-nowrap!">
                                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${t.kind === "income" ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`}>
                                                {t.kind === "income" ? "Income" : "Expense"}
                                            </span>
                                        </td>
                                        <td className="p-4 text-sm text-gray-600 max-md:whitespace-nowrap!">{modeLabel(t.mode)}</td>
                                        <td className={`p-4 text-sm font-bold text-right max-md:whitespace-nowrap! ${t.kind === "income" ? "text-green-600" : "text-red-600"}`}>
                                            <span className="sr-only">{t.kind === "income" ? "Income " : "Expense "}</span>
                                            {t.kind === "income" ? "+" : "−"}{inr(t.amount)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    </>
                )}
                {!recordsLoading && entries.length > 0 && <Pager total={entries.length} page={entryCurrent} pageCount={entryPages} onPage={setEntryPage} />}
                <div className="flex flex-wrap gap-x-6 gap-y-2 border-t border-gray-100 px-6 py-3 text-sm font-semibold">
                    <Link href="/accounts/income" className="text-amber-700 hover:underline">Open income</Link>
                    <Link href="/accounts/expenses" className="text-amber-700 hover:underline">Open expenses</Link>
                </div>
            </div>
        </div>
    );
}

function CategoryBreakdown({ rows, total, barClass, loading, empty }: { rows: { name: string; amount: number }[]; total: number; barClass: string; loading: boolean; empty: string }) {
    if (loading)
        return (
            <div aria-hidden="true" className="space-y-4">
                {[0, 1, 2].map((i) => <div key={i} className="h-8 w-full rounded bg-gray-100 animate-pulse" />)}
            </div>
        );
    if (rows.length === 0) return <p className="text-sm text-gray-500">{empty}</p>;
    const max = rows[0].amount;
    return (
        <ul className="space-y-4">
            {rows.map((r) => (
                <li key={r.name}>
                    <div className="flex items-baseline justify-between gap-4 text-sm">
                        <span className="min-w-0 truncate text-gray-700">{r.name}</span>
                        <span className="shrink-0">
                            <span className="font-semibold text-gray-900">{inr(r.amount)}</span>
                            <span className="ml-2 inline-block w-10 text-right text-gray-500">{total > 0 ? Math.round((r.amount / total) * 100) : 0}%</span>
                        </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-gray-100">
                        <div className={`h-full rounded-full ${barClass}`} style={{ width: `${Math.max((r.amount / max) * 100, 1)}%` }} />
                    </div>
                </li>
            ))}
        </ul>
    );
}
