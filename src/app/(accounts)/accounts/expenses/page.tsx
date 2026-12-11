"use client";

import { useState } from "react";
import { TrendingDown } from "lucide-react";
import {
    useGetExpensesQuery,
    useCreateExpenseMutation,
    useUpdateExpenseMutation,
    useDeleteExpenseMutation,
    type ExpenseCategory,
} from "@/redux/api/accountsApi";
import { readAuthUser } from "@/components/accounts/helpers";
import LedgerScreen, { type LedgerDraft, type LedgerScreenConfig } from "@/components/accounts/LedgerScreen";

const CONFIG: LedgerScreenConfig = {
    noun: "expense",
    title: "Expense Management",
    subtitle: "Track and manage all school expenses",
    addLabel: "Add Expense",
    addIcon: TrendingDown,
    summaryLabel: "Total Expenses",
    titleLabel: "Reason",
    titlePlaceholder: "e.g., Electricity Bill",
    partyLabel: "Party Name",
    partyPlaceholder: "e.g., Power Company",
    otherPlaceholder: "e.g., Pest control",
    // Swatches sit on the red summary card; the legend names each one.
    categories: [
        { key: "SALARIES", label: "Salaries", swatch: "bg-white" },
        { key: "UTILITIES", label: "Utilities", swatch: "bg-red-200" },
        { key: "MAINTENANCE", label: "Maintenance", swatch: "bg-amber-200" },
        { key: "SUPPLIES", label: "Supplies", swatch: "bg-orange-300" },
        { key: "OTHER", label: "Other", swatch: "bg-red-950/50" },
    ],
    paymentModes: ["CASH", "NEFT", "CHEQUE", "ONLINE", "CARD"],
    searchPlaceholder: "Search entries",
    emptyHint: "Click “Add Expense” to add a salary payment, bill or purchase.",
    tone: "red",
};

const fields = (d: LedgerDraft) => ({
    date: d.date,
    reason: d.title,
    partyName: d.party || undefined,
    amount: d.amount,
    category: d.category as ExpenseCategory,
    categoryName: d.categoryName,
    paymentMode: d.paymentMode,
    chequeNumber: d.chequeNumber,
});

export default function ExpensesPage() {
    const { data = [], isLoading, isError, refetch } = useGetExpensesQuery();
    const [createExpense] = useCreateExpenseMutation();
    const [updateExpense] = useUpdateExpenseMutation();
    const [deleteExpense] = useDeleteExpenseMutation();
    // The server records who added an entry; the name is only sent along on create.
    const [addedBy] = useState(() => readAuthUser().name);

    const entries = data.map((e) => ({
        id: e.id,
        date: e.date.slice(0, 10),
        createdAt: e.createdAt,
        title: e.reason,
        party: e.partyName ?? "",
        category: e.category,
        categoryName: e.categoryName ?? "",
        amount: e.amount,
        paymentMode: e.paymentMode,
        chequeNumber: e.chequeNumber ?? "",
        addedBy: e.addedBy,
    }));

    return (
        <LedgerScreen
            config={CONFIG}
            entries={entries}
            isLoading={isLoading}
            isError={isError}
            refetch={refetch}
            onCreate={(d) => createExpense({ ...fields(d), addedBy }).unwrap()}
            onUpdate={(id, d) => updateExpense({ id, body: fields(d) }).unwrap()}
            onDelete={(id) => deleteExpense(id).unwrap()}
        />
    );
}
