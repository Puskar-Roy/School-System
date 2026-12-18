"use client";

import { useState } from "react";
import { Edit2, Trash2, X, Save, IndianRupee, Calendar, Search, Loader2, Download, type LucideIcon } from "lucide-react";
import toast from "react-hot-toast";
import type { PaymentMode } from "@/redux/api/accountsApi";
import { Tooltip } from "@/components/ui/tooltip";
import { apiErrorMessage } from "@/lib/apiError";
import { todayLocal } from "@/lib/dates";
import { downloadCsv, inr } from "@/components/accounts/helpers";
import { Pager, Pill, PillRow } from "@/components/accounts/controls";
import { PeriodSwitch, SORT_OPTIONS, SortTh, SplitSummary, useLedgerView, type LedgerCategory, type Sort } from "@/components/accounts/ledger";
import { ModalShell } from "@/app/(accounts)/accounts/feeForms";

// The Income and Expenses pages, in the portal's original look: header with Export and Add, a compact summary card,
// search / sort / category filters, the entry table (a stacked list on phones) and the add / edit modal.

export type LedgerEntry = {
    id: string;
    date: string; // YYYY-MM-DD
    createdAt: string;
    title: string;
    party: string;
    category: string; // API key, e.g. "OTHER"
    categoryName: string; // the description of an "Other" entry
    amount: number;
    paymentMode: string; // API key, e.g. "NEFT"
    chequeNumber: string;
    addedBy: string;
};

export type LedgerDraft = {
    date: string;
    title: string;
    party: string;
    category: string;
    categoryName?: string;
    amount: number;
    paymentMode: PaymentMode;
    chequeNumber?: string;
};

export type LedgerScreenConfig = {
    noun: "income" | "expense";
    title: string;
    subtitle: string;
    addLabel: string;
    addIcon: LucideIcon;
    summaryLabel: string;
    titleLabel: string;
    titlePlaceholder: string;
    partyLabel?: string;
    partyPlaceholder?: string;
    otherPlaceholder: string;
    categories: LedgerCategory[];
    paymentModes: PaymentMode[];
    searchPlaceholder: string;
    emptyHint: string;
    tone: "amber" | "red";
};

const PAYMENT_LABEL: Record<string, string> = { CASH: "Cash", ONLINE: "Online", NEFT: "NEFT", CARD: "Card", CHEQUE: "Cheque" };
const payLabel = (m: string) => PAYMENT_LABEL[m] ?? m;

// Literal class strings per tone, so Tailwind keeps them.
const TONES = {
    amber: {
        summary: "bg-amber-600",
        summarySub: "text-amber-50",
        activeText: "text-amber-700",
        tableEdge: "border-amber-500",
        amount: "text-green-600",
        categoryPill: "bg-blue-100 text-blue-800",
        modalHeader: "bg-amber-600",
        modalClose: "hover:bg-amber-700",
        focus: "focus:ring-amber-500 focus:border-amber-500",
        save: "bg-amber-600 hover:bg-amber-700",
    },
    red: {
        summary: "bg-red-600",
        summarySub: "text-red-50",
        activeText: "text-red-700",
        tableEdge: "border-red-500",
        amount: "text-red-600",
        categoryPill: "bg-purple-100 text-purple-800",
        modalHeader: "bg-red-600",
        modalClose: "hover:bg-red-700",
        focus: "focus:ring-red-500 focus:border-red-500",
        save: "bg-red-600 hover:bg-red-700",
    },
} as const;

const dateLabel = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });

type Form = { date: string; title: string; party: string; amount: string; category: string; categoryName: string; paymentMode: PaymentMode; chequeNumber: string };

