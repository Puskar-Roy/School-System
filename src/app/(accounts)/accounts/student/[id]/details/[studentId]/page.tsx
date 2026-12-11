"use client";

import { useState, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import * as XLSX from "xlsx";
import {
    ArrowLeft, Loader2, Save, X, Edit2, Check,
    Bus, BusFront, ShieldCheck, ShieldX, AlertCircle,
    Download, GraduationCap, Receipt, TrendingUp,
} from "lucide-react";
import toast from "react-hot-toast";
import {
    useGetClassroomsWithFeesQuery,
    useGetStudentDetailQuery,
    useUpdateExamEligibilityMutation,
    useUpdateTransportOptedMutation,
    useUpsertStudentMonthlyFeeMutation,
    type MonthlyBreakdown,
} from "@/redux/api/accountsApi";
import { apiErrorMessage } from "@/lib/apiError";
import { inr, longDate } from "@/components/accounts/helpers";
import { ModalShell } from "../../../../feeForms";

const MONTHS = [
    { value: 1, label: "Jan", full: "January" },
    { value: 2, label: "Feb", full: "February" },
    { value: 3, label: "Mar", full: "March" },
    { value: 4, label: "Apr", full: "April" },
    { value: 5, label: "May", full: "May" },
    { value: 6, label: "Jun", full: "June" },
    { value: 7, label: "Jul", full: "July" },
    { value: 8, label: "Aug", full: "August" },
    { value: 9, label: "Sep", full: "September" },
    { value: 10, label: "Oct", full: "October" },
    { value: 11, label: "Nov", full: "November" },
    { value: 12, label: "Dec", full: "December" },
];

type MonthStatus = "paid" | "partial" | "unpaid" | "current" | "upcoming" | "before";

const toNum = (v: string) => (v.trim() === "" ? 0 : Number(v));

/** The editable parts of a month, held as text so a field can be cleared while typing. */
type EditValues = { transportFees: string; otherFees: string; otherFeesRemarks: string; discount: string; previousAmount: string };

export default function StudentDetailsPage() {
    const params = useParams();
    const router = useRouter();
    const classroomId = Array.isArray(params?.id) ? (params.id as string[])[0] : ((params?.id as string) ?? "");
    const studentIdRaw = params?.studentId;
    const studentId = Array.isArray(studentIdRaw) ? studentIdRaw[0] : (studentIdRaw as string) ?? "";

    const now = new Date();
    const thisYear = now.getFullYear();
    const thisMonth = now.getMonth() + 1;
    const [year, setYear] = useState(thisYear);

    const { data: student, isLoading, isFetching, isError, refetch } = useGetStudentDetailQuery({
        studentId,
        year,
    }, { skip: !studentId });
    const { data: classrooms = [] } = useGetClassroomsWithFeesQuery();
    const className = student?.classroom.name ?? classrooms.find((c) => c.classroomId === classroomId)?.className ?? "the class";

    const [updateEligibility, { isLoading: isUpdatingEligibility }] = useUpdateExamEligibilityMutation();
    const [updateTransportOpted, { isLoading: isUpdatingTransport }] = useUpdateTransportOptedMutation();
    const [upsertMonthlyFee, { isLoading: isSavingMonthly }] = useUpsertStudentMonthlyFeeMutation();

    const [editingMonth, setEditingMonth] = useState<number | null>(null);
    const [editValues, setEditValues] = useState<EditValues | null>(null);

    // Confirmation dialog state for the two toggles
    type ConfirmKind = "eligibility" | "transport" | null;
    const [confirmDialog, setConfirmDialog] = useState<{
        kind: ConfirmKind;
        nextValue: boolean;
    } | null>(null);
    const openConfirm = (kind: ConfirmKind) => {
        if (!student) return;
        if (kind === "eligibility") {
            setConfirmDialog({ kind, nextValue: !student.examEligibility });
        } else if (kind === "transport") {
            setConfirmDialog({ kind, nextValue: !student.transportOpted });
        }
    };
    const closeConfirm = () => setConfirmDialog(null);

    const isTransportYes = !!student?.transportOpted;

    const statusOf = (m: MonthlyBreakdown): MonthStatus => {
        if (m.billable === false) return "before";
        if (m.isPaid) return "paid";
        if (m.paidAmount > 0) return "partial";
        if (year < thisYear || (year === thisYear && m.month < thisMonth)) return "unpaid";
        if (year === thisYear && m.month === thisMonth) return "current";
        return "upcoming";
    };

    const handleStartEdit = (month: MonthlyBreakdown) => {
        setEditingMonth(month.month);
        setEditValues({
            transportFees: String(isTransportYes ? month.transportFees : 0),
            otherFees: String(month.otherFees),
            otherFeesRemarks: month.otherFeesRemarks ?? "",
            discount: String(month.discount),
            previousAmount: String(month.previousAmount),
        });
    };

    const handleCancelEdit = () => {
        setEditingMonth(null);
        setEditValues(null);
    };

    // What the month would come to with the typed values, worked out the way the server does it.
    const preview = (m: MonthlyBreakdown, v: EditValues) => {
        const numbers = { transportFees: toNum(v.transportFees), otherFees: toNum(v.otherFees), previousAmount: toNum(v.previousAmount), discount: toNum(v.discount) };
        const invalid = Object.entries(numbers).filter(([, n]) => !Number.isFinite(n) || n < 0).map(([key]) => key);
        // The discount can't exceed tuition + transport + other + previous due.
        const charges = m.tuitionFees + (isTransportYes ? numbers.transportFees : 0) + numbers.otherFees + numbers.previousAmount;
        const discountTooBig = numbers.discount > charges;
        const total = Math.max(0, charges - numbers.discount) + m.penalty + (m.annualContributionRequired ?? 0);
        return { numbers, invalid, charges, discountTooBig, total, stillOwed: Math.max(0, total - m.paidAmount) };
    };

    const handleSaveMonth = async (m: MonthlyBreakdown) => {
        if (!editValues) return;
        const p = preview(m, editValues);
        if (p.invalid.length || p.discountTooBig) return;
        try {
            await upsertMonthlyFee({
                studentId,
                classroomId: classroomId || student?.classroom.id || "",
                month: m.month,
                year,
                // If transport is not opted-in, always force 0 for transport fees.
                transportFees: isTransportYes ? p.numbers.transportFees : 0,
                otherFees: p.numbers.otherFees,
                otherFeesRemarks: editValues.otherFeesRemarks.trim() || undefined,
                discount: p.numbers.discount,
                previousAmount: p.numbers.previousAmount,
            }).unwrap();
            toast.success(`${MONTHS[m.month - 1].full} fees saved.`);
            setEditingMonth(null);
            setEditValues(null);
            refetch();
        } catch (err) {
            toast.error(apiErrorMessage(err, `${MONTHS[m.month - 1].full} fees weren't saved. Check your connection and try again.`));
        }
    };

    const handleConfirmToggle = async () => {
        if (!student || !confirmDialog) return;
        const { kind, nextValue } = confirmDialog;
        try {
            if (kind === "eligibility") {
                await updateEligibility({ studentId, examEligibility: nextValue }).unwrap();
                toast.success(nextValue ? `${student.fullName} is now eligible for exams.` : `${student.fullName} is no longer eligible for exams.`);
            } else if (kind === "transport") {
                const res = await updateTransportOpted({ studentId, transportOpted: nextValue }).unwrap();
                toast.success(nextValue
                    ? "Transport turned on. You can now enter transport fees."
                    : `Transport turned off.${res.clearedMonths ? ` Transport fees removed from ${res.clearedMonths} unpaid ${res.clearedMonths === 1 ? "month" : "months"}.` : ""}`);
            }
            closeConfirm();
            refetch();
        } catch (err) {
            toast.error(apiErrorMessage(err, kind === "eligibility"
                ? "Exam eligibility wasn't changed. Check your connection and try again."
                : "Transport wasn't changed. Check your connection and try again."));
            closeConfirm();
        }
    };

    const penaltyTotal = useMemo(() => student?.monthlyBreakdown.reduce((s, m) => s + m.penalty, 0) ?? 0, [student]);

    const handleExportToExcel = () => {
        if (!student) return;
        try {
            // Build header row
            const headers = [
                "Month",
                "Tuition", "Transport", "Annual", "Other Fees",
                "Remarks", "Penalty", "Prev. Due", "Discount",
                "Total", "Status", "Paid Amount", "Payment Mode",
            ];

            // Build data rows
            const rows: (string | number)[][] = student.monthlyBreakdown.map((m) => [
                MONTHS[m.month - 1].full,
                m.tuitionFees,
                m.transportFees,
                m.annualChargesApplicable ? m.annualCharges : 0,
                m.otherFees,
                m.otherFeesRemarks ?? "",
                m.penalty,
                m.previousAmount,
                m.discount,
                m.totalAmount,
                m.isPaid ? "Paid" : "Unpaid",
                m.paidAmount,
                m.paymentMode ?? "",
            ]);

            // Add totals row
            const k = student.kpis;
            rows.push([
                "TOTAL " + year,
                k.totalTuition,
                k.totalTransport,
                k.totalAnnual,
                k.totalOther,
                "",
                penaltyTotal,
                k.totalPrevDue,
                k.totalDiscount,
                k.totalOverall,
                "Paid ₹" + k.totalPaid,
                k.totalPaid,
                "Due ₹" + k.totalDue,
            ]);

            const worksheet = XLSX.utils.aoa_to_sheet([
                [`Student Fee Statement — ${student.fullName} (${student.admissionNumber}) — ${year}`],
                [`Classroom: ${student.classroom.name} • Class roll: ${student.classRoll ?? "not set"}`],
                [],
                headers,
                ...rows,
            ]);

            // Set column widths
            worksheet["!cols"] = [
                { wch: 14 }, { wch: 11 }, { wch: 11 }, { wch: 11 },
                { wch: 11 }, { wch: 18 }, { wch: 11 }, { wch: 11 },
                { wch: 11 }, { wch: 11 }, { wch: 10 }, { wch: 12 }, { wch: 14 },
            ];

            // Merge title across all columns
            worksheet["!merges"] = [
                { s: { r: 0, c: 0 }, e: { r: 0, c: 12 } },
                { s: { r: 1, c: 0 }, e: { r: 1, c: 12 } },
            ];

            const workbook = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(workbook, worksheet, "Fee Statement");

            const fileName = `${student.fullName.replace(/\s+/g, "_")}_${year}_Fee_Statement.xlsx`;
            XLSX.writeFile(workbook, fileName);
            toast.success(`Fee statement for ${year} exported.`);
        } catch {
            toast.error("The statement couldn't be exported. Try again, or refresh the page first.");
        }
    };

    const kpis = student?.kpis;

    // Years around this one, plus whichever year is being viewed.
    const yearOptions = Array.from(new Set([...Array.from({ length: 5 }, (_, i) => thisYear + 1 - i), year])).sort((a, b) => b - a);
    const backHref = classroomId ? `/accounts/student/${classroomId}` : "/accounts";
    const goBack = () => (window.history.length > 1 ? router.back() : router.push(backHref));

    if (isLoading) {
        return (
            <div className="flex justify-center items-center min-h-[400px]">
                <Loader2 className="w-10 h-10 animate-spin text-amber-500" />
            </div>
        );
    }

    if (isError || !student) {
        return (
            <div className="text-center py-16">
                <p className="text-gray-700 font-medium">This student&apos;s fees didn&apos;t load</p>
                <p className="text-gray-500 text-sm mt-1 max-w-md mx-auto">It might be a temporary problem — try again in a moment. If the student has left the school, go back to the class list.</p>
                <div className="mt-5 flex flex-wrap justify-center gap-3">
                    <button type="button" onClick={() => refetch()} className="px-5 py-2 bg-amber-500 text-white rounded-lg hover:bg-amber-600 transition-colors font-medium shadow-md">
                        Try again
                    </button>
                    <Link href={backHref} className="px-5 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 transition-colors font-medium">
                        Back to {className}
                    </Link>
                </div>
            </div>
        );
    }

    // While a month is edited: what changes, what was already received, and anything that blocks saving.
    const editNote = (m: MonthlyBreakdown, p: ReturnType<typeof preview>) => {
        const full = MONTHS[m.month - 1].full;
        return (
            <div className="px-4 py-3 text-xs text-gray-700 space-y-1 max-lg:px-0 max-lg:py-0" aria-live="polite">
                {m.paidAmount > 0 && (
                    <p className="text-amber-800">{inr(m.paidAmount)} has already been received for {full}. It stays credited to the month.</p>
                )}
                {(m.annualContributionRequired ?? 0) > 0 && (
                    <p>{inr(m.annualContributionRequired)} of overdue annual fees is added to this month automatically, because the annual due date has passed.</p>
                )}
                {!isTransportYes && <p className="text-gray-500">Transport is off for this student.</p>}
                {p.invalid.length > 0 && <p className="font-medium text-red-700">Enter ₹0 or more in every amount.</p>}
                {p.discountTooBig && <p className="font-medium text-red-700">The discount is more than the month&apos;s fees. Lower it to {inr(p.charges)} or less.</p>}
                <p>
                    New total <span className="font-bold text-gray-900">{inr(p.total)}</span>
                    {p.total !== m.totalAmount && <span className="text-gray-500"> (was {inr(m.totalAmount)})</span>}
                    {m.paidAmount > 0 && <span className="text-gray-500"> · {inr(p.stillOwed)} still owed after what was received</span>}
                </p>
            </div>
        );
    };

    const monthsBilled = student.kpis.billedMonths ?? student.monthlyBreakdown.length;
    const earlierDues = student.earlierDues ?? [];
    const extras = (kpis?.totalOther ?? 0) + penaltyTotal - (kpis?.totalDiscount ?? 0);

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-4">
                    <button
                        type="button"
                        onClick={goBack}
                        className="flex items-center gap-2 text-sm text-gray-600 hover:text-amber-600 transition-colors"
                    >
                        <ArrowLeft size={18} />
                        <span className="font-medium">Back</span>
                    </button>
                    <div className="h-5 w-px bg-gray-200" />
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 shrink-0 rounded-full bg-amber-500 text-white flex items-center justify-center font-semibold shadow-sm">
                            {student.fullName.charAt(0)}
                        </div>
                        <div className="min-w-0">
                            <h1 className="text-xl font-bold text-gray-900">{student.fullName}</h1>
                            <p className="text-xs text-gray-500">
                                {student.classroom.name} · Class roll {student.classRoll ?? "not set"} · Adm {student.admissionNumber}
                            </p>
                        </div>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <label htmlFor="fee-year" className="sr-only">Year</label>
                    <select
                        id="fee-year"
                        value={year}
                        onChange={(e) => { setYear(Number(e.target.value)); handleCancelEdit(); }}
                        className="bg-white text-sm text-gray-800 rounded-lg px-3 py-2 border border-gray-200 focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none"
                    >
                        {yearOptions.map((y) => (
                            <option key={y} value={y}>{y}</option>
                        ))}
                    </select>
                    <button
                        type="button"
                        onClick={handleExportToExcel}
                        className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white text-sm rounded-lg hover:bg-emerald-700 transition-colors font-medium shadow-sm"
                    >
                        <Download size={16} />
                        Export to Excel
                    </button>
                </div>
            </div>

            {/* Status strip — eligibility + transport */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 flex flex-wrap items-center gap-3">
                <div className="inline-flex items-stretch rounded-lg overflow-hidden border border-gray-200">
                    <span className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold ${
                        student.examEligibility
                            ? 'bg-green-50 text-green-700'
                            : 'bg-red-50 text-red-700'
                    }`}>
                        {student.examEligibility ? <ShieldCheck size={14} /> : <ShieldX size={14} />}
                        {student.examEligibility ? 'Exam Eligible' : 'Not Eligible'}
                    </span>
                    <button
                        type="button"
                        onClick={() => openConfirm("eligibility")}
                        aria-label="Change exam eligibility"
                        className="px-2.5 py-1.5 bg-white text-gray-600 hover:bg-amber-50 hover:text-amber-700 border-l border-gray-200 transition-colors"
                        title="Edit exam eligibility"
                    >
                        <Edit2 size={13} />
                    </button>
                </div>

                <div className="inline-flex items-stretch rounded-lg overflow-hidden border border-gray-200">
                    <span className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold ${
                        student.transportOpted
                            ? 'bg-blue-50 text-blue-700'
                            : 'bg-gray-50 text-gray-700'
                    }`}>
                        {student.transportOpted ? <BusFront size={14} /> : <Bus size={14} />}
                        Transport · {student.transportOpted ? 'Yes' : 'No'}
                    </span>
                    <button
                        type="button"
                        onClick={() => openConfirm("transport")}
                        aria-label="Change school transport"
                        className="px-2.5 py-1.5 bg-white text-gray-600 hover:bg-amber-50 hover:text-amber-700 border-l border-gray-200 transition-colors"
                        title="Edit transport status"
                    >
                        <Edit2 size={13} />
                    </button>
                </div>

                <div className="ml-auto text-xs text-gray-500">
                    {kpis?.paidMonths ?? 0} / {monthsBilled} months paid in {year}
                    {isFetching && <span className="ml-2">Updating...</span>}
                </div>
            </div>

            {earlierDues.length > 0 && (
                <div role="status" className="bg-amber-50 border-l-4 border-amber-500 p-4 rounded-md">
                    <p className="text-sm text-amber-800">
                        <strong>{inr(student.kpis.earlierDueTotal)}</strong> is still owed from earlier years ({earlierDues.map((d) => `${MONTHS[d.month - 1].label} ${d.year}`).join(", ")}). Months are paid in order, so collect those first.{" "}
                        {earlierDues[0].year !== year && (
                            <button type="button" onClick={() => setYear(earlierDues[0].year)} className="font-semibold underline underline-offset-2 hover:text-amber-950">
                                Show {earlierDues[0].year}
                            </button>
                        )}
                    </p>
                </div>
            )}

            {/* KPI cards */}
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
                <KpiCard title="Tuition" value={inr(kpis?.totalTuition ?? 0)} icon={<GraduationCap size={18} />} accent="rose" />
                <KpiCard title="Transport" value={inr(kpis?.totalTransport ?? 0)} icon={<Bus size={18} />} accent="blue" />
                <KpiCard
                    title="Annual"
                    value={inr(kpis?.totalAnnual ?? 0)}
                    icon={<TrendingUp size={18} />}
                    accent="purple"
                    note={(kpis?.totalAnnual ?? 0) > 0 && student.annualSummary ? `${inr(student.annualSummary.paid)} paid, ${inr(student.annualSummary.remaining)} left${student.annualSummary.isOverdue ? ", overdue" : ""}` : undefined}
                />
                <KpiCard title="Paid" value={inr(kpis?.totalPaid ?? 0)} icon={<Check size={18} />} accent="green" />
                <KpiCard
                    title="Other + Penalty − Discount"
                    value={inr(extras)}
                    icon={<Receipt size={18} />}
                    accent="amber"
                    note={`Other ${inr(kpis?.totalOther ?? 0)}, penalty ${inr(penaltyTotal)}, discount ${inr(kpis?.totalDiscount ?? 0)}`}
                />
                <KpiCard title="Due" value={inr(kpis?.totalDue ?? 0)} icon={<Receipt size={18} />} accent="red" highlight note={`of ${inr(kpis?.totalOverall ?? 0)} billed`} />
            </div>

            {/* Fee breakdown — clean minimalistic table */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between gap-3">
                    <div>
                        <h2 className="text-sm font-bold text-gray-900 uppercase tracking-wide">Monthly Fee Breakdown</h2>
                        <p className="text-xs text-gray-500 mt-0.5">
                            Click pencil to edit an unpaid month&apos;s {isTransportYes ? "transport, " : ""}other, prev due or discount. Paid months can&apos;t be changed.
                            {!isTransportYes && (
                                <span className="text-amber-600 font-medium"> Transport is off for this student, so transport fees stay at ₹0. Turn it on to enter fees.</span>
                            )}
                        </p>
                    </div>
                    <div className="text-xs text-gray-500 shrink-0">
                        Year <span className="font-semibold text-gray-900">{year}</span>
                    </div>
                </div>

                {student.monthlyBreakdown.length === 0 ? (
                    <div className="text-center py-12">
                        <p className="text-gray-500 font-medium">No fees for {year}</p>
                        <p className="text-gray-500 text-sm mt-1">Pick another year, or check the class&apos;s fee settings in Fee Management.</p>
                    </div>
                ) : (
                <>
                {/* Phones and tablets: one month per row, figures as label/value pairs */}
                <ul className="divide-y divide-gray-100 lg:hidden">
                    {student.monthlyBreakdown.map((m) => {
                        const isEditing = editingMonth === m.month && editValues !== null;
                        const full = MONTHS[m.month - 1].full;
                        const status = statusOf(m);
                        const canEdit = m.billable !== false && !m.isPaid;
                        const p = isEditing && editValues ? preview(m, editValues) : null;
                        const items: [string, number, string?][] = [
                            ["Tuition", m.tuitionFees],
                            ["Transport", m.transportFees],
                            ["Annual", m.annualChargesApplicable ? m.annualCharges : 0],
                            ["Other", m.otherFees],
                            ["Penalty", m.penalty],
                            ["Prev. due", m.previousAmount],
                            ["Discount", m.discount, "−"],
                        ];
                        const numField = (key: keyof EditValues, label: string) => editValues && (
                            <label className="block text-xs font-semibold text-gray-600">
                                {label}
                                <span className="relative mt-1 block">
                                    <span aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-500">₹</span>
                                    <input
                                        type="number"
                                        inputMode="decimal"
                                        min={0}
                                        value={editValues[key]}
                                        onChange={(e) => setEditValues({ ...editValues, [key]: e.target.value })}
                                        className="h-10 w-full rounded-lg border border-amber-300 pl-7 pr-2 text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-amber-500"
                                    />
                                </span>
                            </label>
                        );
                        return (
                            <li key={m.month} className={`relative py-4 pl-6 pr-4 ${isEditing ? "bg-amber-50/60" : ""}`}>
                                <span aria-hidden="true" className={`absolute bottom-4 left-3 top-4 w-1 rounded-full ${status === "paid" ? "bg-emerald-500" : status === "unpaid" || status === "partial" ? "bg-rose-400" : status === "current" ? "bg-orange-400" : "bg-gray-300"}`} />
                                <div className="flex items-start justify-between gap-3">
                                    <div>
                                        <p className="font-semibold text-gray-900">{full}</p>
                                        <div className="mt-1"><StatusBadge status={status} /></div>
                                    </div>
                                    <div className="text-right">
                                        <p className={`text-base font-bold ${status === "paid" ? "text-gray-900" : status === "before" ? "text-gray-500" : "text-rose-700"}`}>{inr(m.totalAmount)}</p>
                                        {m.paidAmount > 0 && (
                                            <p className="text-xs text-gray-500">{m.isPaid ? `Paid ${inr(m.paidAmount)}` : `${inr(m.paidAmount)} paid${m.balance > 0 ? `, ${inr(m.balance)} left` : ""}`}</p>
                                        )}
                                    </div>
                                </div>
                                {isEditing && editValues && p ? (
                                    <div className="mt-3 space-y-3">
                                        <div className="grid grid-cols-2 gap-3">
                                            {isTransportYes ? numField("transportFees", "Transport") : <p className="self-end text-xs italic text-gray-500">Transport is off</p>}
                                            {numField("otherFees", "Other")}
                                            {numField("previousAmount", "Prev. due")}
                                            {numField("discount", "Discount")}
                                        </div>
                                        <label className="block text-xs font-semibold text-gray-600">
                                            Remarks
                                            <input
                                                type="text"
                                                value={editValues.otherFeesRemarks}
                                                onChange={(e) => setEditValues({ ...editValues, otherFeesRemarks: e.target.value })}
                                                placeholder="e.g. Lab fee"
                                                className="mt-1 h-10 w-full rounded-lg border border-amber-300 px-3 text-sm outline-none focus:ring-2 focus:ring-amber-500"
                                            />
                                        </label>
                                        {editNote(m, p)}
                                        <div className="grid grid-cols-2 gap-2">
                                            <button type="button" onClick={handleCancelEdit} className="min-h-10 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-100">Cancel</button>
                                            <button
                                                type="button"
                                                onClick={() => handleSaveMonth(m)}
                                                disabled={isSavingMonthly || !!p.invalid.length || p.discountTooBig}
                                                className="flex min-h-10 items-center justify-center gap-2 rounded-lg bg-emerald-600 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                                            >
                                                {isSavingMonthly ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Save {full}
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <>
                                        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-4">
                                            {items.filter(([, v]) => v > 0).map(([label, v, sign]) => (
                                                <div key={label} className="flex justify-between gap-2 sm:block">
                                                    <dt className="text-gray-500">{label}</dt>
                                                    <dd className="font-medium text-gray-900">{sign ?? ""}{inr(v)}</dd>
                                                </div>
                                            ))}
                                        </dl>
                                        {m.otherFeesRemarks && <p className="mt-2 text-sm italic text-gray-500">Remarks: {m.otherFeesRemarks}</p>}
                                        {canEdit && (
                                            <button type="button" onClick={() => handleStartEdit(m)} className="mt-3 flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-amber-300 bg-white text-sm font-semibold text-amber-700 hover:bg-amber-50">
                                                <Edit2 size={15} /> Edit {full}
                                            </button>
                                        )}
                                    </>
                                )}
                            </li>
                        );
                    })}
                </ul>
                <div className="border-t-2 border-gray-200 bg-gray-50 px-4 py-4 lg:hidden">
                    <p className="text-sm font-bold uppercase tracking-wide text-gray-900">Total {year}</p>
                    <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-4">
                        {([
                            ["Tuition", kpis?.totalTuition ?? 0],
                            ["Transport", kpis?.totalTransport ?? 0],
                            ["Annual", kpis?.totalAnnual ?? 0],
                            ["Other", kpis?.totalOther ?? 0],
                            ["Penalty", penaltyTotal],
                            ["Prev. due", kpis?.totalPrevDue ?? 0],
                            ["Discount", kpis?.totalDiscount ?? 0],
                            ["Total billed", kpis?.totalOverall ?? 0],
                        ] as [string, number][]).map(([label, v]) => (
                            <div key={label} className="flex justify-between gap-2 sm:block">
                                <dt className="text-gray-500">{label}</dt>
                                <dd className="font-semibold text-gray-900">{inr(v)}</dd>
                            </div>
                        ))}
                    </dl>
                    <p className="mt-2 text-sm text-gray-700">Paid {inr(kpis?.totalPaid ?? 0)} · Due {inr(kpis?.totalDue ?? 0)}</p>
                </div>

                <div className="hidden overflow-x-auto lg:block">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="bg-gray-50 border-b border-gray-200">
                                <th className="sticky left-0 z-10 bg-gray-50 px-4 py-3 text-left text-[11px] font-semibold text-gray-500 uppercase tracking-wider border-r border-gray-200 min-w-[110px]">
                                    Month
                                </th>
                                <Th>Tuition</Th>
                                <Th accent="blue">Transport</Th>
                                <Th accent="purple">Annual</Th>
                                <Th accent="amber">Other</Th>
                                <Th accent="amber" align="left">Remarks</Th>
                                <Th accent="rose">Penalty</Th>
                                <Th accent="orange">Prev. Due</Th>
                                <Th accent="green">Discount</Th>
                                <Th>Total</Th>
                                <Th>Status</Th>
                                <th className="sticky right-0 z-10 bg-gray-50 border-l border-gray-200 px-4 py-3 text-center text-[11px] font-semibold text-gray-500 uppercase tracking-wider min-w-[80px]">
                                    Action
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {student.monthlyBreakdown.map((m) => {
                                const isEditing = editingMonth === m.month && editValues !== null;
                                const short = MONTHS[m.month - 1].label;
                                const full = MONTHS[m.month - 1].full;
                                const status = statusOf(m);
                                const canEdit = m.billable !== false && !m.isPaid;
                                const p = isEditing ? preview(m, editValues) : null;

                                return (
                                    <MonthRows
                                        key={m.month}
                                        colSpan={12}
                                        note={isEditing && p ? editNote(m, p) : null}
                                    >
                                    <tr
                                        className={`transition-colors ${
                                            isEditing
                                                ? 'bg-amber-50/60'
                                                : status === "paid"
                                                    ? 'bg-white hover:bg-gray-50'
                                                    : status === "unpaid" || status === "partial"
                                                        ? 'bg-rose-50/20 hover:bg-rose-50/30'
                                                        : 'hover:bg-gray-50'
                                        }`}
                                    >
                                        <td className="sticky left-0 z-10 bg-inherit px-4 py-3 border-r border-gray-100">
                                            <div className="flex items-center gap-2">
                                                <span className={`w-1 h-7 rounded-full ${
                                                    status === "paid" ? 'bg-emerald-500' : status === "unpaid" || status === "partial" ? 'bg-rose-400' : status === "current" ? 'bg-orange-400' : 'bg-gray-300'
                                                }`} />
                                                <div>
                                                    <div className="font-semibold text-gray-900 text-sm">{short}</div>
                                                    <div className="text-[11px] text-gray-500">{full}</div>
                                                </div>
                                            </div>
                                        </td>
                                        <Td>{inr(m.tuitionFees)}</Td>
                                        <Td accent="blue">
                                            {isEditing && editValues ? (
                                                isTransportYes ? (
                                                    <InlineNum
                                                        label={`${full} transport fees`}
                                                        value={editValues.transportFees}
                                                        onChange={(v) => setEditValues({ ...editValues, transportFees: v })}
                                                    />
                                                ) : (
                                                    <span
                                                        className="inline-flex items-center gap-1 text-xs text-gray-500 italic"
                                                        title="Enable transport status to edit transport fees"
                                                    >
                                                        <Bus size={12} /> Disabled
                                                    </span>
                                                )
                                            ) : (
                                                <Money text={m.transportFees} colorClass="text-blue-700" />
                                            )}
                                        </Td>
                                        <Td accent="purple">
                                            <Money text={m.annualChargesApplicable ? m.annualCharges : 0} colorClass="text-purple-700" empty="—" />
                                        </Td>
                                        <Td accent="amber">
                                            {isEditing && editValues ? (
                                                <InlineNum
                                                    label={`${full} other fees`}
                                                    value={editValues.otherFees}
                                                    onChange={(v) => setEditValues({ ...editValues, otherFees: v })}
                                                />
                                            ) : (
                                                <Money text={m.otherFees} colorClass="text-amber-700" />
                                            )}
                                        </Td>
                                        <Td accent="amber" align="left" className="max-w-[180px] min-w-[120px]" nowrap={false}>
                                            {isEditing && editValues ? (
                                                <input
                                                    type="text"
                                                    aria-label={`${full} remarks`}
                                                    value={editValues.otherFeesRemarks}
                                                    onChange={(e) => setEditValues({ ...editValues, otherFeesRemarks: e.target.value })}
                                                    placeholder="e.g. Lab fee"
                                                    className="w-full px-2 py-1 text-xs border border-amber-300 rounded outline-none focus:ring-1 focus:ring-amber-500"
                                                />
                                            ) : (
                                                <span className="text-xs text-gray-500 line-clamp-2 italic">
                                                    {m.otherFeesRemarks || "—"}
                                                </span>
                                            )}
                                        </Td>
                                        <Td accent="rose">
                                            <Money text={m.penalty} colorClass="text-rose-700" />
                                        </Td>
                                        <Td accent="orange">
                                            {isEditing && editValues ? (
                                                <InlineNum
                                                    label={`${full} previous due`}
                                                    value={editValues.previousAmount}
                                                    onChange={(v) => setEditValues({ ...editValues, previousAmount: v })}
                                                />
                                            ) : (
                                                <Money text={m.previousAmount} colorClass="text-orange-700" />
                                            )}
                                        </Td>
                                        <Td accent="green">
                                            {isEditing && editValues ? (
                                                <InlineNum
                                                    label={`${full} discount`}
                                                    value={editValues.discount}
                                                    onChange={(v) => setEditValues({ ...editValues, discount: v })}
                                                />
                                            ) : (
                                                <Money text={m.discount} colorClass="text-green-700" />
                                            )}
                                        </Td>
                                        <Td>
                                            <div className={`font-bold text-sm ${status === "paid" ? "text-gray-900" : status === "before" ? "text-gray-500" : "text-rose-700"}`}>
                                                {inr(m.totalAmount)}
                                            </div>
                                            {m.paidAmount > 0 && (
                                                <div className="text-[10px] text-gray-500 mt-0.5">
                                                    {m.isPaid ? `Paid ${inr(m.paidAmount)}` : `${inr(m.paidAmount)} paid${m.balance > 0 ? `, ${inr(m.balance)} left` : ""}`}
                                                </div>
                                            )}
                                        </Td>
                                        <Td>
                                            <StatusBadge status={status} />
                                        </Td>
                                        {/* Stays in view while the table scrolls sideways, so Save is never off-screen. */}
                                        <td className={`sticky right-0 z-10 border-l border-gray-100 px-4 py-3 text-center ${isEditing ? "bg-amber-50" : "bg-white"}`}>
                                            {isEditing ? (
                                                <div className="inline-flex items-center gap-1">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleSaveMonth(m)}
                                                        disabled={isSavingMonthly || !!p?.invalid.length || !!p?.discountTooBig}
                                                        aria-label={`Save ${full} fees`}
                                                        className="p-1.5 bg-emerald-100 text-emerald-700 rounded hover:bg-emerald-200 disabled:opacity-50 disabled:cursor-not-allowed"
                                                        title="Save"
                                                    >
                                                        {isSavingMonthly ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={handleCancelEdit}
                                                        aria-label={`Cancel editing ${full}`}
                                                        className="p-1.5 bg-gray-100 text-gray-700 rounded hover:bg-gray-200"
                                                        title="Cancel"
                                                    >
                                                        <X size={14} />
                                                    </button>
                                                </div>
                                            ) : canEdit ? (
                                                <button
                                                    type="button"
                                                    onClick={() => handleStartEdit(m)}
                                                    aria-label={`Edit ${full} fees`}
                                                    className="p-1.5 bg-gray-100 text-amber-700 rounded hover:bg-amber-100 transition-colors"
                                                    title="Edit this month"
                                                >
                                                    <Edit2 size={14} />
                                                </button>
                                            ) : (
                                                <span className="text-gray-300 text-xs">—</span>
                                            )}
                                        </td>
                                    </tr>
                                    </MonthRows>
                                );
                            })}

                            {/* Totals row */}
                            <tr className="bg-gray-50 border-t-2 border-gray-200">
                                <td className="sticky left-0 z-10 bg-gray-50 px-4 py-3 border-r border-gray-200 font-bold text-gray-900 text-xs uppercase tracking-wide max-md:whitespace-nowrap!">
                                    Total {year}
                                </td>
                                <Td bold accent="rose">{inr(kpis?.totalTuition ?? 0)}</Td>
                                <Td bold accent="blue">{inr(kpis?.totalTransport ?? 0)}</Td>
                                <Td bold accent="purple">{inr(kpis?.totalAnnual ?? 0)}</Td>
                                <Td bold accent="amber">{inr(kpis?.totalOther ?? 0)}</Td>
                                <Td align="left" className="text-gray-400">—</Td>
                                <Td bold accent="rose">{inr(penaltyTotal)}</Td>
                                <Td bold accent="orange">{inr(kpis?.totalPrevDue ?? 0)}</Td>
                                <Td bold accent="green">{inr(kpis?.totalDiscount ?? 0)}</Td>
                                <Td bold>{inr(kpis?.totalOverall ?? 0)}</Td>
                                <Td>
                                    <div className="text-[11px] text-gray-700 leading-tight">
                                        Paid {inr(kpis?.totalPaid ?? 0)}<br />
                                        Due {inr(kpis?.totalDue ?? 0)}
                                    </div>
                                </Td>
                                <td className="sticky right-0 z-10 bg-gray-50 border-l border-gray-200" />
                            </tr>
                        </tbody>
                    </table>
                </div>
                </>
                )}

                <div className="bg-gray-50/60 border-t border-gray-100 px-5 py-3 text-[11px] text-gray-500 flex items-start gap-1.5">
                    <AlertCircle size={12} className="mt-0.5 shrink-0" />
                    <span>
                        Total = Tuition + Transport + Annual + Other + Penalty + Previous Due − Discount.
                        Pencil icon opens inline editing.
                    </span>
                </div>
            </div>

            {/* Contact details, from the admission record */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="px-5 py-4 border-b border-gray-100">
                    <h2 className="text-sm font-bold text-gray-900 uppercase tracking-wide">Contact Details</h2>
                    <p className="text-xs text-gray-500 mt-0.5">From the student&apos;s admission record.</p>
                </div>
                <dl className="grid gap-x-6 gap-y-4 px-5 py-5 sm:grid-cols-2 lg:grid-cols-3">
                    <Detail label="Parent or guardian" value={student.parentName} />
                    <Detail label="Parent contact" value={student.parentContact} />
                    <Detail label="Primary contact" value={student.primaryContact} />
                    <Detail label="Emergency contact" value={student.secondaryContact} />
                    <Detail label="Email" value={student.email} />
                    <Detail label="Date of birth" value={student.dob ? longDate(student.dob) : null} />
                    <Detail label="Gender" value={student.gender ? student.gender.charAt(0) + student.gender.slice(1).toLowerCase() : null} />
                    <Detail label="Class roll" value={student.classRoll != null ? String(student.classRoll) : null} />
                    <Detail label="Residential address" value={student.residentialAddress} className="sm:col-span-2 lg:col-span-1" />
                </dl>
            </div>

            {/* Confirmation dialog for eligibility / transport toggles */}
            {confirmDialog && confirmDialog.kind && (
                <ConfirmToggleDialog
                    kind={confirmDialog.kind}
                    nextValue={confirmDialog.nextValue}
                    studentName={student.fullName}
                    isLoading={isUpdatingEligibility || isUpdatingTransport}
                    onConfirm={handleConfirmToggle}
                    onCancel={closeConfirm}
                />
            )}
        </div>
    );
}

// ─── Sub-components for the clean table ─────────────────────────────────────────

const ACCENT_TEXT: Record<string, string> = {
    blue: "text-blue-700", purple: "text-purple-700",
    amber: "text-amber-700", rose: "text-rose-700",
    orange: "text-orange-700", green: "text-green-700",
};

const ALIGN: Record<"left" | "right" | "center", string> = { left: "text-left", right: "text-right", center: "text-center" };

/** One month: its row, plus an optional full-width note row under it (used while the month is being edited). */
function MonthRows({ children, note, colSpan }: { children: React.ReactNode; note: React.ReactNode; colSpan: number }) {
    return (
        <>
            {children}
            {note && (
                <tr className="bg-amber-50/60">
                    <td colSpan={colSpan} className="p-0">{note}</td>
                </tr>
            )}
        </>
    );
}

function Th({
    children, accent, align = "right",
}: { children: React.ReactNode; accent?: string; align?: "left" | "right" | "center" }) {
    return (
        <th
            className={`px-3 py-3 ${ALIGN[align]} text-[11px] font-semibold uppercase tracking-wider max-md:whitespace-nowrap! ${
                accent ? ACCENT_TEXT[accent] : "text-gray-500"
            }`}
        >
            {children}
        </th>
    );
}

function Td({
    children, accent, bold, align = "right", className = "", nowrap = true,
}: { children: React.ReactNode; accent?: string; bold?: boolean; align?: "left" | "right" | "center"; className?: string; nowrap?: boolean }) {
    return (
        <td className={`px-3 py-3 ${ALIGN[align]} text-sm ${nowrap ? "max-md:whitespace-nowrap!" : ""} ${bold ? "font-bold" : ""} ${
            accent ? ACCENT_TEXT[accent] : "text-gray-700"
        } ${className}`}>
            {children}
        </td>
    );
}

function Money({ text, colorClass, empty = "" }: { text: number; colorClass: string; empty?: string }) {
    if (!text || text === 0) return <span className="text-gray-300 text-xs">{empty || "—"}</span>;
    return <span className={`font-semibold ${colorClass}`}>{inr(text)}</span>;
}

function InlineNum({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
    return (
        <div className="inline-flex items-center justify-end gap-0.5">
            <span className="text-xs text-gray-500">₹</span>
            <input
                type="number"
                aria-label={label}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                className="w-[4.25rem] px-1.5 py-1 text-right text-xs font-semibold border border-amber-300 rounded outline-none focus:ring-1 focus:ring-amber-500"
                min={0}
            />
        </div>
    );
}

/** Each month's status, always as a word. */
function StatusBadge({ status }: { status: MonthStatus }) {
    const map: Record<MonthStatus, { label: string; cls: string }> = {
        paid: { label: "Paid", cls: "bg-emerald-100 text-emerald-700" },
        partial: { label: "Part Paid", cls: "bg-amber-100 text-amber-700" },
        unpaid: { label: "Unpaid", cls: "bg-rose-100 text-rose-700" },
        current: { label: "Due Now", cls: "bg-orange-100 text-orange-700" },
        upcoming: { label: "Not Due Yet", cls: "bg-gray-100 text-gray-600" },
        before: { label: "Pre-admission", cls: "bg-gray-100 text-gray-500" },
    };
    const { label, cls } = map[status];
    return (
        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${cls}`}>
            {status === "paid" && <Check size={10} />} {label}
        </span>
    );
}

function Detail({ label, value, className = "" }: { label: string; value: string | null | undefined; className?: string }) {
    return (
        <div className={`min-w-0 ${className}`}>
            <dt className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">{label}</dt>
            <dd className={`mt-0.5 break-words text-sm ${value ? "text-gray-900" : "text-gray-500"}`}>{value || "Not added"}</dd>
        </div>
    );
}

function KpiCard({
    title, value, icon, accent, highlight, note,
}: {
    title: string; value: string; icon: React.ReactNode;
    accent: "rose" | "blue" | "purple" | "amber" | "green" | "red";
    highlight?: boolean;
    note?: string;
}) {
    const bgMap: Record<string, string> = {
        rose: "bg-rose-50", blue: "bg-blue-50", purple: "bg-purple-50",
        amber: "bg-amber-50", green: "bg-emerald-50", red: "bg-rose-50",
    };
    const fgMap: Record<string, string> = {
        rose: "text-rose-700", blue: "text-blue-700", purple: "text-purple-700",
        amber: "text-amber-700", green: "text-emerald-700", red: "text-rose-700",
    };
    return (
        <div className={`bg-white rounded-lg border p-3.5 ${
            highlight
                ? 'border-rose-300 ring-1 ring-rose-200 shadow-sm'
                : 'border-gray-100'
        }`}>
            <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                    <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">{title}</p>
                    <p className={`mt-1 text-lg font-bold truncate ${
                        highlight ? 'text-rose-700' : 'text-gray-900'
                    }`}>{value}</p>
                </div>
                <div aria-hidden="true" className={`shrink-0 w-8 h-8 rounded-md flex items-center justify-center ${bgMap[accent]} ${fgMap[accent]}`}>
                    {icon}
                </div>
            </div>
            {note && <p className="mt-1 text-[11px] text-gray-500">{note}</p>}
        </div>
    );
}

function ConfirmToggleDialog({
    kind, nextValue, studentName, isLoading, onConfirm, onCancel,
}: {
    kind: "eligibility" | "transport";
    nextValue: boolean;
    studentName: string;
    isLoading: boolean;
    onConfirm: () => void;
    onCancel: () => void;
}) {
    const isEligibility = kind === "eligibility";

    const accent = isEligibility
        ? (nextValue
            ? { bar: "bg-emerald-500", text: "text-emerald-700", pillBg: "bg-emerald-100", pillFg: "text-emerald-700", button: "bg-emerald-600 hover:bg-emerald-700", icon: <ShieldCheck size={22} /> }
            : { bar: "bg-rose-500", text: "text-rose-700", pillBg: "bg-rose-100", pillFg: "text-rose-700", button: "bg-rose-600 hover:bg-rose-700", icon: <ShieldX size={22} /> })
        : (nextValue
            ? { bar: "bg-blue-500", text: "text-blue-700", pillBg: "bg-blue-100", pillFg: "text-blue-700", button: "bg-blue-600 hover:bg-blue-700", icon: <BusFront size={22} /> }
            : { bar: "bg-gray-500", text: "text-gray-700", pillBg: "bg-gray-100", pillFg: "text-gray-700", button: "bg-gray-700 hover:bg-gray-800", icon: <Bus size={22} /> });

    const label = isEligibility
        ? "Exam Eligibility"
        : "Transport Status";
    const currentValue = !nextValue;
    const valueLabel = (v: boolean) => v ? "Yes" : "No";
    const actionVerb = nextValue ? "enable" : "disable";

    return (
        <ModalShell labelledBy="toggle-confirm-title" onClose={onCancel}>
            <div className={`shrink-0 ${accent.bar} text-white px-5 py-4 flex items-center justify-between`}>
                <div className="flex items-center gap-3">
                    {accent.icon}
                    <div>
                        <h3 id="toggle-confirm-title" className="text-base font-bold">Confirm {label} Change</h3>
                        <p className="text-xs opacity-80">{studentName}</p>
                    </div>
                </div>
                <button type="button" onClick={onCancel} className="p-1 hover:bg-white/20 rounded transition-colors" aria-label="Close" title="Close">
                    <X size={18} />
                </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-5">
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 mb-4">
                    <div className="flex items-center justify-between gap-3 text-sm">
                        <div>
                            <p className="text-xs text-gray-500 font-medium uppercase tracking-wide">Currently</p>
                            <span className={`inline-flex items-center gap-1 mt-1 px-2.5 py-1 rounded-full text-xs font-bold ${accent.pillBg} ${accent.pillFg}`}>
                                {valueLabel(currentValue)}
                            </span>
                        </div>
                        <div aria-hidden="true" className="text-gray-400 text-xl">→</div>
                        <div className="text-right">
                            <p className="text-xs text-gray-500 font-medium uppercase tracking-wide">Change to</p>
                            <span className={`inline-flex items-center gap-1 mt-1 px-2.5 py-1 rounded-full text-xs font-bold ${accent.pillBg} ${accent.pillFg}`}>
                                {valueLabel(nextValue)}
                            </span>
                        </div>
                    </div>
                </div>

                <p className="text-sm text-gray-700 mb-1">
                    Are you sure you want to <span className={`font-bold ${accent.text}`}>{actionVerb}</span> {isEligibility ? "exam eligibility" : "transport"} for this student?
                </p>
                {isEligibility ? (
                    <p className="text-xs text-gray-500 mt-1">
                        Exam eligibility controls whether the student can appear for exams and have admit cards generated.
                    </p>
                ) : nextValue ? (
                    <p className="text-xs text-gray-500 mt-1">
                        You can then enter transport fees for each month with its pencil.
                    </p>
                ) : (
                    <p className="text-xs text-gray-500 mt-1">
                        Transport fees will be removed from this month and every later unpaid month. Paid months, and earlier months when the bus was used, keep theirs.
                    </p>
                )}

                <div className="flex gap-3 mt-5">
                    <button
                        type="button"
                        onClick={onCancel}
                        disabled={isLoading}
                        className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 font-medium transition-colors disabled:opacity-50"
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={onConfirm}
                        disabled={isLoading}
                        className={`flex-1 px-4 py-2 text-white rounded-lg font-medium transition-colors disabled:opacity-50 ${accent.button}`}
                    >
                        {isLoading ? (
                            <span className="flex items-center justify-center gap-2">
                                <Loader2 size={14} className="animate-spin" /> Saving...
                            </span>
                        ) : (
                            "Yes, " + (nextValue ? "enable" : "disable")
                        )}
                    </button>
                </div>
            </div>
        </ModalShell>
    );
}
