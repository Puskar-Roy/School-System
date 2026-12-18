"use client";

import { useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import MessagesCenter, { type MessageRecipient } from "@/components/messages/MessagesCenter";
import { useGetAllUsersQuery } from "@/redux/api/superAdminApi";

const NO_CLASS = "No class assigned";

// "Class 7 - Section B" -> { grade: "Class 7", section: "B" }; anything else is a grade with no section.
function parseClass(classroom: string) {
    const m = classroom.match(/^(.*?)\s*-\s*Section\s+(.+)$/i);
    return m ? { grade: m[1].trim(), section: m[2].trim() } : { grade: classroom, section: "" };
}

export default function SuperAdminMessagesPage() {
    // The super-admin layout renders children client-side only (after its auth check), so localStorage is available here.
    const [currentUserId] = useState<string>(() => {
        try {
            return JSON.parse(localStorage.getItem("authUser") || "{}").id ?? "";
        } catch {
            return "";
        }
    });
    const { data: allUsers, isLoading } = useGetAllUsersQuery();

    // Super Admin can write to principals, accountants, teachers and students. `group` makes the tabs;
    // students also carry their class and section so they can be filtered.
    const recipients = useMemo<MessageRecipient[]>(() => {
        if (!allUsers) return [];
        return [
            ...allUsers.principals.map((u) => ({ id: u.userId, name: u.fullName, role: "Principal", group: "Principals" })),
            ...allUsers.staff.filter((u) => u.role === "ACCOUNTANT").map((u) => ({ id: u.userId, name: u.fullName, role: "Accountant", group: "Accountants" })),
            ...allUsers.teachers.map((u) => ({ id: u.userId, name: u.fullName, role: "Teacher", group: "Teachers" })),
            ...allUsers.students.map((u) => {
                const { grade, section } = parseClass(u.classroom || NO_CLASS);
                return { id: u.userId, name: u.fullName, role: "Student", group: "Students", className: grade, section: section || undefined };
            }),
        ];
    }, [allUsers]);

    // Nothing else is rendered until we know who is signed in and who can be written to.
    if (!currentUserId || isLoading) {
        return (
            <div className="flex justify-center py-20" role="status" aria-label="Loading messages">
                <Loader2 className="animate-spin text-rose-600" />
            </div>
        );
    }

    // The top "New Message" button sends one message to many people (each gets their own copy);
    // opening a contact is still the way to write to one person.
    return <MessagesCenter title="Super Admin Messages" recipients={recipients} massMessaging />;
}
