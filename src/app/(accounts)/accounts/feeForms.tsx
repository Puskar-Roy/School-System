"use client";

import { useEffect, useId, useRef, useState } from "react";
import toast from "react-hot-toast";
import { AlertTriangle, IndianRupee, Loader2, Save, X } from "lucide-react";
import {
    useApplyClassroomOtherFeesMutation,
    useRecordStudentPaymentMutation,
    useUpsertClassroomFeesMutation,
    type ClassroomWithFees,
    type PaymentMode,
    type StudentFeeRecord,
} from "@/redux/api/accountsApi";
import { apiErrorMessage } from "@/lib/apiError";
import { dateOnly, inr, longDate, monthLabel, MONTH_NAMES, parseMoney } from "@/components/accounts/helpers";

// The Accounts portal's pop-up forms: fee settings (with the class-wide other fees), and Record payment.
// They keep the portal's original centred-modal look and the money rules the server enforces.

const inputBase = "w-full py-2 border rounded-lg focus:ring-2 focus:outline-none text-gray-800";
const tones = {
    gray: "border-gray-200 focus:ring-amber-500 focus:border-amber-500",
    amber: "border-amber-200 focus:ring-amber-500 focus:border-amber-500",
    green: "border-gray-200 focus:ring-green-500 focus:border-green-500",
};
/** Input colours for a tone, switching to red when the value is invalid. */
const fieldClass = (tone: keyof typeof tones, invalid?: boolean) => `${inputBase} ${invalid ? invalidRing : tones[tone]}`;
const labelClass = "block text-sm font-semibold text-gray-700 mb-2";
const invalidRing = "border-red-400 focus:ring-red-500 focus:border-red-500";
const errorText = "mt-1 text-xs font-medium text-red-600";

/** The modal frame: dark backdrop, white card. Escape closes it, focus moves in and returns to the opener afterwards. */
export function ModalShell({ labelledBy, onClose, children, className = "max-w-md" }: { labelledBy: string; onClose: () => void; children: React.ReactNode; className?: string }) {
    const ref = useRef<HTMLDivElement>(null);
    const onCloseRef = useRef(onClose);
    // The control that opened the modal, read before any field inside it takes focus.
    const [opener] = useState<HTMLElement | null>(() => (typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null)));
    useEffect(() => {
        onCloseRef.current = onClose;
    });
    useEffect(() => {
        const node = ref.current;
        if (node && !node.contains(document.activeElement)) node.focus();
        const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCloseRef.current();
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("keydown", onKey);
            opener?.focus?.();
        };
    }, [opener]);
    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={labelledBy} tabIndex={-1} className={`bg-white rounded-xl shadow-2xl ${className} w-full max-h-[90dvh] flex flex-col overflow-hidden focus:outline-none`}>
                {children}
            </div>
        </div>
    );
}

/** Rupee input with the old portal's icon prefix. */
function MoneyInput({ id, value, onChange, invalid, describedBy, autoFocus, light = false }: { id: string; value: string; onChange: (v: string) => void; invalid?: boolean; describedBy?: string; autoFocus?: boolean; light?: boolean }) {
    return (
        <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <IndianRupee size={light ? 16 : 18} className="text-gray-500" />
            </div>
            <input
                id={id}
                type="number"
                inputMode="decimal"
                min={0}
                step="any"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                aria-invalid={invalid || undefined}
                aria-describedby={describedBy}
                autoFocus={autoFocus}
                className={`${light ? "pl-9 pr-3 bg-white" : "pl-10 pr-4"} ${fieldClass(light ? "amber" : "gray", invalid)}`}
            />
        </div>
    );
}

// ─── Fee settings (and class-wide other fees) ──────────────────────

/** Fee settings for a class. Open it by passing the class; close by clearing it. */
export function FeeSettingsDialog({ classroom, onClose, onSaved }: { classroom: ClassroomWithFees | null; onClose: () => void; onSaved: () => void }) {
    return classroom ? <FeeSettingsForm key={classroom.classroomId} classroom={classroom} onClose={onClose} onSaved={onSaved} /> : null;
}

