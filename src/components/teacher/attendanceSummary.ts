"use client";

// Attendance percentage per student for the current month, built from endpoints that exist today:
// the month's history says which days have a register, and the by-date register says who was present.
// (There is no per-student attendance summary endpoint for teachers; see the feedback report.)
import { useEffect, useMemo, useState } from "react";
import { useAppDispatch } from "@/redux/hooks";
import { teacherApi, useGetAttendanceHistoryQuery } from "@/redux/api/teacherApi";
import { todayLocal } from "@/lib/dates";

export type MonthAttendance = { present: number; days: number };

type Loaded = { key: string; byStudent: Map<string, MonthAttendance>; failed: boolean };

export function useMonthAttendance(classroomId: string) {
    const dispatch = useAppDispatch();
    const now = new Date();
    const month = now.getMonth() + 1;
    const year = now.getFullYear();
    const historyQ = useGetAttendanceHistoryQuery({ classroomId, month, year });
    const today = todayLocal();
    const markedDays = useMemo(
        () => (historyQ.data?.days ?? []).filter((d) => d.isMarked && d.date <= today).map((d) => d.date),
        [historyQ.data, today]
    );
    const key = `${classroomId}|${markedDays.join(",")}`;
    const [loaded, setLoaded] = useState<Loaded | null>(null);

    useEffect(() => {
        const [id, list] = key.split("|");
        const dates = list ? list.split(",") : [];
        if (!dates.length) return;
        let cancelled = false;
        const subs = dates.map((date) => dispatch(teacherApi.endpoints.getAttendanceByDate.initiate({ classroomId: id, date })));
        Promise.all(subs.map((s) => s.unwrap().catch(() => null))).then((results) => {
            if (cancelled) return;
            const byStudent = new Map<string, MonthAttendance>();
            for (const day of results) {
                for (const r of day?.records ?? []) {
                    const cur = byStudent.get(r.studentId) ?? { present: 0, days: 0 };
                    cur.days += 1;
                    if (r.status === "PRESENT") cur.present += 1;
                    byStudent.set(r.studentId, cur);
                }
            }
            setLoaded({ key, byStudent, failed: results.some((r) => r === null) });
        });
        return () => {
            cancelled = true;
            subs.forEach((s) => s.unsubscribe());
        };
    }, [dispatch, key]);

    const fresh = loaded?.key === key ? loaded : null;
    const monthLabel = now.toLocaleDateString("en-IN", { month: "long" });
    return {
        monthLabel,
        markedDays: markedDays.length,
        loading: historyQ.isLoading || (markedDays.length > 0 && !fresh),
        failed: historyQ.isError || !!fresh?.failed,
        /** Rounded percentage, or null when no register this month includes the student. */
        percentOf: (studentId: string) => {
            const a = fresh?.byStudent.get(studentId);
            return a && a.days ? Math.round((a.present / a.days) * 100) : null;
        },
        daysOf: (studentId: string) => fresh?.byStudent.get(studentId) ?? null,
    };
}
