"use client";

import { use } from "react";
import MessagesGate from "@/components/teacher/MessagesGate";
import { useClassroomRecipients } from "@/components/teacher/messageRecipients";

// The students of this class, the principal, and read-only rows for the school office once they write to you.
export default function TeacherClassroomMessagesPage({ params }: { params: Promise<{ id: string }> }) {
    const { id: classroomId } = use(params);
    const state = useClassroomRecipients(classroomId);
    return <MessagesGate title="Classroom Messages" backHref={`/teacher/classroom/${classroomId}`} state={state} />;
}
