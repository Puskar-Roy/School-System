"use client";

import { useMemo, useState } from "react";
import { shallowEqual, useSelector } from "react-redux";
import { Loader2 } from "lucide-react";
import MessagesCenter, { type MessageRecipient } from "@/components/messages/MessagesCenter";
import { useGetSectionsByGradeQuery, useGetUserByRoleQuery, type ClassroomSection } from "@/redux/api/operationsApi";
import { teacherApi, useGetClassStudentsQuery, useLazyGetClassStudentsQuery } from "@/redux/api/teacherApi";
import type { RootState } from "@/redux";
import { readAuthUser } from "@/components/accounts/helpers";

// Who the accountant can write to: the principal and super admin, each class teacher, and every student.
const STAFF = "Principal and admin";
const TEACHERS = "Class teachers";
const STUDENTS = "Students";

const gradeLabel = (g: string) => (/^\d+$/.test(g) ? `Class ${g}` : g);

/** Subscribes to one class's student list so its names land in the cache. Renders nothing. */
function ClassStudentsLoader({ classroomId }: { classroomId: string }) {
    useGetClassStudentsQuery(classroomId);
    return null;
}

export default function AccountantMessages() {
    // The layout renders pages only after its auth check, so the signed-in user is readable straight away.
    const [{ id: currentUserId }] = useState(readAuthUser);

    const sectionsQ = useGetSectionsByGradeQuery();
    const principalQ = useGetUserByRoleQuery("PRINCIPAL");
    const superAdminQ = useGetUserByRoleQuery("SUPER_ADMIN");
    const [loadClassStudents] = useLazyGetClassStudentsQuery();

    const classes = useMemo<ClassroomSection[]>(() => (sectionsQ.data ?? []).flatMap((g) => g.sections), [sectionsQ.data]);

    // Every class's student list, as far as it has loaded. They arrive one class at a time.
    const classIds = useMemo(() => classes.map((c) => c.id), [classes]);
    const lists = useSelector(
        (state: RootState) => classIds.map((id) => teacherApi.endpoints.getClassStudents.select(id)(state).data),
        shallowEqual
    );
    const failedIds = useSelector(
        (state: RootState) => classIds.filter((id) => teacherApi.endpoints.getClassStudents.select(id)(state).status === "rejected"),
        shallowEqual
    );
    const pending = lists.filter((l) => l === undefined).length - failedIds.length;

    const recipients = useMemo<MessageRecipient[]>(() => {
        const list: MessageRecipient[] = [];
        if (principalQ.data?.id) list.push({ id: principalQ.data.id, name: "Principal", role: "Principal", group: STAFF });
        if (superAdminQ.data?.id) list.push({ id: superAdminQ.data.id, name: "Super Admin", role: "Super Admin", group: STAFF });
        const seen = new Set(list.map((r) => r.id));
        // A teacher who leads several sections is listed once, under the first.
        for (const c of classes) {
            const teacher = c.classTeacher;
            if (!teacher?.userId || seen.has(teacher.userId)) continue;
            seen.add(teacher.userId);
            list.push({ id: teacher.userId, name: teacher.fullName || "Class Teacher", role: "Class Teacher", group: TEACHERS, className: gradeLabel(c.grade), section: c.section });
        }
        classes.forEach((c, i) => {
            for (const s of lists[i] ?? []) {
                if (!s.userId || seen.has(s.userId)) continue;
                seen.add(s.userId);
                list.push({ id: s.userId, name: s.fullName, role: "Student", group: STUDENTS, className: gradeLabel(c.grade), section: c.section });
            }
        });
        return list;
    }, [principalQ.data, superAdminQ.data, classes, lists]);

    const loading = sectionsQ.isLoading || principalQ.isLoading || superAdminQ.isLoading;
    const failed = sectionsQ.isError || principalQ.isError || superAdminQ.isError;

    if (!currentUserId || loading) {
        return (
            <div className="flex justify-center py-20" role="status" aria-label="Loading messages">
                <Loader2 className="animate-spin text-amber-500" />
            </div>
        );
    }

    return (
        <>
            {classes.map((c) => (
                <ClassStudentsLoader key={c.id} classroomId={c.id} />
            ))}
            {failed && (
                <div role="alert" className="mx-3 mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:mx-6">
                    <span>Some people couldn&apos;t be loaded, so they may be missing from the list. It might be a temporary problem — try again in a moment.</span>
                    <button
                        type="button"
                        onClick={() => {
                            if (sectionsQ.isError) sectionsQ.refetch();
                            if (principalQ.isError) principalQ.refetch();
                            if (superAdminQ.isError) superAdminQ.refetch();
                        }}
                        className="px-4 py-1.5 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors font-medium"
                    >
                        Try again
                    </button>
                </div>
            )}
            {failedIds.length > 0 && (
                <div role="alert" className="mx-3 mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:mx-6">
                    <span>The students of {failedIds.length} {failedIds.length === 1 ? "class" : "classes"} couldn&apos;t be loaded, so they are missing from the Students list.</span>
                    <button type="button" onClick={() => failedIds.forEach((id) => loadClassStudents(id))} className="px-4 py-1.5 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors font-medium">
                        Try again
                    </button>
                </div>
            )}
            {pending > 0 && (
                <p role="status" className="mx-3 mt-5 flex items-center gap-2 text-sm text-gray-500 sm:mx-6">
                    <Loader2 size={14} aria-hidden="true" className="animate-spin text-amber-500" />
                    Loading students from {pending} {pending === 1 ? "class" : "classes"}...
                </p>
            )}
            <MessagesCenter title="Accounts Messages" recipients={recipients} />
        </>
    );
}