function FeeSettingsForm({ classroom, onClose, onSaved }: { classroom: ClassroomWithFees; onClose: () => void; onSaved: () => void }) {
    const titleId = useId();
    const id = useId();
    const [tuition, setTuition] = useState(classroom.tuitionFees ? String(classroom.tuitionFees) : "");
    const [late, setLate] = useState(classroom.lateFees ? String(classroom.lateFees) : "");
    const [annual, setAnnual] = useState(classroom.annualCharges ? String(classroom.annualCharges) : "");
    const [expiry, setExpiry] = useState(dateOnly(classroom.annualFeeExpiryDate));
    const [touched, setTouched] = useState(false);
    const [upsert, { isLoading }] = useUpsertClassroomFeesMutation();

    const t = parseMoney(tuition);
    const l = parseMoney(late);
    const a = parseMoney(annual);
    const tuitionError = t === null ? "Enter an amount of ₹0 or more." : t === 0 ? "Enter the monthly tuition fee." : null;
    const lateError = l === null ? "Enter an amount of ₹0 or more." : null;
    const annualError = a === null ? "Enter an amount of ₹0 or more." : null;
    // The server requires an end date whenever annual charges are set.
    const expiryError = a !== null && a > 0 && !expiry ? "Annual charges need an end date." : null;
    const show = (e: string | null) => (touched ? e : null);

    const save = async () => {
        setTouched(true);
        if (tuitionError || lateError || annualError || expiryError || t === null || l === null || a === null) return;
        try {
            await upsert({ classroomId: classroom.classroomId, tuitionFees: t, lateFees: l, annualCharges: a, annualFeeExpiryDate: expiry || undefined }).unwrap();
            toast.success(`Fee settings saved for ${classroom.className}.`);
            onSaved();
            onClose();
        } catch (err) {
            toast.error(apiErrorMessage(err, "The fee settings weren't saved. Check your connection and try again."));
        }
    };

    const money = (key: string, label: React.ReactNode, value: string, set: (v: string) => void, error: string | null, autoFocus?: boolean) => (
        <div>
            <label htmlFor={`${id}-${key}`} className={labelClass}>{label}</label>
            <MoneyInput id={`${id}-${key}`} value={value} onChange={set} invalid={!!show(error)} describedBy={show(error) ? `${id}-${key}-error` : undefined} autoFocus={autoFocus} />
            {show(error) && <p id={`${id}-${key}-error`} className={errorText}>{error}</p>}
        </div>
    );

    return (
        <ModalShell labelledBy={titleId} onClose={onClose}>
            <div className="shrink-0 bg-white border-b border-gray-200 p-5 sm:p-6 flex items-center justify-between">
                <div>
                    <h2 id={titleId} className="text-2xl font-bold text-gray-800">Fee Settings</h2>
                    <p className="text-sm text-gray-500 mt-1">{classroom.className} · {classroom.totalStudents.toLocaleString("en-IN")} {classroom.totalStudents === 1 ? "student" : "students"}</p>
                </div>
                <button type="button" onClick={onClose} aria-label="Close" className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
                    <X size={24} className="text-gray-600" />
                </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
                {money("tuition", <>Tuition Fees (Monthly) <span className="text-red-500">*</span></>, tuition, setTuition, tuitionError, true)}
                <div>
                    <label htmlFor={`${id}-expiry`} className={labelClass}>
                        Annual Fee Expiry Date {a !== null && a > 0 ? <span className="text-red-500">*</span> : <span className="font-normal text-gray-500">(needed only with annual charges)</span>}
                    </label>
                    <input
                        id={`${id}-expiry`}
                        type="date"
                        value={expiry}
                        onChange={(e) => setExpiry(e.target.value)}
                        aria-invalid={show(expiryError) ? true : undefined}
                        aria-describedby={show(expiryError) ? `${id}-expiry-error` : undefined}
                        className={`px-4 ${fieldClass("gray", !!show(expiryError))}`}
                    />
                    {show(expiryError) ? (
                        <p id={`${id}-expiry-error`} className={errorText}>{expiryError}</p>
                    ) : (
                        expiry && <p className="mt-1 text-xs text-gray-500">Annual charges apply until {longDate(expiry)}.</p>
                    )}
                </div>
                {money("late", <>Late Fees (Penalty) <span className="text-red-500">*</span></>, late, setLate, lateError)}
                {money("annual", "Annual Charges", annual, setAnnual, annualError)}

                <OtherFeesPanel classroom={classroom} />
            </div>

            <div className="shrink-0 bg-gray-50 border-t border-gray-200 p-4 sm:p-6 flex items-center justify-end gap-3">
                <button type="button" onClick={onClose} className="px-6 py-2 border-2 border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 transition-colors font-medium">
                    Cancel
                </button>
                <button type="button" onClick={save} disabled={isLoading} className="flex items-center space-x-2 px-6 py-2 bg-amber-500 text-white rounded-lg hover:bg-amber-600 transition-colors font-medium shadow-md hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed">
                    {isLoading ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
                    <span>{isLoading ? "Saving..." : "Save Changes"}</span>
                </button>
            </div>
        </ModalShell>
    );
}

/** "Other Fees: All Students": one extra charge for every student in the class who hasn't paid for the month. Asks before applying. */
function OtherFeesPanel({ classroom }: { classroom: ClassroomWithFees }) {
    const id = useId();
    const now = new Date();
    const [month, setMonth] = useState(now.getMonth() + 1);
    const [year, setYear] = useState(String(now.getFullYear()));
    const [amount, setAmount] = useState("");
    const [remarks, setRemarks] = useState("");
    const [touched, setTouched] = useState(false);
    const [confirming, setConfirming] = useState(false);
    const [apply, { isLoading }] = useApplyClassroomOtherFeesMutation();

    const n = parseMoney(amount);
    const y = Number(year);
    const amountError = n === null ? "Enter an amount in rupees." : n <= 0 ? "Enter an amount above ₹0." : null;
    const yearError = !Number.isInteger(y) || y < 2000 || y > 2100 ? "Enter a valid year." : null;
    const period = monthLabel(month, y);

    const review = () => {
        setTouched(true);
        if (!amountError && !yearError) setConfirming(true);
    };

    const confirm = async () => {
        if (n === null || yearError) return;
        try {
            const res = await apply({ classroomId: classroom.classroomId, month, year: y, otherFees: n, otherFeesRemarks: remarks.trim() || undefined }).unwrap();
            const applied = `${inr(n)} other fees added for ${res.appliedCount} ${res.appliedCount === 1 ? "student" : "students"}.`;
            const skipped = res.skippedPaidCount ? ` ${res.skippedPaidCount} had already paid, so they were skipped.` : "";
            const notYet = res.skippedNotBilledCount ? ` ${res.skippedNotBilledCount} joined after this month, so they were skipped.` : "";
            toast.success(applied + skipped + notYet);
            setConfirming(false);
        } catch (err) {
            toast.error(apiErrorMessage(err, "The other fees weren't added. Check your connection and try again."));
        }
    };

    return (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-4">
            <div>
                <h3 className="font-semibold text-amber-950">Other Fees — All Students</h3>
                <p className="mt-1 text-xs leading-5 text-amber-800">
                    Apply the same additional charge to every unpaid student in this classroom for a selected month. Paid receipts are not changed.
                </p>
            </div>

            {confirming ? (
                <div className="space-y-3" role="alert">
                    <p className="text-sm text-amber-950">
                        <span className="font-semibold">{inr(n ?? 0)}</span>
                        {remarks.trim() ? <> for {remarks.trim()}</> : null} will be added to the {period} fees of every student in {classroom.className} who hasn&apos;t paid for that month.
                    </p>
                    <p className="flex items-start gap-2 rounded-lg border border-orange-200 bg-white px-3 py-2 text-xs text-orange-900">
                        <AlertTriangle size={15} aria-hidden="true" className="mt-0.5 shrink-0" />
                        <span>This can reach up to {classroom.totalStudents.toLocaleString("en-IN")} students at once. Students who have already paid are skipped.</span>
                    </p>
                    <div className="flex gap-3">
                        <button type="button" onClick={() => setConfirming(false)} disabled={isLoading} className="flex-1 rounded-lg border border-amber-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-amber-100 disabled:opacity-50">
                            Back
                        </button>
                        <button type="button" onClick={confirm} disabled={isLoading} className="flex-1 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50">
                            {isLoading ? "Applying to students..." : "Yes, Apply to All"}
                        </button>
                    </div>
                </div>
            ) : (
                <>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label htmlFor={`${id}-month`} className="block text-xs font-semibold text-gray-700 mb-1">Month</label>
                            <select id={`${id}-month`} value={month} onChange={(e) => setMonth(Number(e.target.value))} className={`px-3 bg-white ${fieldClass("amber")}`}>
                                {MONTH_NAMES.map((name, index) => (
                                    <option key={name} value={index + 1}>{name}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label htmlFor={`${id}-year`} className="block text-xs font-semibold text-gray-700 mb-1">Year</label>
                            <input
                                id={`${id}-year`}
                                type="number"
                                min="2000"
                                value={year}
                                onChange={(e) => setYear(e.target.value)}
                                aria-invalid={touched && yearError ? true : undefined}
                                className={`px-3 bg-white ${fieldClass("amber", touched && !!yearError)}`}
                            />
                            {touched && yearError && <p className={errorText}>{yearError}</p>}
                        </div>
                    </div>
                    <div>
                        <label htmlFor={`${id}-amount`} className="block text-xs font-semibold text-gray-700 mb-1">Other Fees per Student</label>
                        <MoneyInput id={`${id}-amount`} value={amount} onChange={setAmount} invalid={touched && !!amountError} describedBy={touched && amountError ? `${id}-amount-error` : undefined} light />
                        {touched && amountError && <p id={`${id}-amount-error`} className={errorText}>{amountError}</p>}
                    </div>
                    <div>
                        <label htmlFor={`${id}-remarks`} className="block text-xs font-semibold text-gray-700 mb-1">Remarks</label>
                        <input
                            id={`${id}-remarks`}
                            type="text"
                            value={remarks}
                            maxLength={120}
                            onChange={(e) => setRemarks(e.target.value)}
                            placeholder="e.g. Annual activity fee"
                            className={`px-3 bg-white ${fieldClass("amber")}`}
                        />
                    </div>
                    <button type="button" onClick={review} className="w-full rounded-lg bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-amber-700">
                        Apply Other Fees to This Classroom
                    </button>
                </>
            )}
        </div>
    );
}

// ─── Record payment ────────────────────────────────────────────────

const PAYMENT_MODES: { key: PaymentMode; label: string }[] = [
    { key: "CASH", label: "Cash" },
    { key: "CARD", label: "Card" },
    { key: "CHEQUE", label: "Cheque" },
    { key: "NEFT", label: "NEFT" },
    { key: "ONLINE", label: "Online" },
];

/** Records a payment against one student's fees for one month. Open it by passing the student; close by clearing it. */
export function RecordPaymentDialog({
    student,
    classroomId,
    month,
    year,
    onClose,
    onDone,
}: {
    student: StudentFeeRecord | null;
    classroomId: string;
    month: number;
    year: number;
    onClose: () => void;
    onDone: () => void;
}) {
    return student ? <PaymentForm key={`${student.studentId}-${year}-${month}`} classroomId={classroomId} student={student} month={month} year={year} onClose={onClose} onDone={onDone} /> : null;
}

function PaymentForm({ classroomId, student, month, year, onClose, onDone }: { classroomId: string; student: StudentFeeRecord; month: number; year: number; onClose: () => void; onDone: () => void }) {
    const titleId = useId();
    const id = useId();
    const [amount, setAmount] = useState(String(student.totalAmount));
    const [instalment, setInstalment] = useState("");
    const [mode, setMode] = useState<PaymentMode>("CASH");
    const [touched, setTouched] = useState(false);
    const [recordPayment, { isLoading }] = useRecordStudentPaymentMutation();

    // An annual instalment can be collected on top of the month while the annual fee isn't overdue.
    // After its due date the overdue balance is already part of the month's balance.
    const annualRemaining = student.annualRemaining ?? 0;
    const canTakeInstalment = !student.annualOverdue && annualRemaining > 0;
    const parsed = parseMoney(amount);
    const parsedInstalment = canTakeInstalment ? parseMoney(instalment) : 0;
    const over = parsed !== null && parsed > student.totalAmount;
    const error = parsed === null
        ? "Enter an amount in rupees."
        : parsed + (parsedInstalment ?? 0) <= 0
            ? "Enter an amount above ₹0."
            : over
                ? `That's more than the ${inr(student.totalAmount)} still owed for this month.`
                : null;
    const instalmentError = parsedInstalment === null
        ? "Enter an amount in rupees."
        : parsedInstalment > annualRemaining
            ? `Only ${inr(annualRemaining)} of annual fees is still due.`
            : null;
    const total = (parsed ?? 0) + (parsedInstalment ?? 0);

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setTouched(true);
        if (error || instalmentError || parsed === null || parsedInstalment === null) return;
        try {
            await recordPayment({ studentId: student.studentId, classroomId, month, year, paidAmount: total, paymentMode: mode, annualInstalment: parsedInstalment }).unwrap();
            toast.success(`${inr(total)} payment recorded for ${student.fullName}.`);
            onDone();
        } catch (err) {
            // The server explains refusals, for example "Collect October 2026 before November 2026."
            toast.error(apiErrorMessage(err, "The payment wasn't recorded. Check your connection and try again."));
        }
    };

    return (
        <ModalShell labelledBy={titleId} onClose={onClose} className="max-w-sm">
            <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
                <div className="shrink-0 bg-green-600 text-white p-5 flex items-center justify-between">
                    <div className="min-w-0">
                        <h3 id={titleId} className="text-xl font-bold">Record Payment</h3>
                        <p className="text-green-100 text-sm mt-0.5 truncate">{student.fullName} · {monthLabel(month, year)}</p>
                    </div>
                    <button type="button" onClick={onClose} aria-label="Close" className="p-1 hover:bg-green-700 rounded">
                        <X size={20} />
                    </button>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto p-5 space-y-4">
                    <div>
                        <label htmlFor={`${id}-amount`} className="block text-sm font-semibold text-gray-700 mb-1">Amount for {monthLabel(month, year)}</label>
                        <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                <IndianRupee size={16} className="text-gray-500" />
                            </div>
                            <input
                                id={`${id}-amount`}
                                type="number"
                                inputMode="decimal"
                                min={0}
                                step="any"
                                autoFocus
                                value={amount}
                                onChange={(e) => setAmount(e.target.value)}
                                aria-invalid={touched && error ? true : undefined}
                                aria-describedby={`${id}-amount-hint`}
                                className={`pl-9 pr-4 font-bold ${fieldClass("green", touched && !!error)}`}
                            />
                        </div>
                        <p id={`${id}-amount-hint`} className={touched && error ? errorText : over ? "mt-1 flex items-center gap-1 text-xs font-medium text-orange-700" : "mt-1 text-xs text-gray-500"}>
                            {touched && error
                                ? error
                                : over
                                    ? <><AlertTriangle size={13} aria-hidden="true" />That&apos;s more than the {inr(student.totalAmount)} still owed for this month.</>
                                    : <>Outstanding: {inr(student.totalAmount)}. Already received: {inr(student.paidAmount)}.</>}
                        </p>
                        {(student.annualContributionRequired ?? 0) > 0 && (
                            <p className="mt-1 flex items-start gap-1.5 text-xs text-orange-800">
                                <AlertTriangle size={13} aria-hidden="true" className="mt-0.5 shrink-0" />
                                Includes {inr(student.annualContributionRequired ?? 0)} of overdue annual fees.
                            </p>
                        )}
                    </div>
                    {canTakeInstalment && (
                        <div>
                            <label htmlFor={`${id}-annual`} className="block text-sm font-semibold text-gray-700 mb-1">
                                Annual Fee Instalment <span className="font-normal text-gray-500">(optional)</span>
                            </label>
                            <div className="relative">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    <IndianRupee size={16} className="text-gray-500" />
                                </div>
                                <input
                                    id={`${id}-annual`}
                                    type="number"
                                    inputMode="decimal"
                                    min={0}
                                    step="any"
                                    value={instalment}
                                    onChange={(e) => setInstalment(e.target.value)}
                                    aria-invalid={touched && instalmentError ? true : undefined}
                                    aria-describedby={`${id}-annual-hint`}
                                    className={`pl-9 pr-4 ${fieldClass("green", touched && !!instalmentError)}`}
                                />
                            </div>
                            <p id={`${id}-annual-hint`} className={touched && instalmentError ? errorText : "mt-1 text-xs text-gray-500"}>
                                {touched && instalmentError ? instalmentError : `${inr(annualRemaining)} of annual fees still due. Counts towards the annual fee, not the month.`}
                            </p>
                        </div>
                    )}
                    <div>
                        <label htmlFor={`${id}-mode`} className="block text-sm font-semibold text-gray-700 mb-1">Payment Mode</label>
                        <select id={`${id}-mode`} value={mode} onChange={(e) => setMode(e.target.value as PaymentMode)} className={`px-4 ${fieldClass("green")}`}>
                            {PAYMENT_MODES.map((m) => (
                                <option key={m.key} value={m.key}>{m.label}</option>
                            ))}
                        </select>
                    </div>
                </div>
                <div className="shrink-0 bg-gray-50 border-t border-gray-200 p-4 sm:p-5 flex items-center justify-end gap-3">
                    <button type="button" onClick={onClose} className="px-5 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 font-medium">
                        Cancel
                    </button>
                    <button type="submit" disabled={isLoading || !!error || !!instalmentError} className="flex items-center gap-2 px-5 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium disabled:opacity-50 disabled:cursor-not-allowed">
                        {isLoading && <Loader2 size={16} className="animate-spin" />}
                        {isLoading ? "Recording..." : total > 0 && !error && !instalmentError ? `Record ${inr(total)}` : "Record Payment"}
                    </button>
                </div>
            </form>
        </ModalShell>
    );
}
