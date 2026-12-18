"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Calendar, CheckCircle, CheckSquare, CreditCard, Download, Eye, FileText, Loader2, Square, X } from "lucide-react";
import toast from "react-hot-toast";
import { apiErrorMessage } from "@/lib/apiError";
import {
    MonthlyFeeRecord,
    PaymentReceipt,
    useCreateRazorpayOrderMutation,
    useConfirmStudentPaymentMutation,
    useGetMonthlyFeesQuery,
    useGetPaymentReceiptQuery,
} from "@/redux/api/studentApi";
import { generatePaymentReceiptSvg } from "@/lib/paymentReceiptSvg";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const money = (amount: number) => `${amount < 0 ? "−" : ""}₹${Math.abs(amount).toLocaleString("en-IN")}`;

type RazorpayResponse = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type RazorpayCtor = new (options: Record<string, unknown>) => { open: () => void };
const getRazorpay = () => (window as unknown as { Razorpay?: RazorpayCtor }).Razorpay;

type Banner = { kind: "success" | "error"; text: string };

type Filter = "all" | "due" | "paid";
const FILTERS: { value: Filter; label: string }[] = [
    { value: "all", label: "All months" },
    { value: "due", label: "Due" },
    { value: "paid", label: "Paid" },
];

export default function PaymentPage() {
    const thisYear = new Date().getFullYear();
    // Months are paid in order across years, so an earlier year with dues can be opened here.
    const [year, setYear] = useState(thisYear);
    const { currentData: data, isLoading, isFetching, isError, refetch } = useGetMonthlyFeesQuery(year);
    const loading = isLoading || (isFetching && !data);
    const [createOrder, { isLoading: creatingOrder }] = useCreateRazorpayOrderMutation();
    const [confirmPayment] = useConfirmStudentPaymentMutation();
    const [selected, setSelected] = useState<number[]>([]);
    const [annualContributions, setAnnualContributions] = useState<Record<number, number>>({});
    const [message, setMessage] = useState<Banner | null>(null);
    const [receipt, setReceipt] = useState<PaymentReceipt | null>(null);
    // Until the student picks a filter, open on "Due" when anything is due, so paid months don't bury it.
    const [pickedFilter, setFilter] = useState<Filter | null>(null);
    const bannerRef = useRef<HTMLDivElement>(null);

    useEffect(() => { void loadRazorpayScript(); }, []);

    // The banner sits at the top of the page; bring it into view when the student is paying further down.
    useEffect(() => {
        if (message) bannerRef.current?.scrollIntoView({ block: "nearest" });
    }, [message]);

    // Months before the student's admission have nothing to pay and aren't shown.
    const billableFees = useMemo(() => data?.fees.filter((fee) => fee.billable !== false) ?? [], [data]);
    const earlierDues = data?.earlierDues ?? [];
    const selectedFees = useMemo(
        () => billableFees.filter((fee) => selected.includes(fee.month)),
        [billableFees, selected],
    );
    const flexibleAnnual = selectedFees.reduce(
        (sum, fee) => sum + (fee.annualContributionRequired ? 0 : Number(annualContributions[fee.month] ?? 0)),
        0,
    );
    const selectedTotal = selectedFees.reduce(
        (sum, fee) => sum + fee.totalAmount + (fee.annualContributionRequired ? 0 : Number(annualContributions[fee.month] ?? 0)),
        0,
    );
    const remainingAfterSelection = Math.max(0, (data?.annualSummary.remaining ?? 0) - flexibleAnnual);
    // Unpaid months with a balance, in the order they must be paid. The server refuses a selection that skips one.
    // While an earlier year still owes money, nothing here can be chosen: that year comes first.
    const payableMonths = useMemo(
        () => (earlierDues.length ? [] : billableFees.filter((fee) => !fee.isPaid && fee.totalAmount > 0).map((fee) => fee.month)),
        [billableFees, earlierDues.length],
    );
    const switchYear = (next: number) => {
        setYear(next);
        setSelected([]);
        setAnnualContributions({});
        setMessage(null);
        setFilter(null);
    };
    // The selection is always a gap-free run from the earliest unpaid month: choosing a month also
    // chooses every unpaid month before it, and clearing a month also clears every month after it.
    const toggleMonth = (month: number) => {
        const position = payableMonths.indexOf(month);
        if (position === -1) return;
        const next = selected.includes(month) ? payableMonths.slice(0, position) : payableMonths.slice(0, position + 1);
        setSelected(next);
        setAnnualContributions((current) => Object.fromEntries(Object.entries(current).filter(([key]) => next.includes(Number(key)))));
    };

    const pay = async () => {
        if (!data || !selectedFees.length || selectedTotal <= 0) return;
        setMessage(null);
        if (flexibleAnnual > data.annualSummary.remaining) {
            setMessage({ kind: "error", text: `Annual installments can't be more than the ${money(data.annualSummary.remaining)} still due. Lower the amount and try again.` });
            return;
        }

        try {
            const order = await createOrder({
                year,
                items: selectedFees.map((fee) => ({
                    month: fee.month,
                    annualContribution: fee.annualContributionRequired ? 0 : Number(annualContributions[fee.month] ?? 0),
                })),
            }).unwrap();
            const Razorpay = getRazorpay();
            if (!Razorpay) throw new Error("The payment window couldn't open. Check your connection, reload the page and try again.");

            new Razorpay({
                key: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "rzp_test_JOC0wRKpLH1cVW",
                amount: order.amount,
                currency: order.currency,
                name: "MLZ School",
                description: `Fees for ${selectedFees.map((fee) => MONTHS[fee.month - 1]).join(", ")}`,
                order_id: order.orderId,
                handler: async (response: RazorpayResponse) => {
                    try {
                        const paidReceipt = await confirmPayment({
                            razorpayOrderId: response.razorpay_order_id,
                            razorpayPaymentId: response.razorpay_payment_id,
                            razorpaySignature: response.razorpay_signature,
                        }).unwrap();
                        setReceipt(paidReceipt);
                        setSelected([]);
                        setAnnualContributions({});
                        setMessage({ kind: "success", text: `${money(paidReceipt.total)} paid. Your selected months are now marked paid and your receipt is ready.` });
                        refetch();
                    } catch (error) {
                        // 409: the months were already paid (for example in another tab), so this payment was refunded.
                        const status = (error as { status?: number })?.status;
                        setMessage({
                            kind: "error",
                            text: status === 409
                                ? apiErrorMessage(error, "These months were already paid, so this payment is being refunded.")
                                : "Your payment went through but couldn't be confirmed yet. Don't pay again; reload this page in a few minutes or contact the accounts office.",
                        });
                        setSelected([]);
                        setAnnualContributions({});
                        refetch();
                    }
                },
                theme: { color: "#2563eb" },
            }).open();
        } catch (error) {
            // The server explains refusals, for example "Fees must be paid month by month. Please pay X before Y."
            setMessage({ kind: "error", text: apiErrorMessage(error, error instanceof Error ? error.message : "Payment couldn't start. Check your connection and try again.") });
        }
    };

    const annual = data?.annualSummary;
    const dueCount = billableFees.filter((f) => !f.isPaid && f.totalAmount > 0).length;
    const paidCount = billableFees.filter((f) => f.isPaid).length;
    const filter: Filter = pickedFilter ?? (dueCount > 0 ? "due" : "all");
    const visibleFees = billableFees.filter((f) => (filter === "all" ? true : filter === "paid" ? f.isPaid : !f.isPaid && f.totalAmount > 0));
    const paidPct = annual && annual.total > 0 ? Math.min(100, Math.round((annual.paid / annual.total) * 100)) : 0;
    const selectedLabel = `${selectedFees.length} month${selectedFees.length === 1 ? "" : "s"} selected`;
    const canPay = selectedFees.length > 0 && !creatingOrder && selectedTotal > 0;
    return <div className="space-y-6 pb-4">
        <div className="flex items-center gap-4">
            <div className="rounded-xl bg-blue-600 p-3 text-white shadow-lg"><CreditCard size={26} /></div>
            <div><h1 className="text-3xl font-bold text-slate-800">Fee Payment</h1><p className="text-slate-500">Fees are paid month by month in order. Selecting a later month also selects the unpaid months before it.</p></div>
        </div>
        {message && <div ref={bannerRef} role={message.kind === "error" ? "alert" : "status"} className={`flex gap-3 rounded-xl border p-4 ${message.kind === "error" ? "border-red-200 bg-red-50 text-red-900" : "border-blue-200 bg-blue-50 text-blue-900"}`}>
            {message.kind === "error" ? <AlertCircle size={20} className="shrink-0" /> : <CheckCircle size={20} className="shrink-0" />}{message.text}
        </div>}
        {receipt && <ReceiptModal receipt={receipt} fileName={`MLZ-payment-receipt-${receipt.receiptNumber}.svg`} onClose={() => setReceipt(null)} />}

        {earlierDues.length > 0 && <div role="status" className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-start gap-2"><AlertCircle size={18} className="mt-0.5 shrink-0" /><span>{money(data?.earlierDueTotal ?? 0)} is still due from {[...new Set(earlierDues.map((d) => d.year))].join(" and ")}. Pay those months first; {year}&apos;s months open after that.</span></p>
            <button onClick={() => switchYear(earlierDues[0].year)} className="shrink-0 rounded-lg bg-red-600 px-4 py-2 font-semibold text-white hover:bg-red-700">Pay {earlierDues[0].year} fees</button>
        </div>}
        {year !== thisYear && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700 shadow-sm">
            <p>You&apos;re looking at <strong>{year}</strong>.</p>
            <button onClick={() => switchYear(thisYear)} className="rounded-lg border border-slate-300 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50">Back to {thisYear}</button>
        </div>}

        {annual && <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <h2 className="flex items-center gap-2 font-bold text-amber-950"><Calendar size={19} />Annual fees</h2>
                    {annual.isConfigured
                        ? <p className="mt-1 text-sm text-amber-800">Total {money(annual.total)} / Paid {money(annual.paid)} / Remaining {money(annual.remaining)}</p>
                        : <p className="mt-1 text-sm text-amber-800">The accounts office hasn&apos;t set up annual fees for {year} yet. Monthly fees can still be paid below.</p>}
                </div>
                {annual.isConfigured && <div className="text-right text-sm font-medium text-amber-900">
                    {annual.expiryDate ? <>Expiry: {new Date(annual.expiryDate).toLocaleDateString("en-IN")}</> : "Expiry date awaiting accountant configuration"}
                    {annual.isOverdue && annual.remaining > 0 && <p className="mt-1 text-red-700">Outstanding balance is now required with the next unpaid month.</p>}
                </div>}
            </div>
            {annual.isConfigured && <div className="mt-4">
                <div role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={paidPct} aria-label="Share of annual fees paid" className="h-2.5 w-full overflow-hidden rounded-full bg-amber-200/70">
                    <div className="h-full rounded-full bg-emerald-500" style={{ width: `${paidPct}%` }} />
                </div>
                <p className="mt-2 text-sm text-amber-800">
                    {annual.total === 0
                        ? "No annual fees have been set for your class yet. Nothing to pay for now."
                        : annual.remaining === 0
                          ? "Annual fees are fully paid."
                          : `${paidPct}% paid. You can add an annual installment to any month you pay.`}
                </p>
            </div>}
        </div>}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm lg:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5">
                    <div>
                        <h2 className="flex items-center gap-2 text-xl font-bold text-slate-800"><FileText size={21} className="text-blue-600" />Monthly fees - {year}</h2>
                        <span className="text-sm text-slate-500">Configured by the accountant</span>
                    </div>
                    <div role="group" aria-label="Show months" className="flex flex-wrap gap-2">
                        {FILTERS.map((f) => {
                            const active = f.value === filter;
                            const count = f.value === "due" ? dueCount : f.value === "paid" ? paidCount : billableFees.length;
                            return (
                                <button
                                    key={f.value}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() => setFilter(f.value)}
                                    className={`min-h-10 rounded-full px-4 py-1.5 text-sm font-semibold ring-1 transition ${active ? "bg-blue-600 text-white ring-blue-600" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}
                                >
                                    {f.label} <span className="ml-1 text-xs opacity-70">{loading ? "" : count}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>
                <div className="divide-y divide-slate-100">
                    {loading ? <div className="flex justify-center p-12"><Loader2 className="animate-spin text-blue-600" aria-label="Loading fees" /></div> : isError ? <div role="alert" className="p-12 text-center">
                        <p className="text-sm text-red-500">Failed to load your fees. It might be a temporary problem — try again in a moment.</p>
                        <button onClick={() => refetch()} className="min-h-10 mt-4 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Try again</button>
                    </div> : visibleFees.length === 0 ? <p className="p-12 text-center text-sm text-slate-500">{filter === "due" ? "Nothing is due. You're all paid up." : filter === "paid" ? "No months have been paid yet." : `No fees have been set for ${year} yet.`}</p> : visibleFees.map((fee) => {
                        const active = selected.includes(fee.month);
                        const canSelect = payableMonths.includes(fee.month);
                        const earlierUnpaid = canSelect && !active ? payableMonths.filter((month) => month < fee.month && !selected.includes(month)) : [];
                        const monthName = MONTHS[fee.month - 1];
                        return <div key={fee.month} className={`p-5 ${active ? "bg-blue-50/70" : ""}`}>
                            <div className="flex gap-3">
                                <button disabled={!canSelect} onClick={() => toggleMonth(fee.month)} aria-label={`${fee.isPaid ? "Paid" : active ? "Deselect" : "Select"} ${monthName}`} className={`-ml-2 -mt-1 flex h-10 w-10 shrink-0 items-center justify-center ${fee.isPaid ? "text-emerald-500" : "text-blue-600 disabled:text-slate-300"}`}>
                                    {fee.isPaid ? <CheckCircle size={22} /> : active ? <CheckSquare size={22} /> : <Square size={22} />}
                                </button>
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap justify-between gap-3">
                                        <div>
                                            <h3 className="font-bold text-slate-800">{monthName} {year}</h3>
                                            <p className={fee.isPaid ? "text-sm text-emerald-700" : fee.totalAmount > 0 ? "text-sm text-amber-700" : "text-sm text-slate-500"}>
                                                {fee.isPaid ? `Paid${fee.paidAt ? ` on ${new Date(fee.paidAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}` : ""}` : fee.totalAmount > 0 ? "Pending" : "Not set yet"}
                                            </p>
                                            {earlierUnpaid.length > 0 && <p className="mt-0.5 text-xs text-slate-500">Also selects {earlierUnpaid.map((month) => MONTHS[month - 1]).join(", ")}, because months are paid in order.</p>}
                                        </div>
                                        <div className="flex flex-wrap items-center justify-end gap-3">
                                            {/* totalAmount is what is still owed (0 once paid), so a paid month shows what was received. */}
                                            <strong className="text-slate-900">{money(fee.isPaid ? fee.paidAmount : fee.totalAmount)}</strong>
                                            {fee.isPaid && fee.paymentId && <PaidReceiptActions fee={fee} year={year} />}
                                        </div>
                                    </div>
                                    <div className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                                        <Detail label="Tuition" value={fee.tuitionFees} />
                                        <Detail label="Transport" value={fee.transportFees} />
                                        <Detail label="Penalty" value={fee.penalty} tone={fee.penalty ? "text-red-600" : undefined} />
                                        <Detail label="Other fees" value={fee.otherFees} />
                                    </div>
                                    {fee.isPaid && (fee.annualPaid ?? 0) > 0 && <p className="mt-3 text-sm text-slate-600">The amount paid includes {money(fee.annualPaid ?? 0)} towards annual fees.</p>}
                                    {active && !fee.annualContributionRequired && annual && annual.remaining > 0 && !annual.isOverdue && <label className="mt-4 block text-sm font-medium text-slate-700">
                                        Annual-fee installment <span className="font-normal text-slate-500">(remaining: {money(remainingAfterSelection)})</span>
                                        <input min="0" max={annual.remaining} step="0.01" type="number" value={annualContributions[fee.month] ?? ""} onChange={(event) => setAnnualContributions((current) => ({ ...current, [fee.month]: Number(event.target.value) }))} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2" placeholder="0" />
                                    </label>}
                                    {fee.annualContributionRequired > 0 && !fee.isPaid && <p className="mt-3 rounded-lg bg-red-50 p-2 text-sm font-medium text-red-800">Annual balance required with this month: {money(fee.annualContributionRequired)}</p>}
                                </div>
                            </div>
                        </div>;
                    })}
                </div>
            </section>
            <aside className="hidden h-fit rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:sticky lg:top-0 lg:block">
                <h2 className="text-lg font-bold text-slate-800">Payment summary</h2>
                <p className="mt-2 text-sm text-slate-500">{selectedFees.length ? selectedLabel : "Choose the months to pay, starting with the earliest unpaid one."}</p>
                <div className="mt-5 border-y py-4">
                    <div className="flex justify-between text-sm text-slate-600"><span>Monthly fees</span><span>{money(selectedFees.reduce((sum, fee) => sum + fee.totalAmount, 0))}</span></div>
                    <div className="mt-2 flex justify-between text-sm text-slate-600"><span>Annual installments</span><span>{money(flexibleAnnual)}</span></div>
                    <div className="mt-3 flex justify-between text-lg font-bold text-slate-900"><span>Total</span><span>{money(selectedTotal)}</span></div>
                </div>
                <button disabled={!canPay} onClick={pay} className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-3 font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500">{creatingOrder && <Loader2 className="animate-spin" size={18} />}Pay securely</button>
                <p className="mt-3 flex gap-2 text-xs text-slate-500"><AlertCircle size={15} className="shrink-0" />The server recalculates the final payable amount.</p>
            </aside>
        </div>

        {/* Summary on phones and tablets: pinned to the bottom of the scroll area */}
        <div className="sticky bottom-0 z-10 -mx-4 border-t border-slate-200 bg-white/95 px-4 py-3 shadow-[0_-4px_12px_rgba(0,0,0,0.06)] backdrop-blur sm:-mx-6 sm:px-6 lg:hidden">
            <div className="flex items-center gap-4">
                <div className="min-w-0 flex-1">
                    <p className="text-xs text-slate-500">{selectedFees.length ? selectedLabel : "No months selected"}</p>
                    <p className="text-lg font-bold text-slate-900">{money(selectedTotal)}</p>
                </div>
                <button disabled={!canPay} onClick={pay} className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500">
                    {creatingOrder && <Loader2 className="animate-spin" size={18} />}{creatingOrder ? "Opening…" : "Pay now"}
                </button>
            </div>
        </div>
    </div>;
}

function Detail({ label, value, tone }: { label: string; value: number; tone?: string }) {
    return <div><span className="block text-xs uppercase tracking-wide text-slate-500">{label}</span><span className={tone ?? "font-medium text-slate-700"}>{money(value)}</span></div>;
}

function PaidReceiptActions({ fee, year }: { fee: MonthlyFeeRecord; year: number }) {
    const { data: receipt, isLoading } = useGetPaymentReceiptQuery(fee.paymentId!, { skip: !fee.paymentId });
    const [showReceipt, setShowReceipt] = useState(false);
    const month = MONTHS[fee.month - 1];
    const fileName = `MLZ-${month}-${year}-receipt.svg`;

    return <div className="flex items-center gap-2">
        {isLoading ? <Loader2 size={16} className="animate-spin text-emerald-700" aria-label="Loading receipt" /> : <>
            <button disabled={!receipt} onClick={() => setShowReceipt(true)} className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-blue-600 hover:text-blue-800 disabled:text-slate-400"><Eye size={16} />View<span className="sr-only"> {month} receipt</span></button>
            <button disabled={!receipt} onClick={() => receipt && void downloadReceipt(receipt, fileName)} className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-emerald-900 disabled:text-slate-400"><Download size={16} />Download<span className="sr-only"> {month} receipt</span></button>
        </>}
        {showReceipt && receipt && <ReceiptModal receipt={receipt} fileName={fileName} onClose={() => setShowReceipt(false)} />}
    </div>;
}

function ReceiptModal({ receipt, fileName, onClose }: { receipt: PaymentReceipt; fileName: string; onClose: () => void }) {
    const onCloseRef = useRef(onClose);
    useEffect(() => { onCloseRef.current = onClose; });
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onCloseRef.current(); };
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, []);

    return <div role="dialog" aria-modal="true" aria-label="Payment receipt" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm" onMouseDown={onClose}>
        <div className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl" onMouseDown={(event) => event.stopPropagation()}>
            <div className="flex shrink-0 items-start justify-between gap-4 border-b p-5">
                <div className="min-w-0"><h2 className="text-lg font-bold text-slate-900">Payment receipt</h2><p className="truncate text-sm text-slate-500">{receipt.receiptNumber}</p></div>
                <div className="flex shrink-0 items-center gap-2">
                    <button onClick={() => void downloadReceipt(receipt, fileName)} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800"><Download size={16} />Download</button>
                    <button onClick={onClose} aria-label="Close receipt preview" className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"><X size={20} /></button>
                </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-5">
                <ReceiptDocument receipt={receipt} />
            </div>
        </div>
    </div>;
}

function ReceiptDocument({ receipt }: { receipt: PaymentReceipt }) {
    // Keyed by receipt so a new receipt starts from a clean loading state.
    const [state, setState] = useState<{ for: PaymentReceipt; svg: string | null; error: boolean } | null>(null);

    useEffect(() => {
        let active = true;
        generatePaymentReceiptSvg(receipt)
            .then((document) => { if (active) setState({ for: receipt, svg: document, error: false }); })
            .catch(() => { if (active) setState({ for: receipt, svg: null, error: true }); });
        return () => { active = false; };
    }, [receipt]);

    const current = state?.for === receipt ? state : null;
    return current?.error ? <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">Unable to prepare this receipt. Close it and try again.</p> : current?.svg
        ? <div className="mx-auto overflow-auto rounded-lg bg-slate-50 p-2 [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: current.svg }} />
        : <div className="flex justify-center rounded-lg bg-slate-50 p-12"><Loader2 className="animate-spin text-emerald-700" aria-label="Preparing receipt" /></div>;
}

async function downloadReceipt(receipt: PaymentReceipt, fileName: string) {
    try {
        const svg = await generatePaymentReceiptSvg(receipt);
        const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = fileName;
        link.click();
        URL.revokeObjectURL(url);
        toast.success("Receipt downloaded.");
    } catch {
        toast.error("Receipt not downloaded. Try again in a moment.");
    }
}

function loadRazorpayScript() {
    return new Promise<boolean>((resolve) => {
        if (getRazorpay()) return resolve(true);
        const script = document.createElement("script");
        script.src = "https://checkout.razorpay.com/v1/checkout.js";
        script.onload = () => resolve(true);
        script.onerror = () => resolve(false);
        document.body.appendChild(script);
    });
}
