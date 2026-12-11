"use client";

import { useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import MessagesCenter, { type MessageRecipient } from "@/components/messages/MessagesCenter";
import { useGetAllStudentsQuery, useGetPrincipalMessageRecipientsQuery } from "@/redux/api/principalApi";
import { useGetConversationsQuery } from "@/redux/api/operationsApi";

const ROLE_LABELS: Record<string, string> = { SUPER_ADMIN: "Super Admin", ACCOUNTANT: "Accountant", TEACHER: "Teacher" };

// Tabs, in this order. The principal writes to teachers and the school office, and replies to students who write in.
const TEACHERS = "Teachers";
const OFFICE = "School office";
const STUDENTS = "Students";

const norm = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();
// "Class 7 - Section B" -> "Class 7"; "Nursery - Section A" -> "Nursery"
const classOf = (classroomName: string) => classroomName.replace(/\s*-?\s*section\s*\w+\s*$/i, "").trim() || classroomName;

export default function PrincipalMessagesPage() {
    // The principal layout renders children client-side only (after its auth check), so localStorage is available here.
    const [currentUserId] = useState<string>(() => {
        try {
            return JSON.parse(localStorage.getItem("authUser") || "{}").id ?? "";
        } catch {
            return "";
        }
    });
    const { data: people, isLoading: loadingPeople, isError, refetch } = useGetPrincipalMessageRecipientsQuery();
    // Students aren't in the recipient list: they appear once they've written to the principal.
    const { data: conversations, isLoading: loadingConversations } = useGetConversationsQuery(currentUserId, { skip: !currentUserId });
    const { data: studentList, isLoading: loadingStudents } = useGetAllStudentsQuery();

    const recipients = useMemo<MessageRecipient[]>(() => {
        const listed = people ?? [];
        const teachers = listed.filter((p) => p.role === "TEACHER").map((p) => ({ id: p.id, name: p.name, role: ROLE_LABELS[p.role] ?? p.role, group: TEACHERS }));
        const office = listed.filter((p) => p.role !== "TEACHER").map((p) => ({ id: p.id, name: p.name, role: ROLE_LABELS[p.role] ?? p.role, group: OFFICE }));

        // A student's class comes from the student list, matched on name. If two students share a name the
        // class is left out rather than guessed.
        const byName = new Map<string, { className: string; section: string } | null>();
        for (const s of studentList ?? []) {
            const key = norm(s.fullName);
            byName.set(key, byName.has(key) ? null : { className: classOf(s.classroomName), section: s.section });
        }
        const known = new Set(listed.map((p) => p.id));
        const students = (conversations ?? [])
            .filter((c) => c.otherUserRole === "STUDENT" && !known.has(c.otherUserId))
            .map((c) => {
                const name = c.otherUserName || "Student";
                const where = c.otherUserName ? byName.get(norm(c.otherUserName)) : null;
                return { id: c.otherUserId, name, role: "Student", group: STUDENTS, className: where?.className, section: where?.section };
            });
        return [...teachers, ...office, ...students];
    }, [people, conversations, studentList]);

    // Nothing else is rendered until we know who is signed in and who can be written to.
    if (!currentUserId || loadingPeople || loadingConversations || loadingStudents) {
        return (
            <div className="flex justify-center py-20" role="status" aria-label="Loading messages">
                <Loader2 className="motion-safe:animate-spin text-purple-600" aria-hidden="true" />
            </div>
        );
    }

    if (isError) {
        return (
            <div className="bg-white rounded-xl shadow-sm border p-12 text-center">
                <p className="font-medium text-gray-800">Messages couldn&apos;t be loaded.</p>
                <p className="mt-1 text-sm text-gray-500">It might be a temporary problem — try again in a moment.</p>
                <button onClick={() => refetch()} className="mt-4 rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700 transition-colors">Try again</button>
            </div>
        );
    }

    // "New Message" sends one separate message to each person picked (individuals, whole groups, classes or everyone).
    return <MessagesCenter title="Principal Messages" recipients={recipients} massMessaging />;
}
