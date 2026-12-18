"use client";

import { useState } from "react";
import { TrendingUp, TrendingDown, DollarSign, Calendar, Loader2, Filter, Receipt, ChevronLeft, ChevronRight, RefreshCw, BarChart3, PieChart } from "lucide-react";
import { useGetProfitAndLossQuery } from "@/redux/api/accountsApi";
import { useGetSuperAdminExpensesQuery, useGetSuperAdminIncomesQuery } from "@/redux/api/superAdminApi";

const MONTHS = [
    { value: 1, label: "January" },
    { value: 2, label: "February" },
    { value: 3, label: "March" },
    { value: 4, label: "April" },
    { value: 5, label: "May" },
    { value: 6, label: "June" },
    { value: 7, label: "July" },
    { value: 8, label: "August" },
    { value: 9, label: "September" },
    { value: 10, label: "October" },
    { value: 11, label: "November" },
    { value: 12, label: "December" },
];

const now = new Date();
const currentYear = now.getFullYear();
const currentMonth = now.getMonth() + 1;

const PAGE_SIZE = 10;

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const signedInr = (n: number) => `${n < 0 ? "−" : ""}${inr(Math.abs(n))}`;
const titleCase = (s: string) => s.toLowerCase().replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

const modeLabel = (mode: string) => (mode === "NEFT" ? "NEFT" : titleCase(mode));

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

type Ym = { y: number; m: number }; // m is 1–12
const ymKey = ({ y, m }: Ym) => `${y}-${String(m).padStart(2, "0")}`;
const shiftYm = ({ y, m }: Ym, by: number): Ym => {
    const d = new Date(y, m - 1 + by, 1);
    return { y: d.getFullYear(), m: d.getMonth() + 1 };
};
const monthName = ({ y, m }: Ym, style: "long" | "short" = "long") => new Date(y, m - 1, 1).toLocaleString("en-IN", { month: style });
const CHART_MONTHS = 6;
const FIRST_YEAR = currentYear - 5;
const LAST_YEAR = currentYear + 1;

// "82% less than October", and whether that is good news. `money` compares amounts instead of percentages (used for the net balance).
function plainChange(curr: number, prev: number, prevLabel: string, upIsGood: boolean, money = false): { text: string; good: boolean | null } {
    if (curr === prev) return { text: `Same as ${prevLabel}`, good: null };
    const up = curr > prev;
    const good = up === upIsGood;
    if (money) return { text: `${inr(Math.abs(curr - prev))} ${up ? "better" : "worse"} than ${prevLabel}`, good };
    if (prev === 0) return { text: `Up from nothing in ${prevLabel}`, good };
    const pct = Math.abs(((curr - prev) / prev) * 100);
    return { text: `${pct >= 10 ? Math.round(pct) : pct.toFixed(1)}% ${up ? "more" : "less"} than ${prevLabel}`, good };
}

// Percentage change against the previous month; null when there is nothing to compare with.
const pctChange = (curr: number, prev: number) => (prev === 0 ? null : ((curr - prev) / Math.abs(prev)) * 100);

type RecordKind = "income" | "expense";
type RecordFilter = "all" | RecordKind;
type LedgerRow = { id: string; date: string; createdAt: string; kind: RecordKind; description: string; category: string; mode: string; amount: number };

// Page numbers to render: first, last, and a window around the current page,
// with 'gap' markers where pages are skipped. Keeps the width constant (max 7 slots).
function getPageItems(current: number, total: number): (number | "gap")[] {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    if (current <= 4) return [1, 2, 3, 4, 5, "gap", total];
    if (current >= total - 3) return [1, "gap", total - 4, total - 3, total - 2, total - 1, total];
    return [1, "gap", current - 1, current, current + 1, "gap", total];
}

/** The plain-language comparison line under a figure; green when the change is good news, red when not. */
function Caption({ change, prefix }: { change: { text: string; good: boolean | null } | null; prefix?: string }) {
    return (
        <p className="text-xs mt-2">
            {prefix && <span className="text-gray-500">{prefix}{change ? " · " : ""}</span>}
            {change ? (
                <span className={change.good === null ? "text-gray-500" : change.good ? "text-green-600" : "text-red-600"}>{change.text}</span>
            ) : (
                !prefix && <span className="text-gray-500">Previous month unavailable</span>
            )}
        </p>
    );
}

