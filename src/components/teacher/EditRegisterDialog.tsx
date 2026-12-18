"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, X } from "lucide-react";
import toast from "react-hot-toast";
import { useUpdateAttendanceMutation, type AttendanceByDateResponse } from "@/redux/api/teacherApi";
import { apiErrorMessage } from "@/lib/apiError";
import { byRoll, rollOf } from "@/lib/roll";
import { clock, dayHeading, daysFromToday } from "@/components/teacher/helpers";
import { OldSearch } from "@/components/teacher/OldControls";

/** "11:30 am", with the day added when it isn't today. */
export const editUntilText = (value: string) => (daysFromToday(value) === 0 ? clock(value) : `${dayHeading(value).toLowerCase()} at ${clock(value)}`);

/** Lets the class teacher correct a saved register while its time limit is open. Sends only the students who changed. */
export default function EditRegisterDialog({ classroomId, dateLabel, register, onClose }: {
    classroomId: string;
    dateLabel: string;
    register: AttendanceByDateResponse;
    onClose: () => void;
}) {
    const [updateAttendance, { isLoading: saving }] = useUpdateAttendanceMutation();
    const [search, setSearch] = useState("");
    // Only the students whose status was switched from what is saved.
    const [changes, setChanges] = useState<Record<string, "PRESENT" | "ABSENT">>({});
    const changed = Object.entries(changes);

    const closeRef = useRef(onClose);
    useEffect(() => { closeRef.current = saving ? () => {} : onClose; });
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeRef.current(); };
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, []);

    const records = register.records.map((r) => ({ ...r, rollNumber: r.rollNumber === "—" ? null : r.rollNumber })).sort(byRoll);
    const q = search.trim().toLowerCase();
    const visible = records.filter((r) => !q || r.fullName.toLowerCase().includes(q) || (rollOf(r) ?? "").toLowerCase().includes(q));
    const present = records.filter((r) => (changes[r.studentId] ?? r.status) === "PRESENT").length;

    const toggle = (studentId: string, saved: "PRESENT" | "ABSENT") => setChanges((prev) => {
        const next = { ...prev };
        if (next[studentId]) delete next[studentId];
        else next[studentId] = saved === "PRESENT" ? "ABSENT" : "PRESENT";
        return next;
    });

    const save = async () => {
        try {
            const { updated } = await updateAttendance({ classroomId, date: register.date, entries: changed.map(([studentId, status]) => ({ studentId, status })) }).unwrap();
            toast.success(`Attendance corrected for ${updated} ${updated === 1 ? "student" : "students"}.`);
            onClose();
        } catch (err) {
            toast.error(apiErrorMessage(err, "The changes weren't saved. Check your connection and try again."));
        }
    };

    return (
        <div className="fixed inset-0 m-0 bg-black/50 z-50 flex items-center justify-center p-4">
            <div role="dialog" aria-modal="true" aria-label={`Edit attendance, ${dateLabel}`} className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden">
                <div className="shrink-0 p-4 sm:p-6 border-b border-gray-100 flex justify-between items-center gap-3">
                    <div>
                        <h2 className="text-xl font-bold text-gray-800">Edit Attendance</h2>
                        <p className="text-sm text-gray-500">{dateLabel}{register.editableUntil && `. You can change it until ${editUntilText(register.editableUntil)}.`}</p>
                    </div>
                    <button onClick={onClose} disabled={saving} aria-label="Close" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-700 transition-colors">
                        <X size={22} />
                    </button>
                </div>
                <div className="shrink-0 border-b border-gray-100 px-4 sm:px-6 py-3">
                    <OldSearch label="Find a student" value={search} onChange={setSearch} placeholder="Find a student..." className="sm:w-64" />
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto px-4 sm:px-6 py-2 divide-y divide-gray-100">
                    {visible.length === 0 && <p className="py-8 text-center text-sm text-gray-500">No students match &ldquo;{search.trim()}&rdquo;.</p>}
                    {visible.map((r) => {
                        const status = changes[r.studentId] ?? r.status;
                        const isPresent = status === "PRESENT";
                        return (
                            <div key={r.studentId} className={`flex items-center justify-between gap-3 py-2.5 px-2 ${changes[r.studentId] ? "bg-amber-50" : ""}`}>
                                <div className="flex items-center space-x-3 min-w-0">
                                    <div className="min-w-8 h-8 px-1 shrink-0 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center font-bold text-xs">{rollOf(r) ?? "?"}</div>
                                    <div className="min-w-0">
                                        <p className="font-medium text-gray-700 truncate">{r.fullName}</p>
                                        {changes[r.studentId] && <p className="text-xs text-amber-800">Was {r.status === "PRESENT" ? "present" : "absent"}</p>}
                                    </div>
                                </div>
                                <div className="flex items-center space-x-3 shrink-0">
                                    <span className={`text-sm font-semibold ${isPresent ? "text-green-600" : "text-red-600"}`}>{isPresent ? "Present" : "Absent"}</span>
                                    <button
                                        type="button"
                                        role="switch"
                                        aria-checked={isPresent}
                                        aria-label={`${r.fullName}: ${isPresent ? "present" : "absent"}`}
                                        disabled={saving}
                                        onClick={() => toggle(r.studentId, r.status)}
                                        className="flex h-10 items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-full"
                                    >
                                        <span className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${isPresent ? "bg-green-500" : "bg-gray-300"}`}>
                                            <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${isPresent ? "translate-x-6" : "translate-x-1"}`} />
                                        </span>
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
                <div className="shrink-0 p-4 sm:p-6 border-t border-gray-100 bg-gray-50 flex justify-between items-center gap-3">
                    <p className="text-sm text-gray-500" aria-live="polite">
                        Present: <span className="font-bold text-green-600">{present}</span> / {records.length}
                        <span className="block">{changed.length === 0 ? "No changes yet" : `${changed.length} ${changed.length === 1 ? "change" : "changes"}`}</span>
                    </p>
                    <button
                        onClick={save}
                        disabled={changed.length === 0 || saving}
                        className="inline-flex min-h-10 items-center gap-2 bg-emerald-600 text-white px-6 py-2 rounded-lg font-semibold hover:bg-emerald-700 disabled:opacity-50 transition-colors"
                    >
                        {saving && <Loader2 size={16} className="animate-spin" />}
                        {saving ? "Saving..." : "Save changes"}
                    </button>
                </div>
            </div>
        </div>
    );
}
