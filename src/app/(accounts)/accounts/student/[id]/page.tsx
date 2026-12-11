"use client";

import { useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
    Eye, IndianRupee, Loader2, Search, Users,
    ShieldCheck, ShieldX, Bus, BusFront, X, RefreshCw,
} from "lucide-react";
import toast from "react-hot-toast";
import {
    useGetStudentFeesQuery,
    useUpdateExamEligibilityMutation,
    type StudentFeeRecord,
} from "@/redux/api/accountsApi";
import { Tooltip } from "@/components/ui/tooltip";
import { apiErrorMessage } from "@/lib/apiError";
import { inr, MONTH_NAMES } from "@/components/accounts/helpers";
import { Pager, Pill, PillRow, paginate } from "@/components/accounts/controls";
import { ModalShell, RecordPaymentDialog } from "../../feeForms";

type FeeStatus = "paid" | "partial" | "unpaid";
type StatusFilter = "all" | FeeStatus;

function statusOf(s: StudentFeeRecord): FeeStatus {
    if (s.isPaid) return "paid";
    if (s.paidAmount > 0) return "partial";
    return "unpaid";
}

// Class roll order (1, 2, 3 …); students without a class roll yet come last, by name.
// The admission roll ("rollNumber") is never shown or used for ordering here.
function compareRoll(a: StudentFeeRecord, b: StudentFeeRecord) {
    const ra = a.classRoll ?? Number.POSITIVE_INFINITY;
    const rb = b.classRoll ?? Number.POSITIVE_INFINITY;
    return ra !== rb ? ra - rb : a.fullName.localeCompare(b.fullName, "en-IN");
}
const rollText = (s: StudentFeeRecord) => (s.classRoll != null ? String(s.classRoll) : "—");

