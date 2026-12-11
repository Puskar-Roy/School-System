"use client";

import { useState } from "react";
import { PlusCircle } from "lucide-react";
import {
    useGetIncomesQuery,
    useCreateIncomeMutation,
    useUpdateIncomeMutation,
    useDeleteIncomeMutation,
    type IncomeCategory,
} from "@/redux/api/accountsApi";
import { readAuthUser } from "@/components/accounts/helpers";
import LedgerScreen, { type LedgerDraft, type LedgerScreenConfig } from "@/components/accounts/LedgerScreen";

const CONFIG: LedgerScreenConfig = {
    noun: "income",
    title: "Income Management",
    subtitle: "Track income sources other than student fees",
    addLabel: "Add Income",
    addIcon: PlusCircle,
    summaryLabel: "Total Income (Other than Fees)",
    titleLabel: "Source",
    titlePlaceholder: "e.g., Annual Day Event",
    otherPlaceholder: "e.g., Sale of old furniture",
    // Swatches sit on the amber summary card; the legend names each one.
    categories: [
        { key: "DONATIONS", label: "Donations", swatch: "bg-white" },
        { key: "EVENTS", label: "Events", swatch: "bg-amber-200" },
        { key: "OTHER", label: "Other", swatch: "bg-orange-900/60" },
    ],
    paymentModes: ["CASH", "ONLINE", "NEFT", "CARD", "CHEQUE"],
    searchPlaceholder: "Search entries",
    emptyHint: "Click “Add Income” to add a donation, event collection or other receipt.",
    tone: "amber",
};

const fields = (d: LedgerDraft) => ({
    date: d.date,
    source: d.title,
    amount: d.amount,
    category: d.category as IncomeCategory,
    categoryName: d.categoryName,
    paymentMode: d.paymentMode,
    chequeNumber: d.chequeNumber,
});

export default function IncomePage() {
    const { data = [], isLoading, isError, refetch } = useGetIncomesQuery();
    const [createIncome] = useCreateIncomeMutation();
    const [updateIncome] = useUpdateIncomeMutation();
    const [deleteIncome] = useDeleteIncomeMutation();
    // The server records who added an entry; the name is only sent along on create.
    const [addedBy] = useState(() => readAuthUser().name);

    const entries = data.map((i) => ({
        id: i.id,
        date: i.date.slice(0, 10),
        createdAt: i.createdAt,
        title: i.source,
        party: "",
        category: i.category,
        categoryName: i.categoryName ?? "",
        amount: i.amount,
        paymentMode: i.paymentMode,
        chequeNumber: i.chequeNumber ?? "",
        addedBy: i.addedBy,
    }));

    return (
        <LedgerScreen
            config={CONFIG}
            entries={entries}
            isLoading={isLoading}
            isError={isError}
            refetch={refetch}
            onCreate={(d) => createIncome({ ...fields(d), addedBy }).unwrap()}
            onUpdate={(id, d) => updateIncome({ id, body: { ...fields(d), categoryName: d.categoryName } }).unwrap()}
            onDelete={(id) => deleteIncome(id).unwrap()}
        />
    );
}
