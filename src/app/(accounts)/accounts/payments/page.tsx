"use client";

import { Fragment, useState } from "react";
import { CreditCard, ExternalLink, Loader2, RefreshCw, Users, IndianRupee, Banknote } from "lucide-react";
import { useGetLatestPaymentsQuery } from "@/redux/api/accountsApi";
import { inr } from "@/components/accounts/helpers";
import { Pager, Pill, PillRow, SearchField, groupByDay, paginate } from "@/components/accounts/controls";

type Payment = NonNullable<ReturnType<typeof useGetLatestPaymentsQuery>["data"]>[number];

const NO_MODE = "NONE";
const modeKey = (p: Payment) => p.paymentMode?.toUpperCase() || NO_MODE;
const clock = (value: string) => new Date(value).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
function modeName(key: string) {
    if (key === NO_MODE) return "Not recorded";
    if (key === "NEFT" || key === "UPI") return key;
    return key.charAt(0) + key.slice(1).toLowerCase().replace(/_/g, " ");
}

export default function LatestPaymentsPage() {
    const { data: payments = [], isLoading, isError, isFetching, refetch } = useGetLatestPaymentsQuery();
    const [mode, setMode] = useState("ALL");
    const [query, setQuery] = useState("");
    const [page, setPage] = useState(1);

    const sorted = [...payments].sort((a, b) => b.paidAt.localeCompare(a.paidAt));

    // Headline figures cover every payment in the 10-day window.
    const total = sorted.reduce((n, p) => n + p.amountPaid, 0);
    const annual = sorted.reduce((n, p) => n + (p.annualContribution || 0), 0);
    const students = new Set(sorted.map((p) => p.student.id)).size;
    const modeTotals = new Map<string, { amount: number; count: number }>();
    for (const p of sorted) {
        const k = modeKey(p);
        const cur = modeTotals.get(k) ?? { amount: 0, count: 0 };
        modeTotals.set(k, { amount: cur.amount + p.amountPaid, count: cur.count + 1 });
    }
    const modes = [...modeTotals.entries()].sort((a, b) => b[1].amount - a[1].amount);

    // Search and the mode filter narrow the list below; the figures above always cover the whole window.
    const q = query.trim().toLowerCase();
    const rows = sorted.filter(
        (p) =>
            (mode === "ALL" || modeKey(p) === mode) &&
            (!q ||
                p.student.fullName.toLowerCase().includes(q) ||
                p.student.admissionNumber.toLowerCase().includes(q) ||
                p.student.classroomName.toLowerCase().includes(q) ||
                (p.razorpayPaymentId ?? "").toLowerCase().includes(q))
    );
    const { pageCount, current, pageRows } = paginate(rows, page);
    const groups = groupByDay(pageRows, (p) => p.paidAt);
    const resetPage = <T,>(set: (v: T) => void) => (v: T) => {
        set(v);
        setPage(1);
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <div className="rounded-xl bg-orange-600 p-3 text-white"><CreditCard /></div>
                    <div>
                        <h1 className="text-3xl font-bold text-slate-800">Latest Payments</h1>
                        <p className="text-slate-500">Payments received during the latest 10 calendar days.</p>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={() => refetch()}
                    disabled={isFetching}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60"
                >
                    <RefreshCw size={16} aria-hidden="true" className={isFetching && !isLoading ? "animate-spin" : ""} />
                    Refresh
                </button>
            </div>

            {/* What came in over the window */}
            <div className="grid grid-cols-1 divide-y divide-gray-100 rounded-xl border border-gray-100 bg-white shadow-sm md:grid-cols-3 md:divide-x md:divide-y-0">
                <div className="p-4 sm:p-5">
                    <div className="flex items-center gap-2 text-sm font-medium text-slate-600"><IndianRupee size={16} aria-hidden="true" className="text-green-600" /> Received</div>
                    <p className="mt-2 text-3xl font-bold text-slate-800">{isLoading ? "…" : inr(total)}</p>
                    <p className="mt-1 min-h-4 text-xs text-slate-500">{!isLoading && annual > 0 && `Includes ${inr(annual)} of annual charges`}</p>
                </div>
                <div className="p-4 sm:p-5">
                    <div className="flex items-center gap-2 text-sm font-medium text-slate-600"><Users size={16} aria-hidden="true" className="text-amber-600" /> Payments</div>
                    <p className="mt-2 text-3xl font-bold text-slate-800">{isLoading ? "…" : sorted.length.toLocaleString("en-IN")}</p>
                    <p className="mt-1 min-h-4 text-xs text-slate-500">{!isLoading && sorted.length > 0 && `From ${students.toLocaleString("en-IN")} ${students === 1 ? "student" : "students"}`}</p>
                </div>
                <div className="p-4 sm:p-5">
                    <div className="flex items-center gap-2 text-sm font-medium text-slate-600"><Banknote size={16} aria-hidden="true" className="text-blue-600" /> By payment mode</div>
                    {isLoading ? (
                        <p className="mt-2 text-sm text-slate-500">…</p>
                    ) : modes.length === 0 ? (
                        <p className="mt-2 text-sm text-slate-500">No payments yet</p>
                    ) : (
                        <ul className="mt-2 space-y-1 text-sm">
                            {modes.map(([k, v]) => (
                                <li key={k} className="flex items-baseline justify-between gap-4">
                                    <span className="text-slate-600">{modeName(k)} <span className="text-slate-500">({v.count})</span></span>
                                    <span className="font-semibold text-slate-800">{inr(v.amount)}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </div>

            {!isLoading && !isError && sorted.length > 0 && (
                <div className="space-y-3 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                    <SearchField id="payment-search" label="Search payments" value={query} onChange={resetPage(setQuery)} placeholder="Search student, admission no. or class..." className="max-w-md" />
                    <PillRow label="Filter by payment mode">
                        <Pill active={mode === "ALL"} onClick={() => resetPage(setMode)("ALL")} count={sorted.length}>All</Pill>
                        {modes.map(([k, v]) => (
                            <Pill key={k} active={mode === k} onClick={() => resetPage(setMode)(k)} count={v.count}>{modeName(k)}</Pill>
                        ))}
                    </PillRow>
                </div>
            )}

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                {isLoading ? (
                    <div className="p-12 text-center"><Loader2 className="mx-auto animate-spin text-orange-600" /></div>
                ) : isError ? (
                    <div className="p-12 text-center text-sm text-slate-500">
                        <p className="font-medium text-slate-700">Payments couldn&apos;t be loaded</p>
                        <p className="mt-1">It might be a temporary problem — try again in a moment.</p>
                        <button type="button" onClick={() => refetch()} className="mt-4 min-h-10 rounded-lg bg-orange-600 px-5 py-2 font-medium text-white shadow-md transition-colors hover:bg-orange-700">Try again</button>
                    </div>
                ) : sorted.length === 0 ? (
                    <p className="p-12 text-center text-sm text-slate-500">No payments have been received in the latest 10 days.</p>
                ) : rows.length === 0 ? (
                    <div className="p-12 text-center text-sm text-slate-500">
                        <p className="font-medium text-slate-700">No payments match</p>
                        <p className="mt-1">Try another name or admission number, or show every payment mode.</p>
                        <button type="button" onClick={() => { setQuery(""); setMode("ALL"); setPage(1); }} className="mt-4 min-h-10 rounded-lg border border-slate-300 px-5 py-2 font-medium text-slate-700 transition-colors hover:bg-slate-50">Clear filters</button>
                    </div>
                ) : (
                    <>
                        {/* Phones: one payment per row under its day */}
                        <div className="lg:hidden">
                            {groups.map((g) => (
                                <section key={g.label} aria-label={g.label}>
                                    <h3 className="bg-slate-50 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{g.label}</h3>
                                    <ul className="divide-y divide-slate-100">
                                        {g.items.map((payment) => {
                                            const pm = modeKey(payment);
                                            return (
                                                <li key={payment.id} className="px-4 py-3">
                                                    <div className="flex items-start justify-between gap-3">
                                                        <div className="min-w-0">
                                                            <p className="font-semibold text-slate-800">{payment.student.fullName}</p>
                                                            <p className="text-sm text-slate-600">{payment.student.classroomName} · {payment.student.admissionNumber}</p>
                                                            {payment.monthsPaid && <p className="text-sm text-slate-600">For {payment.monthsPaid}</p>}
                                                        </div>
                                                        <p className="shrink-0 font-bold text-slate-900">{inr(payment.amountPaid)}</p>
                                                    </div>
                                                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-slate-600">
                                                        <span>{clock(payment.paidAt)}</span>
                                                        <span className={`whitespace-nowrap rounded-full px-2 py-1 text-xs font-bold ${pm === NO_MODE ? "bg-slate-100 text-slate-600" : "bg-emerald-100 text-emerald-800"}`}>{modeName(pm)}</span>
                                                        {payment.annualContribution > 0 && <span>Annual {inr(payment.annualContribution)}</span>}
                                                        {payment.receiptUrl && (
                                                            <a href={payment.receiptUrl} target="_blank" rel="noreferrer" className="ml-auto inline-flex min-h-10 items-center gap-1 font-medium text-orange-700 hover:underline">
                                                                View receipt <ExternalLink size={14} aria-hidden="true" />
                                                                <span className="sr-only">for {payment.student.fullName} (opens in a new tab)</span>
                                                            </a>
                                                        )}
                                                    </div>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                </section>
                            ))}
                        </div>

                        {/* Tablets and up: the table. "relative" keeps the screen-reader-only text inside it from widening the page. */}
                        <div className="relative hidden overflow-x-auto lg:block">
                            <table className="w-full text-sm">
                                <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                                    <tr>
                                        <th className="px-5 py-4">Time</th>
                                        <th className="px-5 py-4">Student</th>
                                        <th className="px-5 py-4">Class / months</th>
                                        <th className="px-5 py-4">Annual</th>
                                        <th className="px-5 py-4">Amount</th>
                                        <th className="px-5 py-4">Mode</th>
                                        <th className="px-5 py-4">Receipt</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {groups.map((g) => (
                                        <Fragment key={g.label}>
                                            <tr className="bg-slate-50/80">
                                                <th scope="colgroup" colSpan={7} className="px-5 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">{g.label}</th>
                                            </tr>
                                            {g.items.map((payment) => {
                                                const pm = modeKey(payment);
                                                return (
                                                    <tr key={payment.id} className="hover:bg-orange-50/40">
                                                        <td className="whitespace-nowrap px-5 py-4 text-slate-600">{clock(payment.paidAt)}</td>
                                                        <td className="px-5 py-4">
                                                            <p className="font-semibold text-slate-800">{payment.student.fullName}</p>
                                                            <p className="text-xs text-slate-500">{payment.student.admissionNumber}</p>
                                                        </td>
                                                        <td className="px-5 py-4 text-slate-600">
                                                            {payment.student.classroomName}
                                                            {payment.monthsPaid && <><br /><span className="text-xs">{payment.monthsPaid}</span></>}
                                                        </td>
                                                        <td className="whitespace-nowrap px-5 py-4">{payment.annualContribution > 0 ? inr(payment.annualContribution) : <span className="text-slate-500">None</span>}</td>
                                                        <td className="whitespace-nowrap px-5 py-4 font-bold text-slate-900">{inr(payment.amountPaid)}</td>
                                                        <td className="px-5 py-4">
                                                            <span className={`whitespace-nowrap rounded-full px-2 py-1 text-xs font-bold ${pm === NO_MODE ? "bg-slate-100 text-slate-600" : "bg-emerald-100 text-emerald-800"}`}>{modeName(pm)}</span>
                                                        </td>
                                                        <td className="whitespace-nowrap px-5 py-4">
                                                            {payment.receiptUrl ? (
                                                                <a href={payment.receiptUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-orange-700 hover:underline">
                                                                    View <ExternalLink size={14} aria-hidden="true" />
                                                                    <span className="sr-only">receipt for {payment.student.fullName} (opens in a new tab)</span>
                                                                </a>
                                                            ) : (
                                                                <><span aria-hidden="true">—</span><span className="sr-only">No receipt</span></>
                                                            )}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </Fragment>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <Pager total={rows.length} page={current} pageCount={pageCount} onPage={setPage} />
                    </>
                )}
            </div>
            <p className="sr-only" aria-live="polite">
                {!isLoading && !isError && `${rows.length} payments shown`}
            </p>
        </div>
    );
}