export default function StudentFeePage() {
    const params = useParams();
    const classroomId = Array.isArray(params.id) ? (params.id as string[])[0] : (params.id as string) ?? "";

    const [searchQuery, setSearchQuery] = useState("");
    const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
    const [page, setPage] = useState(1);
    const router = useRouter();

    // The month whose fees are shown. Months that haven't started can't be paid yet, so the pickers stop at this month.
    const now = new Date();
    const thisMonth = now.getMonth() + 1;
    const thisYear = now.getFullYear();
    const [month, setMonth] = useState(thisMonth);
    const [year, setYear] = useState(thisYear);
    const isPastMonth = year < thisYear || (year === thisYear && month < thisMonth);

    const { data: records = [], isLoading, isFetching, isError, refetch } = useGetStudentFeesQuery(
        { classroomId, month, year },
        { skip: !classroomId }
    );

    // Students admitted after this month have nothing billed for it, so they aren't listed.
    const sorted = useMemo(() => records.filter((r) => r.billable !== false).sort(compareRoll), [records]);
    const classroomName = records[0]?.classroomName ?? "Classroom";

    const q = searchQuery.trim().toLowerCase();
    const display = sorted.filter(
        (s) => (statusFilter === "all" || statusOf(s) === statusFilter) && (!q || s.fullName.toLowerCase().includes(q) || (s.classRoll != null && String(s.classRoll) === q))
    );

    // totalAmount is what is still owed, so the month's bill is that plus what was received.
    const billed = sorted.reduce((sum, s) => sum + (s.totalAmount ?? 0) + (s.paidAmount ?? 0), 0);
    const collected = sorted.reduce((sum, s) => sum + (s.paidAmount ?? 0), 0);
    const share = billed > 0 ? Math.min(100, Math.round((collected / billed) * 100)) : 0;
    const counts = useMemo(() => {
        const c = { all: sorted.length, paid: 0, partial: 0, unpaid: 0 };
        for (const s of sorted) c[statusOf(s)]++;
        return c;
    }, [sorted]);
    const { pageCount, current, pageRows } = paginate(display, page);

    // Exam eligibility modal, and Record Payment
    const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
    const selectedStudent = sorted.find((s) => s.studentId === selectedStudentId) ?? null;
    const [updateEligibility, { isLoading: isUpdatingEligibility }] = useUpdateExamEligibilityMutation();
    const [paying, setPaying] = useState<StudentFeeRecord | null>(null);

    const handleToggleEligibility = async () => {
        if (!selectedStudent) return;
        const newVal = !selectedStudent.examEligibility;
        try {
            await updateEligibility({
                studentId: selectedStudent.studentId,
                examEligibility: newVal,
            }).unwrap();
            toast.success(newVal ? `${selectedStudent.fullName} is now eligible for exams.` : `${selectedStudent.fullName} is no longer eligible for exams.`);
            setSelectedStudentId(null);
            refetch();
        } catch (err) {
            toast.error(apiErrorMessage(err, "Exam eligibility wasn't changed. Check your connection and try again."));
        }
    };

    const changeMonth = (m: number) => {
        setMonth(m);
        setPage(1);
    };
    const changeYear = (y: number) => {
        setYear(y);
        setPage(1);
        // Never land on a month that hasn't started.
        if (y === thisYear && month > thisMonth) setMonth(thisMonth);
    };
    const isThisMonth = month === thisMonth && year === thisYear;
    const monthOptions = MONTH_NAMES.map((label, i) => ({ value: i + 1, label })).filter((m) => year < thisYear || m.value <= thisMonth);
    const yearOptions = [thisYear - 2, thisYear - 1, thisYear];
    const periodLabel = `${MONTH_NAMES[month - 1]} ${year}`;
    const detailHref = (s: StudentFeeRecord) => `/accounts/student/${classroomId}/details/${s.studentId}`;
    const selectClass = "bg-white text-sm text-gray-800 rounded-lg px-3 py-2 border border-gray-200 focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none";

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between flex-wrap gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-gray-800">{classroomName} — Students</h1>
                    <p className="text-gray-500 text-sm mt-1">
                        {sorted.length} {sorted.length === 1 ? "Student" : "Students"} · {periodLabel}
                        {isFetching && !isLoading && (
                            <span className="ml-2 inline-flex items-center gap-1"><RefreshCw size={12} aria-hidden="true" className="animate-spin" /> Updating...</span>
                        )}
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {!isThisMonth && (
                        <button type="button" onClick={() => { setMonth(thisMonth); setYear(thisYear); setPage(1); }} className="px-3 py-2 text-sm font-semibold text-amber-700 rounded-lg hover:bg-amber-50 transition-colors">
                            This month
                        </button>
                    )}
                    <label htmlFor="fee-month" className="sr-only">Month</label>
                    <select id="fee-month" value={month} onChange={(e) => changeMonth(Number(e.target.value))} className={selectClass}>
                        {monthOptions.map((m) => (
                            <option key={m.value} value={m.value}>{m.label}</option>
                        ))}
                    </select>
                    <label htmlFor="fee-year" className="sr-only">Year</label>
                    <select id="fee-year" value={year} onChange={(e) => changeYear(Number(e.target.value))} className={selectClass}>
                        {yearOptions.map((y) => (
                            <option key={y} value={y}>{y}</option>
                        ))}
                    </select>
                </div>
            </div>

            {/* What was billed for the month, and how much has come in */}
            <section aria-label={`Fees for ${periodLabel}`} className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="lg:col-span-1 bg-white rounded-xl shadow-md p-5 border-l-4 border-green-500">
                    <p className="text-sm font-medium text-gray-600">Collected for {periodLabel}</p>
                    {isLoading ? (
                        <div aria-hidden="true" className="mt-3 h-9 w-40 rounded bg-gray-100 animate-pulse" />
                    ) : (
                        <>
                            <p className="mt-2 text-3xl font-bold text-gray-800">{inr(collected)} <span className="text-base font-medium text-gray-500">of {inr(billed)} billed</span></p>
                            <div role="meter" aria-label="Share of the month's fees collected" aria-valuemin={0} aria-valuemax={100} aria-valuenow={share} className="mt-3 h-2 rounded-full bg-gray-100 overflow-hidden">
                                <div className="h-full rounded-full bg-green-500 transition-[width] duration-500" style={{ width: `${share}%` }} />
                            </div>
                            <p className="mt-2 text-xs text-gray-500">
                                {billed === 0 ? "Nothing has been billed for this month yet." : `${share}% collected, ${inr(Math.max(0, billed - collected))} still to come in.`}
                            </p>
                        </>
                    )}
                </div>
                <dl className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-px overflow-hidden rounded-xl border border-gray-100 bg-gray-100 shadow-md">
                    <CountCard label="Students" value={counts.all} loading={isLoading} tone="border-amber-500" />
                    <CountCard label="Paid" value={counts.paid} loading={isLoading} tone="border-green-500" />
                    <CountCard label="Part paid" value={counts.partial} loading={isLoading} tone="border-amber-400" />
                    <CountCard label={isPastMonth ? "Unpaid" : "Not paid yet"} value={counts.unpaid} loading={isLoading} tone={isPastMonth ? "border-red-500" : "border-orange-400"} />
                </dl>
            </section>

            {/* Search */}
            <div className="bg-white rounded-xl shadow-sm p-4 border border-gray-100">
                <div className="flex flex-wrap items-center gap-3">
                    <div className="relative max-w-md flex-1 min-w-[200px]">
                        <Search size={16} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                        <label htmlFor="class-fee-search" className="sr-only">Search students</label>
                        <input
                            id="class-fee-search"
                            type="text"
                            placeholder="Search student by name or roll number..."
                            value={searchQuery}
                            onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
                            className="w-full pl-10 pr-4 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none text-gray-900"
                        />
                    </div>
                </div>
                <div className="mt-3">
                    <PillRow label="Filter by fee status">
                        {([
                            ["all", "All", counts.all],
                            ["paid", "Paid", counts.paid],
                            ["partial", "Part paid", counts.partial],
                            ["unpaid", isPastMonth ? "Unpaid" : "Not paid yet", counts.unpaid],
                        ] as [StatusFilter, string, number][]).map(([key, label, n]) => (
                            <Pill key={key} active={statusFilter === key} onClick={() => { setStatusFilter(key); setPage(1); }} count={isLoading ? "…" : n}>{label}</Pill>
                        ))}
                    </PillRow>
                </div>
            </div>

            {/* Student List */}
            <div className="bg-white rounded-xl shadow-md border-t-4 border-amber-500 overflow-hidden" aria-busy={isFetching}>
                <div>
                    {isLoading ? (
                        <div className="flex justify-center py-12">
                            <Loader2 className="w-8 h-8 animate-spin text-amber-500" />
                        </div>
                    ) : isError ? (
                        <div className="text-center py-12">
                            <Users size={40} className="mx-auto mb-3 text-gray-300" />
                            <p className="text-gray-700 font-medium">The fee list didn&apos;t load</p>
                            <p className="text-gray-500 text-sm mt-1">It might be a temporary problem — try again in a moment.</p>
                            <button type="button" onClick={() => refetch()} className="mt-4 px-5 py-2 bg-amber-500 text-white rounded-lg hover:bg-amber-600 transition-colors font-medium shadow-md">
                                Try again
                            </button>
                        </div>
                    ) : sorted.length === 0 ? (
                        <div className="text-center py-12">
                            <Users size={40} className="mx-auto mb-3 text-gray-300" />
                            <p className="text-gray-500 font-medium">No students in this class</p>
                            <p className="text-gray-500 text-sm mt-1">Students show here once the principal admits them to this class.</p>
                        </div>
                    ) : display.length === 0 ? (
                        <div className="text-center py-12">
                            <Users size={40} className="mx-auto mb-3 text-gray-300" />
                            <p className="text-gray-500 font-medium">No students found</p>
                            <button
                                type="button"
                                onClick={() => { setSearchQuery(""); setStatusFilter("all"); setPage(1); }}
                                className="mt-3 text-sm font-semibold text-amber-700 hover:underline"
                            >
                                Clear search and filters
                            </button>
                        </div>
                    ) : (
                        <>
                        {/* Phones: one student per row, actions as full-width buttons */}
                        <ul className="divide-y divide-gray-100 lg:hidden">
                            {pageRows.map((s) => (
                                <li key={s.studentId} className="p-4">
                                    <div className="flex items-start gap-3">
                                        <div className="w-10 h-10 shrink-0 rounded-full bg-amber-100 flex items-center justify-center text-amber-700 font-bold">
                                            {s.fullName.charAt(0)}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <Link href={detailHref(s)} className="font-semibold text-gray-900 hover:text-amber-700">{s.fullName}</Link>
                                            <p className="text-sm text-gray-600">Class roll {rollText(s)}</p>
                                            <div className="mt-2 flex flex-wrap items-center gap-2">
                                                {s.transportOpted ? (
                                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-100 text-blue-700 rounded-full text-xs font-bold"><BusFront size={12} /> Transport</span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-gray-100 text-gray-600 rounded-full text-xs font-bold"><Bus size={12} /> No transport</span>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => setSelectedStudentId(s.studentId)}
                                                    aria-label={`Exam eligibility for ${s.fullName}: ${s.examEligibility ? "eligible" : "not eligible"}. Change`}
                                                    className={`inline-flex min-h-8 items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${s.examEligibility ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}
                                                >
                                                    {s.examEligibility ? <><ShieldCheck size={12} /> Eligible</> : <><ShieldX size={12} /> Not Eligible</>}
                                                </button>
                                                {s.isActive === false && <span className="px-2 py-0.5 bg-gray-100 text-gray-600 rounded-full text-[11px] font-bold">Left school</span>}
                                            </div>
                                        </div>
                                        <div className="shrink-0 text-right">
                                            <FeeCell s={s} past={isPastMonth} />
                                        </div>
                                    </div>
                                    <div className={`mt-3 grid gap-2 ${s.isPaid ? "grid-cols-1" : "grid-cols-2"}`}>
                                        {!s.isPaid && (
                                            <button type="button" onClick={() => setPaying(s)} className="flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-green-600 text-sm font-semibold text-white hover:bg-green-700">
                                                <IndianRupee size={15} /> Record Payment
                                            </button>
                                        )}
                                        <Link href={detailHref(s)} className="flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-emerald-100 text-sm font-semibold text-emerald-700 hover:bg-emerald-200">
                                            <Eye size={15} /> View Details
                                        </Link>
                                    </div>
                                </li>
                            ))}
                        </ul>
                        <div className="hidden overflow-x-auto lg:block">
                        <table className="w-full">
                            <thead className="bg-gray-50 border-b border-gray-200">
                                <tr>
                                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Roll No.</th>
                                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Student Name</th>
                                    <th className="px-6 py-3 text-center text-xs font-semibold text-gray-600 uppercase">Transport</th>
                                    <th className="px-6 py-3 text-center text-xs font-semibold text-gray-600 uppercase">Exam Eligibility</th>
                                    <th className="px-6 py-3 text-center text-xs font-semibold text-gray-600 uppercase">Fees</th>
                                    <th className="px-6 py-3 text-center text-xs font-semibold text-gray-600 uppercase">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {pageRows.map((s) => (
                                    <tr
                                        key={s.studentId}
                                        // A click anywhere on the row opens the student's fees, except on its own buttons and links.
                                        onClick={(e) => !(e.target as HTMLElement).closest("a, button") && router.push(detailHref(s))}
                                        className="hover:bg-gray-50 transition-colors cursor-pointer"
                                    >
                                        <td className="px-6 py-4 text-sm font-medium text-gray-600">{s.classRoll != null ? s.classRoll : <span className="text-gray-400" title="No class roll yet">—</span>}</td>
                                        <td className="px-6 py-4">
                                            <div className="flex items-center gap-3">
                                                <div className="w-9 h-9 shrink-0 rounded-full bg-amber-100 flex items-center justify-center text-amber-700 font-bold text-sm">
                                                    {s.fullName.charAt(0)}
                                                </div>
                                                <div className="min-w-0">
                                                    <span className="text-sm font-semibold text-gray-800">{s.fullName}</span>
                                                    {s.isActive === false && (
                                                        <span className="mt-0.5 flex w-fit items-center px-2 py-0.5 bg-gray-100 text-gray-600 rounded-full text-[10px] font-bold whitespace-nowrap">Left school</span>
                                                    )}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 text-center">
                                            {s.transportOpted ? (
                                                <span className="inline-flex items-center gap-1 px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-xs font-bold whitespace-nowrap">
                                                    <BusFront size={12} /> Yes
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center gap-1 px-3 py-1 bg-gray-100 text-gray-600 rounded-full text-xs font-bold whitespace-nowrap">
                                                    <Bus size={12} /> No
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-6 py-4 text-center">
                                            <button
                                                type="button"
                                                onClick={() => setSelectedStudentId(s.studentId)}
                                                aria-label={`Exam eligibility for ${s.fullName}: ${s.examEligibility ? "eligible" : "not eligible"}. Change`}
                                                className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap transition-colors ${
                                                    s.examEligibility
                                                        ? 'bg-green-100 text-green-700 hover:bg-green-200'
                                                        : 'bg-red-100 text-red-700 hover:bg-red-200'
                                                }`}
                                                title="Click to toggle exam eligibility"
                                            >
                                                {s.examEligibility ? (
                                                    <><ShieldCheck size={12} /> Eligible</>
                                                ) : (
                                                    <><ShieldX size={12} /> Not Eligible</>
                                                )}
                                            </button>
                                        </td>
                                        <td className="px-6 py-4 text-center">
                                            <FeeCell s={s} past={isPastMonth} />
                                        </td>
                                        <td className="px-6 py-4 text-center">
                                            <div className="flex items-center justify-center gap-2">
                                                {!s.isPaid && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setPaying(s)}
                                                        aria-label={`Record payment for ${s.fullName}`}
                                                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-green-600 text-white hover:bg-green-700 rounded-lg transition-colors text-xs font-semibold whitespace-nowrap"
                                                    >
                                                        <IndianRupee size={14} />
                                                        Record Payment
                                                    </button>
                                                )}
                                                <Tooltip content="View Fee Details" side="top">
                                                    <Link
                                                        href={detailHref(s)}
                                                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-100 text-emerald-700 hover:bg-emerald-200 rounded-lg transition-colors text-xs font-semibold whitespace-nowrap"
                                                    >
                                                        <Eye size={14} />
                                                        View Details
                                                    </Link>
                                                </Tooltip>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        </div>
                        </>
                    )}
                </div>
                {!isLoading && !isError && display.length > 0 && <Pager total={display.length} page={current} pageCount={pageCount} onPage={setPage} />}
            </div>

            {/* Exam Eligibility Modal */}
            {selectedStudent && (
                <ModalShell labelledBy="eligibility-title" onClose={() => setSelectedStudentId(null)}>
                    <div className={`shrink-0 p-5 flex items-center justify-between text-white ${selectedStudent.examEligibility ? 'bg-green-600' : 'bg-red-600'}`}>
                        <div className="flex items-center gap-3">
                            {selectedStudent.examEligibility ? <ShieldCheck size={28} /> : <ShieldX size={28} />}
                            <div>
                                <h3 id="eligibility-title" className="text-xl font-bold">Exam Eligibility</h3>
                                <p className="text-sm opacity-80">{selectedStudent.fullName}</p>
                            </div>
                        </div>
                        <button type="button" onClick={() => setSelectedStudentId(null)} aria-label="Close" className="p-1 hover:bg-white/20 rounded transition-colors">
                            <X size={20} />
                        </button>
                    </div>
                    <div className="min-h-0 flex-1 overflow-y-auto p-6 bg-white">
                        <div className="text-center mb-6">
                            <div className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-base font-bold mb-3 ${
                                selectedStudent.examEligibility ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                            }`}>
                                {selectedStudent.examEligibility
                                    ? <><ShieldCheck size={18} /> Currently Eligible</>
                                    : <><ShieldX size={18} /> Currently Not Eligible</>}
                            </div>
                            <p className="text-gray-600 text-sm">
                                {selectedStudent.examEligibility
                                    ? 'This student can appear for exams.'
                                    : 'This student is NOT eligible to appear for exams.'}
                            </p>
                        </div>
                        <div className="flex gap-3">
                            <button
                                type="button"
                                onClick={() => setSelectedStudentId(null)}
                                className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 font-medium"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleToggleEligibility}
                                disabled={isUpdatingEligibility}
                                className={`flex-1 px-4 py-2 text-white rounded-lg font-medium disabled:opacity-50 ${
                                    selectedStudent.examEligibility ? 'bg-red-600 hover:bg-red-700' : 'bg-green-600 hover:bg-green-700'
                                }`}
                            >
                                {isUpdatingEligibility ? (
                                    <span className="flex items-center justify-center gap-2">
                                        <Loader2 className="animate-spin" size={16} /> Updating...
                                    </span>
                                ) : (
                                    selectedStudent.examEligibility ? 'Mark as Not Eligible' : 'Mark as Eligible'
                                )}
                            </button>
                        </div>
                    </div>
                </ModalShell>
            )}

            <RecordPaymentDialog
                student={paying}
                classroomId={classroomId}
                month={month}
                year={year}
                onClose={() => setPaying(null)}
                onDone={() => {
                    setPaying(null);
                    refetch();
                }}
            />
        </div>
    );
}

/** The month's fee status as a word badge, with the amount underneath. */
function FeeCell({ s, past }: { s: StudentFeeRecord; past: boolean }) {
    const status = statusOf(s);
    const badge =
        status === "paid"
            ? { label: "Paid", cls: "bg-green-100 text-green-700" }
            : status === "partial"
                ? { label: "Part Paid", cls: "bg-amber-100 text-amber-700" }
                : past
                    ? { label: "Unpaid", cls: "bg-red-100 text-red-700" }
                    : { label: "Not Paid Yet", cls: "bg-orange-100 text-orange-700" };
    const amount =
        status === "paid"
            ? `${inr(s.paidAmount || s.totalAmount)} paid`
            : status === "partial"
                ? `${inr(s.paidAmount)} paid, ${inr(s.totalAmount)} left`
                : `${inr(s.totalAmount)} due`;
    return (
        <div className="whitespace-nowrap">
            <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold ${badge.cls}`}>{badge.label}</span>
            <p className="mt-1 text-xs text-gray-500">{amount}</p>
        </div>
    );
}

function CountCard({ label, value, loading, tone }: { label: string; value: number; loading: boolean; tone: string }) {
    return (
        <div className={`bg-white p-4 sm:p-5 border-t-4 ${tone}`}>
            <dt className="text-sm font-medium text-gray-600">{label}</dt>
            <dd className="mt-2 text-3xl font-bold text-gray-800">{loading ? <span aria-hidden="true" className="inline-block h-8 w-10 rounded bg-gray-100 animate-pulse align-middle" /> : value.toLocaleString("en-IN")}</dd>
        </div>
    );
}