function CategoryList({ rows, total, barClass, loading, empty }: { rows: { name: string; amount: number }[]; total: number; barClass: string; loading: boolean; empty: string }) {
    if (loading) {
        return (
            <div className="flex justify-center py-10">
                <div className="w-8 h-8 border-3 border-rose-500 border-t-transparent rounded-full animate-spin" />
            </div>
        );
    }
    if (rows.length === 0) return <p className="p-6 text-sm text-gray-500">{empty}</p>;
    const max = rows[0].amount;
    return (
        <ul className="space-y-4 p-6">
            {rows.map((r) => (
                <li key={r.name}>
                    <div className="flex items-baseline justify-between gap-4 text-sm">
                        <span className="min-w-0 truncate text-gray-700">{r.name}</span>
                        <span className="shrink-0 tabular-nums">
                            <span className="font-semibold text-gray-800">{inr(r.amount)}</span>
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

export default function FinancialOverviewPage() {
    const [selectedMonth, setSelectedMonth] = useState(currentMonth);
    const [selectedYear, setSelectedYear] = useState(currentYear);

    const [recordFilter, setRecordFilter] = useState<RecordFilter>("all");
    const [recordPage, setRecordPage] = useState(1);

    const [hovered, setHovered] = useState<string | null>(null);

    const { data: currentPL, isLoading: loadingCurrent, isError: currentFailed, refetch, isFetching: fetchingCurrent } = useGetProfitAndLossQuery({
        month: selectedMonth,
        year: selectedYear,
    });

    const prevMonth = selectedMonth === 1 ? 12 : selectedMonth - 1;
    const prevYear = selectedMonth === 1 ? selectedYear - 1 : selectedYear;
    const { data: prevPL, refetch: refetchPrev } = useGetProfitAndLossQuery({ month: prevMonth, year: prevYear });

    // null means there is no previous-month figure to compare with, so no percentage is shown.
    const incomeChange = currentPL && prevPL ? pctChange(currentPL.totalIncome, prevPL.totalIncome) : null;
    const expenseChange = currentPL && prevPL ? pctChange(currentPL.totalExpenses, prevPL.totalExpenses) : null;
    const netChange = currentPL && prevPL ? pctChange(currentPL.netBalance, prevPL.netBalance) : null;
    const monthLabel = MONTHS.find(m => m.value === selectedMonth)?.label ?? '';
    const selected: Ym = { y: selectedYear, m: selectedMonth };
    const thisMonth: Ym = { y: currentYear, m: currentMonth };
    const isCurrent = ymKey(selected) === ymKey(thisMonth);
    const prevYm = shiftYm(selected, -1);
    const nextYm = shiftYm(selected, 1);
    const prevLabel = prevYm.y === selected.y ? monthName(prevYm) : `${monthName(prevYm)} ${prevYm.y}`;
    const canGoBack = prevYm.y >= FIRST_YEAR;
    const canGoForward = !isCurrent && nextYm.y <= LAST_YEAR;
    const goTo = (ym: Ym) => {
        setSelectedMonth(ym.m);
        setSelectedYear(ym.y);
        setRecordPage(1);
    };

    // Income and expense entries are kept by Accounts; they are listed here for the selected month, read-only.
    const incomesQ = useGetSuperAdminIncomesQuery();
    const expensesQ = useGetSuperAdminExpensesQuery();
    const monthPrefix = `${selectedYear}-${String(selectedMonth).padStart(2, "0")}`;
    const ledger: LedgerRow[] = [
        ...(incomesQ.data ?? []).filter((r) => r.date.slice(0, 7) === monthPrefix).map((r) => ({
            id: `i-${r.id}`, date: r.date, createdAt: r.createdAt, kind: "income" as const,
            description: r.source, category: r.categoryName || titleCase(r.category), mode: modeLabel(r.paymentMode), amount: r.amount,
        })),
        ...(expensesQ.data ?? []).filter((r) => r.date.slice(0, 7) === monthPrefix).map((r) => ({
            id: `e-${r.id}`, date: r.date, createdAt: r.createdAt, kind: "expense" as const,
            description: r.reason, category: r.partyName || r.categoryName || titleCase(r.category), mode: modeLabel(r.paymentMode), amount: r.amount,
        })),
    ]
        .filter((r) => recordFilter === "all" || r.kind === recordFilter)
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

    // Six-month trend ending at the selected month, and the selected month's split by category.
    const sumBy = (rows: { date: string; amount: number }[]) => {
        const map = new Map<string, number>();
        for (const r of rows) map.set(r.date.slice(0, 7), (map.get(r.date.slice(0, 7)) ?? 0) + r.amount);
        return map;
    };
    const incByMonth = sumBy(incomesQ.data ?? []);
    const expByMonth = sumBy(expensesQ.data ?? []);
    const trend = Array.from({ length: CHART_MONTHS }, (_, i) => {
        const ym = shiftYm(selected, i - (CHART_MONTHS - 1));
        const key = ymKey(ym);
        return { ym, key, income: incByMonth.get(key) ?? 0, expense: expByMonth.get(key) ?? 0 };
    });
    const ceiling = niceCeil(Math.max(...trend.map((t) => Math.max(t.income, t.expense))));
    const groupBy = (rows: { amount: number; name: string }[]) => {
        const map = new Map<string, number>();
        for (const r of rows) map.set(r.name, (map.get(r.name) ?? 0) + r.amount);
        const sorted = [...map.entries()].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount);
        // Keep the list short: anything past the fifth category folds into "Everything else".
        if (sorted.length <= 6) return sorted;
        return [...sorted.slice(0, 5), { name: "Everything else", amount: sorted.slice(5).reduce((n, r) => n + r.amount, 0) }];
    };
    const monthIncomes = (incomesQ.data ?? []).filter((r) => r.date.slice(0, 7) === monthPrefix);
    const monthExpenses = (expensesQ.data ?? []).filter((r) => r.date.slice(0, 7) === monthPrefix);
    const incomeCats = groupBy(monthIncomes.map((r) => ({ amount: r.amount, name: r.categoryName || titleCase(r.category) })));
    const expenseCats = groupBy(monthExpenses.map((r) => ({ amount: r.amount, name: r.categoryName || titleCase(r.category) })));
    const monthIncomeTotal = monthIncomes.reduce((n, r) => n + r.amount, 0);
    const monthExpenseTotal = monthExpenses.reduce((n, r) => n + r.amount, 0);

    const refreshing = [fetchingCurrent, incomesQ.isFetching, expensesQ.isFetching].some(Boolean) && !loadingCurrent && !incomesQ.isLoading && !expensesQ.isLoading;
    const refreshAll = () => {
        refetch();
        refetchPrev();
        incomesQ.refetch();
        expensesQ.refetch();
    };
    const updatedAt = incomesQ.fulfilledTimeStamp
        ? new Date(incomesQ.fulfilledTimeStamp).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })
        : null;

    const income = currentPL?.totalIncome ?? 0;
    const spent = currentPL?.totalExpenses ?? 0;
    const spentPct = income > 0 ? Math.round((spent / income) * 100) : spent > 0 ? 100 : 0;
    const barPct = Math.min(spentPct, 100);
    const meterColor = spentPct >= 100 ? "bg-red-500" : spentPct > 80 ? "bg-amber-500" : "bg-emerald-500";

    const recordsLoading = incomesQ.isLoading || expensesQ.isLoading;
    const recordsFailed = incomesQ.isError || expensesQ.isError;
    const recordPages = Math.max(1, Math.ceil(ledger.length / PAGE_SIZE));
    const currentRecordPage = Math.min(recordPage, recordPages);
    const pageRows = ledger.slice((currentRecordPage - 1) * PAGE_SIZE, currentRecordPage * PAGE_SIZE);
    const pageItems = getPageItems(currentRecordPage, recordPages);

    return (
        <div className="space-y-8">
            {/* Header */}
            <div className="flex flex-wrap justify-between items-center gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-gray-800">Financial Overview</h1>
                    <p className="text-gray-500 mt-1">View-only access to profit & loss reports</p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                    <Calendar className="text-gray-500" size={20} />
                    <button
                        type="button"
                        onClick={() => goTo(prevYm)}
                        disabled={!canGoBack}
                        aria-label={`Show ${prevLabel}`}
                        className="inline-flex h-10 w-10 items-center justify-center border border-gray-200 rounded-lg text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                        <ChevronLeft size={18} />
                    </button>
                    <select
                        value={selectedMonth}
                        aria-label="Month"
                        onChange={(e) => { setSelectedMonth(Number(e.target.value)); setRecordPage(1); }}
                        className="min-h-10 px-3 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:border-rose-500 outline-none text-sm text-gray-700"
                    >
                        {MONTHS.map(m => (
                            <option key={m.value} value={m.value}>{m.label}</option>
                        ))}
                    </select>
                    <select
                        value={selectedYear}
                        aria-label="Year"
                        onChange={(e) => { setSelectedYear(Number(e.target.value)); setRecordPage(1); }}
                        className="min-h-10 px-3 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:border-rose-500 outline-none text-sm text-gray-700"
                    >
                        {Array.from({ length: LAST_YEAR - FIRST_YEAR + 1 }, (_, index) => FIRST_YEAR + index).map(y => (
                            <option key={y} value={y}>{y}</option>
                        ))}
                    </select>
                    <button
                        type="button"
                        onClick={() => goTo(nextYm)}
                        disabled={!canGoForward}
                        aria-label="Show next month"
                        className="inline-flex h-10 w-10 items-center justify-center border border-gray-200 rounded-lg text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                        <ChevronRight size={18} />
                    </button>
                    {!isCurrent && (
                        <button
                            type="button"
                            onClick={() => goTo(thisMonth)}
                            className="px-3 py-2 text-sm font-medium text-rose-600 rounded-lg hover:bg-rose-50 transition-colors"
                        >
                            This month
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={refreshAll}
                        disabled={refreshing || loadingCurrent}
                        className="inline-flex min-h-10 items-center gap-2 px-3 py-2 border border-gray-200 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors disabled:cursor-wait disabled:opacity-70"
                    >
                        <RefreshCw size={16} aria-hidden="true" className={refreshing ? "animate-spin" : ""} />
                        Refresh
                    </button>
                </div>
            </div>
            {(refreshing || updatedAt) && (
                <p aria-live="polite" className="-mt-5 text-right text-xs text-gray-500 tabular-nums">
                    {refreshing ? "Refreshing figures…" : `Updated at ${updatedAt}`}
                </p>
            )}

            {/* Info Banner */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <div className="flex items-start space-x-3">
                    <DollarSign className="text-blue-600 mt-0.5 shrink-0" size={20} />
                    <div>
                        <p className="text-sm font-semibold text-blue-800">Read-Only Access</p>
                        <p className="text-sm text-blue-700 mt-1">
                            You have view-only access to financial data. To make changes, please contact the Accounts department.
                        </p>
                    </div>
                </div>
            </div>

            {loadingCurrent ? (
                <div className="flex justify-center py-20">
                    <Loader2 className="w-10 h-10 animate-spin text-rose-500" />
                </div>
            ) : currentFailed ? (
                <div role="alert" className="text-center py-12">
                    <p className="text-gray-700 font-medium">The financial figures couldn&apos;t be loaded.</p>
                    <p className="text-gray-500 text-sm mt-1">It might be a temporary problem — try again in a moment.</p>
                    <button
                        onClick={() => refetch()}
                        className="mt-4 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 font-medium text-sm"
                    >
                        Try again
                    </button>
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
                                {incomeChange !== null ? (
                                    <div className={`flex items-center gap-1 text-sm font-medium ${incomeChange >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                        {incomeChange >= 0 ? '↑' : '↓'} {Math.abs(incomeChange).toFixed(1)}%
                                    </div>
                                ) : (
                                    <div className="text-sm font-medium text-gray-500">—</div>
                                )}
                            </div>
                            <p className="text-gray-600 text-sm font-medium">Total Income</p>
                            <h2 className="text-3xl lg:text-2xl xl:text-3xl font-bold mt-2 text-gray-800">
                                {inr(currentPL.totalIncome)}
                            </h2>
                            <Caption change={prevPL ? plainChange(currentPL.totalIncome, prevPL.totalIncome, prevLabel, true) : null} />
                        </div>

                        {/* Total Expenses */}
                        <div className="bg-white rounded-xl shadow-md p-6 border-l-4 border-red-500">
                            <div className="flex items-center justify-between mb-4">
                                <div className="p-3 rounded-lg bg-red-50">
                                    <TrendingDown size={24} className="text-red-600" />
                                </div>
                                {expenseChange !== null ? (
                                    <div className={`flex items-center gap-1 text-sm font-medium ${expenseChange >= 0 ? 'text-red-600' : 'text-green-600'}`}>
                                        {expenseChange >= 0 ? '↑' : '↓'} {Math.abs(expenseChange).toFixed(1)}%
                                    </div>
                                ) : (
                                    <div className="text-sm font-medium text-gray-500">—</div>
                                )}
                            </div>
                            <p className="text-gray-600 text-sm font-medium">Total Expenses</p>
                            <h2 className="text-3xl lg:text-2xl xl:text-3xl font-bold mt-2 text-gray-800">
                                {inr(currentPL.totalExpenses)}
                            </h2>
                            <Caption change={prevPL ? plainChange(currentPL.totalExpenses, prevPL.totalExpenses, prevLabel, false) : null} />
                        </div>

                        {/* Net Balance */}
                        <div className={`bg-white rounded-xl shadow-md p-6 border-l-4 ${currentPL.netBalance >= 0 ? 'border-blue-500' : 'border-amber-500'}`}>
                            <div className="flex items-center justify-between mb-4">
                                <div className={`p-3 rounded-lg ${currentPL.netBalance >= 0 ? 'bg-blue-50' : 'bg-amber-50'}`}>
                                    <DollarSign size={24} className={currentPL.netBalance >= 0 ? 'text-blue-600' : 'text-amber-600'} />
                                </div>
                                {netChange !== null ? (
                                    <div className={`flex items-center gap-1 text-sm font-medium ${netChange >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                        {netChange >= 0 ? '↑' : '↓'} {Math.abs(netChange).toFixed(1)}%
                                    </div>
                                ) : (
                                    <div className="text-sm font-medium text-gray-500">—</div>
                                )}
                            </div>
                            <p className="text-gray-600 text-sm font-medium">Net Balance (P&L)</p>
                            <h2 className={`text-3xl lg:text-2xl xl:text-3xl font-bold mt-2 ${currentPL.netBalance >= 0 ? 'text-blue-600' : 'text-amber-600'}`}>
                                {signedInr(currentPL.netBalance)}
                            </h2>
                            <Caption
                                prefix={currentPL.netBalance >= 0 ? 'Profit' : 'Loss'}
                                change={prevPL ? plainChange(currentPL.netBalance, prevPL.netBalance, prevLabel, true, true) : null}
                            />
                        </div>
                    </div>

                    {/* Month Info */}
                    <div className="bg-rose-50 border-l-4 border-rose-500 p-4 rounded-md">
                        <p className="text-sm text-rose-800">
                            Showing data for <strong>{monthLabel} {selectedYear}</strong> — filtered from Income and Expense records.
                        </p>
                    </div>

                    {/* How much of the month's income went out */}
                    <div className="bg-white rounded-xl shadow-md p-6">
                        <div
                            role="meter"
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={barPct}
                            aria-label={`Share of ${monthName(selected)} income spent`}
                            className="h-2.5 w-full overflow-hidden rounded-full bg-gray-100"
                        >
                            <div className={`h-full rounded-full ${meterColor}`} style={{ width: `${barPct}%` }} />
                        </div>
                        <p className="mt-3 text-sm text-gray-600">
                            {income === 0 && spent === 0
                                ? `Nothing recorded for ${monthLabel} ${selectedYear}.`
                                : spent > income
                                    ? `Spending was ${inr(spent - income)} more than income in ${monthLabel}.`
                                    : `${spentPct}% of ${monthLabel}'s income was spent.`}
                        </p>
                    </div>

                    {/* Six-month trend: each month opens its figures */}
                    <div className="bg-white rounded-xl shadow-md border-t-4 border-rose-600">
                        <div className="p-6 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center space-x-3">
                                <div className="bg-rose-50 p-2 rounded-lg text-rose-600">
                                    <BarChart3 size={24} />
                                </div>
                                <h2 className="text-xl font-bold text-gray-800">Last Six Months</h2>
                            </div>
                            <ul className="flex items-center gap-4 text-sm text-gray-600">
                                <li className="flex items-center gap-2"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm bg-green-500" />Income</li>
                                <li className="flex items-center gap-2"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm bg-red-500" />Expenses</li>
                            </ul>
                        </div>
                        <div className="px-6 pb-5 pt-8">
                            {recordsLoading ? (
                                <div className="flex justify-center py-10">
                                    <div className="w-8 h-8 border-3 border-rose-500 border-t-transparent rounded-full animate-spin" />
                                </div>
                            ) : (
                                <>
                                    <div className="flex">
                                        <div aria-hidden="true" className="relative h-48 w-14 shrink-0 text-right text-xs tabular-nums text-gray-500">
                                            {[1, 0.5, 0].map((f) => (
                                                <span key={f} className="absolute right-3 -translate-y-1/2" style={{ top: `${(1 - f) * 100}%` }}>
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
                                                    const active = t.key === ymKey(selected);
                                                    const showYear = i === 0 || t.ym.m === 1;
                                                    const tip = hovered === t.key;
                                                    return (
                                                        <div key={t.key} className="relative flex-1 min-w-0">
                                                            <button
                                                                type="button"
                                                                onClick={() => goTo(t.ym)}
                                                                onMouseEnter={() => setHovered(t.key)}
                                                                onMouseLeave={() => setHovered(null)}
                                                                onFocus={() => setHovered(t.key)}
                                                                onBlur={() => setHovered(null)}
                                                                aria-pressed={active}
                                                                aria-label={`${monthName(t.ym)} ${t.ym.y}: income ${inr(t.income)}, expenses ${inr(t.expense)}`}
                                                                className={`group relative block w-full rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${active ? "bg-rose-50" : "hover:bg-gray-50"}`}
                                                            >
                                                                <span className="relative flex h-48 items-end justify-center gap-0.5">
                                                                    {[
                                                                        { v: t.income, cls: "bg-green-500" },
                                                                        { v: t.expense, cls: "bg-red-500" },
                                                                    ].map((b, j) => (
                                                                        <span
                                                                            key={j}
                                                                            aria-hidden="true"
                                                                            className={`block w-3 rounded-t sm:w-5 ${b.cls}`}
                                                                            style={{ height: b.v > 0 ? `max(2px, ${(b.v / ceiling) * 100}%)` : 0 }}
                                                                        />
                                                                    ))}
                                                                </span>
                                                                <span className={`relative block pb-1 pt-2 text-center text-xs tabular-nums ${active ? "font-semibold text-gray-900" : "text-gray-500"}`}>
                                                                    {monthName(t.ym, "short")}
                                                                    {showYear && <span className="block font-normal text-gray-500">{t.ym.y}</span>}
                                                                </span>
                                                            </button>
                                                            {tip && (
                                                                <div
                                                                    role="presentation"
                                                                    // Sit just above the taller of the two bars (the plot is 12rem tall).
                                                                    style={{ top: `calc(${(1 - Math.max(t.income, t.expense) / ceiling) * 12}rem - 0.5rem)` }}
                                                                    className={`pointer-events-none absolute z-20 w-44 -translate-y-full rounded-lg bg-gray-900 px-3 py-2 text-xs text-white shadow-lg ${i === 0 ? "left-0" : i === trend.length - 1 ? "right-0" : "left-1/2 -translate-x-1/2"}`}
                                                                >
                                                                    <p className="font-semibold">{monthName(t.ym)} {t.ym.y}</p>
                                                                    <dl className="mt-1.5 space-y-1 tabular-nums">
                                                                        <div className="flex items-center justify-between gap-3">
                                                                            <dt className="flex items-center gap-1.5 text-gray-300"><span className="h-2 w-2 rounded-sm bg-green-500" />Income</dt>
                                                                            <dd>{inr(t.income)}</dd>
                                                                        </div>
                                                                        <div className="flex items-center justify-between gap-3">
                                                                            <dt className="flex items-center gap-1.5 text-gray-300"><span className="h-2 w-2 rounded-sm bg-red-500" />Expenses</dt>
                                                                            <dd>{inr(t.expense)}</dd>
                                                                        </div>
                                                                        <div className="flex items-center justify-between gap-3 border-t border-white/15 pt-1">
                                                                            <dt className="text-gray-300">Net</dt>
                                                                            <dd>{signedInr(t.income - t.expense)}</dd>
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

                    {/* Category breakdown for the selected month */}
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                        <div className="bg-white rounded-xl shadow-md border-t-4 border-green-500">
                            <div className="p-6 pb-0 flex items-center space-x-3">
                                <div className="bg-green-50 p-2 rounded-lg text-green-600"><PieChart size={24} /></div>
                                <h2 className="text-xl font-bold text-gray-800">Income by Category</h2>
                            </div>
                            <CategoryList rows={incomeCats} total={monthIncomeTotal} barClass="bg-green-500" loading={recordsLoading} empty={`No income was recorded in ${monthLabel} ${selectedYear}.`} />
                        </div>
                        <div className="bg-white rounded-xl shadow-md border-t-4 border-red-500">
                            <div className="p-6 pb-0 flex items-center space-x-3">
                                <div className="bg-red-50 p-2 rounded-lg text-red-600"><PieChart size={24} /></div>
                                <h2 className="text-xl font-bold text-gray-800">Expenses by Category</h2>
                            </div>
                            <CategoryList rows={expenseCats} total={monthExpenseTotal} barClass="bg-red-500" loading={recordsLoading} empty={`No expenses were recorded in ${monthLabel} ${selectedYear}.`} />
                        </div>
                    </div>

                    {/* Income and expense entries for the month (read-only) */}
                    <div className="bg-white rounded-xl shadow-md border-t-4 border-rose-600">
                        <div className="p-6 border-b border-gray-100 flex flex-wrap items-center justify-between gap-4">
                            <div className="flex items-center space-x-3">
                                <div className="bg-rose-50 p-2 rounded-lg text-rose-600">
                                    <Receipt size={24} />
                                </div>
                                <h2 className="text-xl font-bold text-gray-800">Income &amp; Expense Records</h2>
                            </div>
                            <div className="relative">
                                <Filter size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
                                <select
                                    value={recordFilter}
                                    aria-label="Show records"
                                    onChange={(e) => { setRecordFilter(e.target.value as RecordFilter); setRecordPage(1); }}
                                    className="pl-10 pr-4 py-2 bg-white border border-gray-200 rounded-lg text-sm text-gray-700 focus:ring-2 focus:ring-rose-500 focus:border-rose-500 focus:outline-none appearance-none transition-all hover:border-rose-300 shadow-sm"
                                >
                                    <option value="all">All Records</option>
                                    <option value="income">Income</option>
                                    <option value="expense">Expenses</option>
                                </select>
                            </div>
                        </div>

                        {/* Phones and tablets: one entry per record */}
                        <ul className="divide-y divide-gray-200 lg:hidden">
                            {recordsLoading ? (
                                <li className="px-4 py-10 text-center text-gray-500">
                                    <div className="w-8 h-8 border-3 border-rose-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                                    <p>Loading records...</p>
                                </li>
                            ) : recordsFailed ? (
                                <li className="px-4 py-12 text-center">
                                    <p className="text-gray-700 font-medium">Records couldn&apos;t be loaded.</p>
                                    <button
                                        onClick={() => { incomesQ.refetch(); expensesQ.refetch(); }}
                                        className="mt-4 min-h-10 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 font-medium text-sm"
                                    >
                                        Try again
                                    </button>
                                </li>
                            ) : pageRows.length > 0 ? (
                                pageRows.map((r) => (
                                    <li key={r.id} className="px-4 sm:px-6 py-4">
                                        <div className="flex items-start justify-between gap-3">
                                            <p className="min-w-0 text-sm font-semibold text-gray-800 break-words">{r.description}</p>
                                            <p className={`shrink-0 text-sm font-semibold tabular-nums ${r.kind === "income" ? "text-green-600" : "text-red-600"}`}>
                                                {r.kind === "income" ? "+" : "−"}{inr(r.amount)}
                                            </p>
                                        </div>
                                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-600">
                                            <span className={`px-2.5 py-0.5 rounded-full font-semibold ${r.kind === "income" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
                                                {r.kind === "income" ? "Income" : "Expense"}
                                            </span>
                                            <span>{new Date(r.date).toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric" })}</span>
                                            <span>{r.category}</span>
                                            <span>Paid by {r.mode}</span>
                                        </div>
                                    </li>
                                ))
                            ) : (
                                <li className="px-4 py-12 text-center">
                                    <Receipt className="mx-auto text-gray-300 mb-2" size={48} />
                                    <p className="text-gray-500 font-medium">
                                        {recordFilter === "income"
                                            ? `No income recorded in ${monthLabel} ${selectedYear}`
                                            : recordFilter === "expense"
                                                ? `No expenses recorded in ${monthLabel} ${selectedYear}`
                                                : `No records for ${monthLabel} ${selectedYear}`}
                                    </p>
                                </li>
                            )}
                        </ul>

                        <div className="hidden overflow-x-auto lg:block">
                            <table className="w-full">
                                <thead className="bg-gray-50 border-b border-gray-200">
                                    <tr>
                                        <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Date</th>
                                        <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Type</th>
                                        <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Description</th>
                                        <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Category</th>
                                        <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Paid By</th>
                                        <th className="px-6 py-3 text-right text-xs font-semibold text-gray-600 uppercase">Amount</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-200">
                                    {recordsLoading ? (
                                        <tr>
                                            <td colSpan={6} className="px-6 py-10 text-center text-gray-500">
                                                <div className="w-8 h-8 border-3 border-rose-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                                                <p>Loading records...</p>
                                            </td>
                                        </tr>
                                    ) : recordsFailed ? (
                                        <tr>
                                            <td colSpan={6} className="px-6 py-12 text-center">
                                                <p className="text-gray-700 font-medium">Records couldn&apos;t be loaded.</p>
                                                <button
                                                    onClick={() => { incomesQ.refetch(); expensesQ.refetch(); }}
                                                    className="mt-4 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 font-medium text-sm"
                                                >
                                                    Try again
                                                </button>
                                            </td>
                                        </tr>
                                    ) : pageRows.length > 0 ? (
                                        pageRows.map((r) => (
                                            <tr key={r.id} className="hover:bg-gray-50 transition-colors">
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                                                    {new Date(r.date).toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric" })}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap">
                                                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${r.kind === "income" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
                                                        {r.kind === "income" ? "Income" : "Expense"}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-800">{r.description}</td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">{r.category}</td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">{r.mode}</td>
                                                <td className={`px-6 py-4 whitespace-nowrap text-right text-sm font-semibold ${r.kind === "income" ? "text-green-600" : "text-red-600"}`}>
                                                    {r.kind === "income" ? "+" : "−"}{inr(r.amount)}
                                                </td>
                                            </tr>
                                        ))
                                    ) : (
                                        <tr>
                                            <td colSpan={6} className="px-6 py-12 text-center">
                                                <Receipt className="mx-auto text-gray-300 mb-2" size={48} />
                                                <p className="text-gray-500 font-medium">
                                                    {recordFilter === "income"
                                                        ? `No income recorded in ${monthLabel} ${selectedYear}`
                                                        : recordFilter === "expense"
                                                            ? `No expenses recorded in ${monthLabel} ${selectedYear}`
                                                            : `No records for ${monthLabel} ${selectedYear}`}
                                                </p>
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {!recordsLoading && !recordsFailed && ledger.length > 0 && (
                            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-gray-200">
                                <p className="text-sm text-gray-500">
                                    Showing <span className="font-medium">{(currentRecordPage - 1) * PAGE_SIZE + 1}</span>
                                    {" – "}
                                    <span className="font-medium">{Math.min(currentRecordPage * PAGE_SIZE, ledger.length)}</span>
                                    {" of "}
                                    <span className="font-medium">{ledger.length}</span>
                                </p>
                                <div className="flex flex-wrap items-center gap-1">
                                    <button
                                        onClick={() => setRecordPage(Math.max(1, currentRecordPage - 1))}
                                        disabled={currentRecordPage === 1}
                                        className="min-h-10 px-3 py-1.5 text-sm border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                                    >
                                        Prev
                                    </button>
                                    {pageItems.map((page, idx) => page === "gap" ? (
                                        <span key={`gap-${idx}`} aria-hidden="true" className="w-10 h-10 flex items-center justify-center text-sm text-gray-500 select-none">…</span>
                                    ) : (
                                        <button
                                            key={page}
                                            onClick={() => setRecordPage(page)}
                                            aria-label={`Page ${page}`}
                                            aria-current={currentRecordPage === page ? "page" : undefined}
                                            className={`w-10 h-10 text-sm rounded-lg transition-colors ${
                                                currentRecordPage === page
                                                    ? "bg-rose-600 text-white"
                                                    : "border border-gray-200 hover:bg-gray-50"
                                            }`}
                                        >
                                            {page}
                                        </button>
                                    ))}
                                    <button
                                        onClick={() => setRecordPage(Math.min(recordPages, currentRecordPage + 1))}
                                        disabled={currentRecordPage === recordPages}
                                        className="min-h-10 px-3 py-1.5 text-sm border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                                    >
                                        Next
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </>
            ) : (
                <div className="text-center py-12 text-gray-500">
                    No data available for {monthLabel} {selectedYear}.
                </div>
            )}
        </div>
    );
}