export default function LedgerScreen({
    config,
    entries,
    isLoading,
    isError,
    refetch,
    onCreate,
    onUpdate,
    onDelete,
}: {
    config: LedgerScreenConfig;
    entries: LedgerEntry[];
    isLoading: boolean;
    isError: boolean;
    refetch: () => void;
    onCreate: (d: LedgerDraft) => Promise<unknown>;
    onUpdate: (id: string, d: LedgerDraft) => Promise<unknown>;
    onDelete: (id: string) => Promise<unknown>;
}) {
    const t = TONES[config.tone];
    const AddIcon = config.addIcon;
    const id = config.noun;
    const categoryLabel = (key: string) => config.categories.find((c) => c.key === key)?.label ?? key;
    /** "Other: Sale of old desks", or just the category's name. */
    const otherText = (e: LedgerEntry) => (e.category === "OTHER" && e.categoryName && e.categoryName.toLowerCase() !== "other" ? e.categoryName : "");
    const categoryText = (e: LedgerEntry) => (otherText(e) ? `${categoryLabel(e.category)}: ${otherText(e)}` : categoryLabel(e.category));

    const emptyForm = (): Form => ({ date: todayLocal(), title: "", party: "", amount: "", category: config.categories[0].key, categoryName: "", paymentMode: "CASH", chequeNumber: "" });
    const [showModal, setShowModal] = useState(false);
    const [editing, setEditing] = useState<LedgerEntry | null>(null);
    const [form, setForm] = useState<Form>(emptyForm);
    const [saving, setSaving] = useState(false);
    const [touched, setTouched] = useState(false);

    const view = useLedgerView(entries, config.categories, (r, q) =>
        [r.title, r.party, categoryLabel(r.category), r.categoryName, r.addedBy, r.chequeNumber].some((v) => v.toLowerCase().includes(q))
    );
    const { rows, pageRows, rowsTotal, periodTotal, inPeriod, split, activePeriod } = view;
    const isOther = form.category === "OTHER";

    const openModal = (entry?: LedgerEntry) => {
        setTouched(false);
        setEditing(entry ?? null);
        setForm(
            entry
                ? {
                      date: entry.date,
                      title: entry.title,
                      party: entry.party,
                      amount: String(entry.amount),
                      category: entry.category,
                      categoryName: entry.categoryName,
                      paymentMode: (PAYMENT_LABEL[entry.paymentMode] ? entry.paymentMode : "CASH") as PaymentMode,
                      chequeNumber: entry.chequeNumber,
                  }
                : emptyForm()
        );
        setShowModal(true);
    };
    const closeModal = () => {
        setShowModal(false);
        setEditing(null);
    };

    const amount = Number(form.amount);
    const formError = !form.title.trim()
        ? `Add what the money was ${config.noun === "income" ? "received" : "spent"} for.`
        : !(amount > 0)
            ? "Enter an amount above ₹0."
            : form.paymentMode === "CHEQUE" && !form.chequeNumber.trim()
                ? "Add the cheque number."
                : null;

    const save = async () => {
        setTouched(true);
        if (formError || saving) return;
        setSaving(true);
        const draft: LedgerDraft = {
            date: form.date,
            title: form.title.trim(),
            party: form.party.trim(),
            category: form.category,
            // Only "Other" entries carry a description; clearing it when the category changes keeps lists honest.
            categoryName: isOther ? form.categoryName.trim() : editing?.categoryName ? "" : undefined,
            amount,
            paymentMode: form.paymentMode,
            chequeNumber: form.paymentMode === "CHEQUE" ? form.chequeNumber.trim() : undefined,
        };
        try {
            if (editing) {
                await onUpdate(editing.id, draft);
                toast.success(`“${draft.title}” updated.`);
            } else {
                await onCreate(draft);
                toast.success(`${inr(amount)} recorded.`);
            }
            refetch();
            closeModal();
        } catch (err) {
            toast.error(apiErrorMessage(err, `${config.noun === "income" ? "Income" : "Expense"} not saved. Check your connection and try again.`));
        } finally {
            setSaving(false);
        }
    };

    const remove = async (entry: LedgerEntry) => {
        if (!confirm(`Delete “${entry.title}” (${inr(entry.amount)})? This can't be undone.`)) return;
        try {
            await onDelete(entry.id);
            toast.success(`“${entry.title}” deleted.`);
            refetch();
        } catch (err) {
            toast.error(apiErrorMessage(err, "Entry not deleted. Check your connection and try again."));
        }
    };

    const exportCsv = () => {
        const headers = ["Date", config.titleLabel, ...(config.partyLabel ? [config.partyLabel] : []), "Category", "Other description", "Amount (INR)", "Payment Mode", "Cheque Number", "Added By"];
        const data = rows.map((r) => [r.date, r.title, ...(config.partyLabel ? [r.party] : []), categoryLabel(r.category), r.category === "OTHER" ? r.categoryName : "", r.amount, payLabel(r.paymentMode), r.chequeNumber, r.addedBy]);
        downloadCsv([headers, ...data], `${config.noun === "income" ? "income" : "expenses"}-${view.periodFile}.csv`);
    };

    const field = `w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:outline-none text-gray-800 ${t.focus}`;
    const label = "block text-sm font-semibold text-gray-700 mb-2";
    const columns = config.partyLabel ? 9 : 8;

    const emptyRow = view.filtered ? (
        <>
            <p className="font-medium text-gray-700">No entries match these filters</p>
            <button type="button" onClick={view.clearFilters} className="mt-3 min-h-10 px-4 py-1.5 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 transition-colors font-medium">
                Clear filters
            </button>
        </>
    ) : (
        <>
            <p className="font-medium text-gray-700">No {config.noun === "income" ? "income" : "expenses"} recorded {view.period === "all" ? "yet" : activePeriod.heading}</p>
            <p className="text-sm mt-1">{config.emptyHint}</p>
        </>
    );

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-wrap justify-between items-center gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-gray-800">{config.title}</h1>
                    <p className="text-gray-500 mt-1">{config.subtitle}</p>
                </div>
                <div className="grid w-full grid-cols-2 gap-3 sm:flex sm:w-auto">
                    <Tooltip content="Export to CSV (opens in Excel)" side="left">
                    <button
                        type="button"
                        onClick={exportCsv}
                        disabled={rows.length === 0}
                        className="flex w-full whitespace-nowrap items-center justify-center gap-2 px-5 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors font-medium shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <Download size={18} />
                        <span>Export CSV</span>
                    </button>
                    </Tooltip>
                    <button
                        type="button"
                        onClick={() => openModal()}
                        className="flex w-full whitespace-nowrap items-center justify-center gap-2 px-5 py-2.5 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors font-medium shadow-md"
                    >
                        <AddIcon size={20} />
                        <span>{config.addLabel}</span>
                    </button>
                </div>
            </div>

            {/* Summary: one compact card */}
            <section aria-label="Summary" className={`${t.summary} rounded-xl shadow-md p-4 sm:p-5 text-white`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                        <p className={`${t.summarySub} text-sm font-medium`}>{config.summaryLabel} {activePeriod.heading}</p>
                        <p className="mt-1 text-3xl font-bold">
                            {isLoading ? "…" : inr(periodTotal)}
                            <span className={`ml-2 align-middle text-sm font-medium ${t.summarySub}`}>
                                {isLoading ? "" : inPeriod.length === 0 ? "Nothing recorded yet" : `${inPeriod.length.toLocaleString("en-IN")} ${inPeriod.length === 1 ? "entry" : "entries"}`}
                            </span>
                        </p>
                    </div>
                    <PeriodSwitch period={view.period} periods={view.periods} onChange={view.setPeriod} activeText={t.activeText} />
                </div>
                <SplitSummary split={split} total={periodTotal} loading={isLoading} />
            </section>

            {/* Search, sort and category */}
            <div className="space-y-3">
                <div className="flex flex-wrap gap-3 items-center">
                    <div className="flex-1 min-w-[200px] relative">
                        <Search size={18} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                        <label htmlFor={`${id}-search`} className="sr-only">Search {config.noun === "income" ? "income" : "expenses"}</label>
                        <input
                            id={`${id}-search`}
                            type="text"
                            placeholder={config.searchPlaceholder}
                            value={view.search}
                            onChange={(e) => view.setSearch(e.target.value)}
                            className={`h-10 w-full pl-10 pr-4 border border-gray-200 rounded-lg focus:ring-2 focus:outline-none text-gray-800 bg-white ${t.focus}`}
                        />
                    </div>
                    <label htmlFor={`${id}-sort`} className="sr-only">Sort</label>
                    <select
                        id={`${id}-sort`}
                        value={`${view.sort.key}-${view.sort.dir}`}
                        onChange={(e) => {
                            const [key, dir] = e.target.value.split("-") as [Sort["key"], Sort["dir"]];
                            view.setSort({ key, dir });
                        }}
                        className={`h-10 px-3 border border-gray-200 rounded-lg focus:ring-2 focus:outline-none text-gray-800 bg-white ${t.focus}`}
                    >
                        {SORT_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>{o.label}</option>
                        ))}
                    </select>
                </div>
                <PillRow label="Category">
                    <Pill active={view.category === "ALL"} onClick={() => view.setCategory("ALL")} count={isLoading ? "…" : inPeriod.length}>All</Pill>
                    {split.map((c) => (
                        <Pill key={c.key} active={view.category === c.key} onClick={() => view.setCategory(c.key)} count={isLoading ? "…" : c.count}>{c.label}</Pill>
                    ))}
                </PillRow>
            </div>

            {/* Entries */}
            <div className={`bg-white rounded-xl shadow-lg overflow-hidden border-t-4 ${t.tableEdge}`}>
                {isLoading ? (
                    <div className="p-8 text-center">
                        <Loader2 className="w-6 h-6 animate-spin text-amber-500 mx-auto" />
                    </div>
                ) : isError ? (
                    <div className="p-8 text-center text-gray-500">
                        <p className="font-medium text-gray-700">{config.noun === "income" ? "Income" : "Expenses"} couldn&apos;t be loaded.</p>
                        <p className="text-sm mt-1">It might be a temporary problem — try again in a moment.</p>
                        <button type="button" onClick={() => refetch()} className="mt-3 min-h-10 px-5 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors font-medium shadow-md">
                            Try again
                        </button>
                    </div>
                ) : rows.length === 0 ? (
                    <div className="p-8 text-center text-gray-500">{emptyRow}</div>
                ) : (
                    <>
                        {/* Phones: one entry per row, label and value stacked, actions as full buttons */}
                        <ul className="divide-y divide-gray-100 lg:hidden">
                            {pageRows.map((r) => (
                                <li key={r.id} className="p-4">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="font-semibold text-gray-900">{r.title}</p>
                                            {config.partyLabel && r.party && <p className="text-sm text-gray-600">{config.partyLabel}: {r.party}</p>}
                                            <p className="mt-1 text-sm text-gray-600">{dateLabel(r.date)}</p>
                                        </div>
                                        <p className={`shrink-0 text-base font-bold ${t.amount}`}>{inr(r.amount)}</p>
                                    </div>
                                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-600">
                                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${t.categoryPill}`}>{categoryText(r)}</span>
                                        <span>{payLabel(r.paymentMode)}{r.chequeNumber ? ` · Cheque ${r.chequeNumber}` : ""}</span>
                                    </div>
                                    <p className="mt-1 text-xs text-gray-500">Added by {r.addedBy}</p>
                                    <div className="mt-3 grid grid-cols-2 gap-2">
                                        <button type="button" onClick={() => openModal(r)} className="flex min-h-10 items-center justify-center gap-2 rounded-lg bg-blue-100 text-sm font-semibold text-blue-700 hover:bg-blue-200">
                                            <Edit2 size={16} /> Edit
                                        </button>
                                        <button type="button" onClick={() => remove(r)} className="flex min-h-10 items-center justify-center gap-2 rounded-lg bg-red-100 text-sm font-semibold text-red-700 hover:bg-red-200">
                                            <Trash2 size={16} /> Delete
                                        </button>
                                    </div>
                                </li>
                            ))}
                        </ul>
                        <p className="flex items-center justify-between gap-3 border-t border-gray-200 bg-gray-50 px-4 py-3 text-sm lg:hidden">
                            <span className="font-semibold text-gray-700">Total of {rows.length.toLocaleString("en-IN")} {rows.length === 1 ? "entry" : "entries"}{view.filtered ? " shown" : ""}</span>
                            <span className={`font-bold ${t.amount}`}>{inr(rowsTotal)}</span>
                        </p>

                        {/* Tablets and up: the table */}
                        <div className="hidden overflow-x-auto lg:block">
                            <table className="w-full">
                                <thead className="bg-gray-50 border-b border-gray-200">
                                    <tr>
                                        <SortTh k="date" sort={view.sort} onSort={view.toggleSort}>Date</SortTh>
                                        <th className="text-left p-4 font-semibold text-gray-700">{config.titleLabel}</th>
                                        {config.partyLabel && <th className="text-left p-4 font-semibold text-gray-700">{config.partyLabel}</th>}
                                        <th className="text-left p-4 font-semibold text-gray-700">Category</th>
                                        <SortTh k="amount" sort={view.sort} onSort={view.toggleSort}>Amount</SortTh>
                                        <th className="text-left p-4 font-semibold text-gray-700">Payment Mode</th>
                                        <th className="text-left p-4 font-semibold text-gray-700">Cheque No.</th>
                                        <th className="text-left p-4 font-semibold text-gray-700">Added By</th>
                                        <th className="text-left p-4 font-semibold text-gray-700">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {pageRows.map((r) => (
                                        <tr key={r.id} className="hover:bg-gray-50 transition-colors">
                                            <td className="p-4 text-sm text-gray-600 whitespace-nowrap">{dateLabel(r.date)}</td>
                                            <td className="p-4 text-sm font-medium text-gray-900 min-w-[150px]">{r.title}</td>
                                            {config.partyLabel && <td className="p-4 text-sm text-gray-600">{r.party}</td>}
                                            <td className="p-4">
                                                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${t.categoryPill}`}>{categoryLabel(r.category)}</span>
                                                {otherText(r) && <p className="mt-1 max-w-[12rem] text-xs text-gray-600">{otherText(r)}</p>}
                                            </td>
                                            <td className={`p-4 text-sm font-bold whitespace-nowrap ${t.amount}`}>{inr(r.amount)}</td>
                                            <td className="p-4 text-sm text-gray-600">{payLabel(r.paymentMode)}</td>
                                            <td className="p-4 text-sm text-gray-600">
                                                {r.chequeNumber ? <span className="font-mono text-xs bg-gray-100 px-2 py-0.5 rounded">{r.chequeNumber}</span> : <span className="text-gray-300">—</span>}
                                            </td>
                                            <td className="p-4 text-sm text-gray-600">{r.addedBy}</td>
                                            <td className="p-4">
                                                <div className="flex items-center gap-2">
                                                    <Tooltip content="Edit" side="top">
                                                    <button type="button" onClick={() => openModal(r)} aria-label={`Edit “${r.title}”`} className="p-2 bg-blue-100 text-blue-700 hover:bg-blue-200 rounded transition-colors">
                                                        <Edit2 size={16} />
                                                    </button>
                                                    </Tooltip>
                                                    <Tooltip content="Delete" side="top">
                                                    <button type="button" onClick={() => remove(r)} aria-label={`Delete “${r.title}”`} className="p-2 bg-red-100 text-red-700 hover:bg-red-200 rounded transition-colors">
                                                        <Trash2 size={16} />
                                                    </button>
                                                    </Tooltip>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                                <tfoot className="bg-gray-50 border-t-2 border-gray-200">
                                    <tr>
                                        <td colSpan={config.partyLabel ? 4 : 3} className="p-4 text-sm font-semibold text-gray-700">
                                            Total of {rows.length.toLocaleString("en-IN")} {rows.length === 1 ? "entry" : "entries"}{view.filtered ? " shown" : ""}
                                        </td>
                                        <td colSpan={columns - (config.partyLabel ? 4 : 3)} className={`p-4 text-sm font-bold ${t.amount}`}>{inr(rowsTotal)}</td>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                        <Pager total={rows.length} page={view.page} pageCount={view.pageCount} onPage={view.setPage} />
                    </>
                )}
            </div>

            {/* Add/Edit Modal */}
            {showModal && (
                <ModalShell labelledBy={`${id}-modal-title`} onClose={closeModal}>
                    <div className={`shrink-0 ${t.modalHeader} text-white px-5 py-4 sm:p-6 flex items-center justify-between`}>
                        <h2 id={`${id}-modal-title`} className="text-xl sm:text-2xl font-bold">
                            {editing ? `Edit ${config.noun === "income" ? "Income" : "Expense"}` : config.addLabel}
                        </h2>
                        <button type="button" onClick={closeModal} aria-label="Close" className={`p-2 rounded-lg transition-colors ${t.modalClose}`}>
                            <X size={24} />
                        </button>
                    </div>

                    <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
                        <div>
                            <label htmlFor={`${id}-date`} className={label}>Date <span className="text-red-500">*</span></label>
                            <div className="relative">
                                <Calendar size={18} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
                                <input id={`${id}-date`} type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={`${field} pl-10`} />
                            </div>
                        </div>

                        <div>
                            <label htmlFor={`${id}-title`} className={label}>{config.titleLabel} <span className="text-red-500">*</span></label>
                            <input id={`${id}-title`} type="text" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={field} placeholder={config.titlePlaceholder} />
                        </div>

                        {config.partyLabel && (
                            <div>
                                <label htmlFor={`${id}-party`} className={label}>{config.partyLabel}</label>
                                <input id={`${id}-party`} type="text" value={form.party} onChange={(e) => setForm({ ...form, party: e.target.value })} className={field} placeholder={config.partyPlaceholder} />
                            </div>
                        )}

                        <div>
                            <label htmlFor={`${id}-category`} className={label}>Category <span className="text-red-500">*</span></label>
                            <select id={`${id}-category`} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={field}>
                                {config.categories.map((c) => (
                                    <option key={c.key} value={c.key}>{c.label}</option>
                                ))}
                            </select>
                        </div>

                        {isOther && (
                            <div>
                                <label htmlFor={`${id}-other`} className={label}>Describe the &ldquo;Other&rdquo; item <span className="font-normal text-gray-500">(optional)</span></label>
                                <input
                                    id={`${id}-other`}
                                    type="text"
                                    value={form.categoryName}
                                    maxLength={120}
                                    onChange={(e) => setForm({ ...form, categoryName: e.target.value })}
                                    className={field}
                                    placeholder={config.otherPlaceholder}
                                />
                                <p className="mt-1 text-xs text-gray-500">Shown next to &ldquo;Other&rdquo; in the list, so the item can be told apart later.</p>
                            </div>
                        )}

                        <div>
                            <label htmlFor={`${id}-amount`} className={label}>Amount <span className="text-red-500">*</span></label>
                            <div className="relative">
                                <IndianRupee size={18} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
                                <input id={`${id}-amount`} type="number" inputMode="decimal" min={0} step="any" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className={`${field} pl-10`} placeholder="Enter amount" />
                            </div>
                        </div>

                        <div>
                            <label htmlFor={`${id}-mode`} className={label}>Payment Mode <span className="text-red-500">*</span></label>
                            <select id={`${id}-mode`} value={form.paymentMode} onChange={(e) => setForm({ ...form, paymentMode: e.target.value as PaymentMode })} className={field}>
                                {config.paymentModes.map((m) => (
                                    <option key={m} value={m}>{payLabel(m)}</option>
                                ))}
                            </select>
                        </div>

                        {form.paymentMode === "CHEQUE" && (
                            <div>
                                <label htmlFor={`${id}-cheque`} className={label}>Cheque Number <span className="text-red-500">*</span></label>
                                <input id={`${id}-cheque`} type="text" value={form.chequeNumber} onChange={(e) => setForm({ ...form, chequeNumber: e.target.value })} className={field} placeholder="Enter cheque number" />
                            </div>
                        )}

                        {touched && formError && <p role="alert" className="text-sm font-medium text-red-600">{formError}</p>}
                    </div>

                    <div className="shrink-0 bg-gray-50 border-t border-gray-200 p-4 sm:p-6 flex items-center justify-end gap-3">
                        <button type="button" onClick={closeModal} className="min-h-10 px-6 py-2 border-2 border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 transition-colors font-medium">
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={save}
                            disabled={saving}
                            className={`min-h-10 flex items-center gap-2 px-6 py-2 text-white rounded-lg transition-colors font-medium shadow-md disabled:opacity-50 disabled:cursor-not-allowed ${t.save}`}
                        >
                            {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={18} />}
                            <span>{saving ? "Saving..." : "Save"}</span>
                        </button>
                    </div>
                </ModalShell>
            )}
        </div>
    );
}
