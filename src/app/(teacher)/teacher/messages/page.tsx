"use client";

import MessagesGate from "@/components/teacher/MessagesGate";
import { useAllRecipients } from "@/components/teacher/messageRecipients";

// Every student you teach, the principal, and read-only rows for the school office once they write to you.
export default function TeacherMessagesPage() {
    const state = useAllRecipients();
    return <MessagesGate title="Messages" state={state} />;
}
