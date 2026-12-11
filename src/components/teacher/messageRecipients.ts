"use client";

// Who a teacher can message, shared by /teacher/messages (every class) and
// /teacher/classroom/[id]/messages (one class), so both follow the same rules:
//   - students of the class (or classes), and the principal: the teacher can write to them. They are
//     grouped (Students / Principal tabs) and students carry their class and section, so MessagesCenter
//     can filter by class and section (also from `?class=` / `?section=`) and build the cascading
//     "send a message" picker;
//   - the school office (accounts, administration) and other staff: a "School office" tab, marked
//     `readOnly`, so their messages are readable but they are not offered in "send a message" and
//     replies are off.
import { useEffect, useMemo, useState } from "react";
import { useAppDispatch } from "@/redux/hooks";
import {
    teacherApi,
    useGetClassStudentsQuery,
    useGetMessageRecipientsQuery,
    useGetTeacherClassesQuery,
    type ClassStudent,
    type TeacherClass,
} from "@/redux/api/teacherApi";
import type { MessageRecipient } from "@/components/messages/MessagesCenter";
import { byRoll } from "@/lib/roll";
import { byNumber } from "@/components/teacher/helpers";

/** Roles the teacher can read but not reply to. Matches the raw role codes MessagesCenter shows for people who wrote in. */
export const READ_ONLY_ROLES = ["ACCOUNTANT", "SUPER_ADMIN", "TEACHER"];

export type RecipientState = {
    /** Students, the principal and the read-only school office, in the form MessagesCenter shows. */
    recipients: MessageRecipient[];
    readOnlyRoles: string[];
    loading: boolean;
    failed: boolean;
    retry: () => void;
};

type PupilGroup = { className?: string; section?: string; students: ClassStudent[] };

const OFFICE_LABEL: Record<string, string> = { ACCOUNTANT: "Accountant", SUPER_ADMIN: "Super Admin" };

function build(staff: { id: string; name: string; role: string }[] | undefined, groups: PupilGroup[]): MessageRecipient[] {
    const principals = (staff ?? []).filter((r) => r.role === "PRINCIPAL").map((r) => ({ id: r.id, name: r.name, role: "Principal", group: "Principal" }));
    // Everyone else the API lists (accounts office, administration) can write to the teacher but cannot be written to.
    const office = (staff ?? [])
        .filter((r) => r.role !== "PRINCIPAL" && r.role !== "STUDENT")
        .map((r) => ({ id: r.id, name: r.name, role: OFFICE_LABEL[r.role] ?? r.role, group: "School office", readOnly: true }));
    const seen = new Set<string>();
    const students: MessageRecipient[] = [];
    for (const g of groups) {
        for (const s of [...g.students].sort(byRoll)) {
            if (seen.has(s.userId)) continue;
            seen.add(s.userId);
            students.push({ id: s.userId, name: s.fullName, role: "Student", group: "Students", className: g.className, section: g.section });
        }
    }
    return [...students, ...principals, ...office];
}

const classLabel = (c: TeacherClass) => (/^\d+$/.test(c.grade) ? `Class ${c.grade}` : c.grade || c.name);

/** One class: the old classroom Messages page. */
export function useClassroomRecipients(classroomId: string): RecipientState {
    const staffQ = useGetMessageRecipientsQuery();
    const studentsQ = useGetClassStudentsQuery(classroomId);
    const recipients = useMemo(() => build(staffQ.data, [{ students: studentsQ.data ?? [] }]), [staffQ.data, studentsQ.data]);
    return {
        recipients,
        readOnlyRoles: READ_ONLY_ROLES,
        loading: staffQ.isLoading || studentsQ.isLoading,
        failed: staffQ.isError || studentsQ.isError,
        retry: () => {
            staffQ.refetch();
            studentsQ.refetch();
        },
    };
}

type Loaded = { key: string; groups: PupilGroup[]; failed: boolean };

/** Every class the teacher is assigned to: the portal-wide Messages page. Your own class comes first. */
export function useAllRecipients(): RecipientState {
    const dispatch = useAppDispatch();
    const staffQ = useGetMessageRecipientsQuery();
    const classesQ = useGetTeacherClassesQuery();
    const classes = useMemo<TeacherClass[]>(() => [...(classesQ.data ?? [])].sort((a, b) => Number(b.isClassTeacher) - Number(a.isClassTeacher) || byNumber(a.name, b.name)), [classesQ.data]);
    const key = classes.map((c) => c.id).join("|");
    const [loaded, setLoaded] = useState<Loaded | null>(null);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        if (!key) return;
        let cancelled = false;
        const ids = key.split("|");
        const subs = ids.map((id) => dispatch(teacherApi.endpoints.getClassStudents.initiate(id)));
        Promise.all(subs.map((s) => s.unwrap().catch(() => null))).then((results) => {
            if (cancelled) return;
            setLoaded({
                key,
                failed: results.some((r) => r === null),
                groups: ids.map((id, i) => {
                    const c = classes.find((x) => x.id === id);
                    return { className: c ? classLabel(c) : undefined, section: c?.section, students: results[i] ?? [] };
                }),
            });
        });
        return () => {
            cancelled = true;
            subs.forEach((s) => s.unsubscribe());
        };
        // `classes` only supplies display names for ids already captured in `key`.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [dispatch, key, attempt]);

    const fresh = loaded?.key === key ? loaded : null;
    const recipients = useMemo(() => build(staffQ.data, fresh?.groups ?? []), [staffQ.data, fresh]);
    return {
        recipients,
        readOnlyRoles: READ_ONLY_ROLES,
        loading: staffQ.isLoading || classesQ.isLoading || (key !== "" && !fresh),
        failed: staffQ.isError || classesQ.isError || !!fresh?.failed,
        retry: () => {
            staffQ.refetch();
            classesQ.refetch();
            setLoaded(null);
            setAttempt((n) => n + 1);
        },
    };
}
