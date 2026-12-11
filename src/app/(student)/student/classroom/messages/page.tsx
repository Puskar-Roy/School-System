"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { useGetMessageRecipientsQuery } from "@/redux/api/studentApi";
import MessagesCenter from "@/components/messages/MessagesCenter";

function getRoleLabel(role: string): string {
    const labels: Record<string, string> = {
        TEACHER: 'Teacher',
        PRINCIPAL: 'Principal',
        ACCOUNTANT: 'Accountant',
        SUPER_ADMIN: 'Super Admin',
        'Class Teacher': 'Class Teacher',
    };
    return labels[role] ?? role;
}

// Students may write to teachers and the principal. The school office can write to students,
// but replies to it are turned off (readOnly), so it never appears in the compose picker.
const CAN_SEND_ROLES = ['TEACHER', 'PRINCIPAL', 'Class Teacher'];
const READ_ONLY_ROLES = ['ACCOUNTANT', 'SUPER_ADMIN'];

export default function StudentMessagesPage() {
    // Portal layouts render their pages only after the localStorage auth check, so reading it here is safe.
    const [currentUserId] = useState<string>(() => {
        try {
            return JSON.parse(localStorage.getItem("authUser") || "{}").id ?? "";
        } catch {
            return "";
        }
    });

    // MessagesCenter reads ?to=<userId> from the address bar when it mounts. After a client-side
    // navigation (the "Message" links on the Classroom page) the address bar updates just after the
    // first render, so wait one effect before mounting it.
    const [urlSettled, setUrlSettled] = useState(false);
    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot: lets the URL settle before MessagesCenter reads ?to=
        setUrlSettled(true);
    }, []);

    const { data: recipients = [], isLoading: recipientsLoading, isError: recipientsError, refetch } = useGetMessageRecipientsQuery();
    // Teachers and the principal are written to; the school office stays in its own tab, readable but read-only.
    const people = useMemo(
        () => recipients.map((r) => {
            const canSend = CAN_SEND_ROLES.includes(r.role);
            return {
                id: r.id,
                name: r.name,
                role: getRoleLabel(r.role),
                group: r.role === 'PRINCIPAL' ? 'Principal' : canSend ? 'Teachers' : 'School office',
                readOnly: !canSend,
            };
        }),
        [recipients],
    );

    if (!currentUserId || !urlSettled || recipientsLoading) {
        return (
            <div className="flex justify-center py-24" role="status" aria-label="Loading messages">
                <Loader2 className="animate-spin text-blue-600" />
            </div>
        );
    }

    return (
        <>
            {recipientsError && (
                <div role="alert" className="mx-auto mb-4 flex max-w-5xl flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                    <span>Your contacts couldn&apos;t be loaded. It might be a temporary problem — try again in a moment. Conversations you already have are still listed below.</span>
                    <button onClick={() => refetch()} className="min-h-10 rounded-lg border border-red-200 bg-white px-4 font-semibold text-red-700 transition-colors hover:bg-red-100">
                        Try again
                    </button>
                </div>
            )}
            {/* Students don't start new conversations from a compose form; they open a contact and write there. */}
            <MessagesCenter title="Student Messages" backHref="/student/classroom" recipients={people} readOnlyRoles={READ_ONLY_ROLES} canCompose={false} />
        </>
    );
}
