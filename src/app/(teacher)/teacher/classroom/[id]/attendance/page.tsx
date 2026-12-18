"use client";

import { use, useMemo, useState } from "react";
import { Calendar, Plus, Users, CheckCircle, Loader2, History, Pencil, X } from "lucide-react";
import Link from "next/link";
import toast from 'react-hot-toast';
import { useGetAttendanceByDateQuery, useGetClassDetailsQuery, useGetClassStudentsQuery, useGetTeacherProfileQuery, useMarkAttendanceMutation } from "@/redux/api/teacherApi";
import { apiErrorMessage } from "@/lib/apiError";
import { todayLocal } from "@/lib/dates";
import { byRoll, rollOf } from "@/lib/roll";
import { paginate, readAuthUser } from "@/components/teacher/helpers";
import { OldPager, OldPills, OldSearch } from "@/components/teacher/OldControls";
import EditRegisterDialog, { editUntilText } from "@/components/teacher/EditRegisterDialog";

type RegisterFilter = "ALL" | "PRESENT" | "ABSENT";

export default function AttendancePage({ params }: { params: Promise<{ id: string }> }) {
    const { id: classroomId } = use(params);
    const [isMarking, setIsMarking] = useState(false);
    const [isConfirming, setIsConfirming] = useState(false);
    const [isEditing, setIsEditing] = useState(false);

    // Portal layouts render pages only after their auth check, so localStorage is readable here.
    const [{ teacherId }] = useState(readAuthUser);

    // Local date, not UTC: before 5:30 am in India the UTC date is still yesterday.
    const date = todayLocal();
    const todayLabel = new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

    const { data: profile, isLoading: profileLoading } = useGetTeacherProfileQuery();
    const { data: details } = useGetClassDetailsQuery(classroomId);
    const studentsQ = useGetClassStudentsQuery(classroomId);
    // Checked again every minute, so the Edit button goes away when the time for corrections runs out.
    const todayQ = useGetAttendanceByDateQuery({ classroomId, date }, { pollingInterval: 60000, skipPollingIfUnfocused: true, refetchOnMountOrArgChange: true });
    const [markAttendance, { isLoading: isSubmitting }] = useMarkAttendanceMutation();

    const students = useMemo(() => [...(studentsQ.data ?? [])].sort(byRoll), [studentsQ.data]);
    const studentsLoading = studentsQ.isLoading;

    // Check if current teacher is class teacher of this classroom
    const isClassTeacher = profile?.classTeacherOf?.id === classroomId;

    // Today's register comes from the by-date endpoint. It is marked once; after that the class teacher
    // can correct it until `editableUntil`.
    const records = useMemo(
        () => [...(todayQ.data?.records ?? [])].map((r) => ({ ...r, rollNumber: r.rollNumber === "—" ? null : r.rollNumber })).sort(byRoll),
        [todayQ.data]
    );
    const markedToday = records.length > 0;
    const canEdit = isClassTeacher && markedToday && !!todayQ.data?.editable;
    const windowHours = todayQ.data?.editWindowHours;
    const windowText = windowHours === undefined ? "a limited time" : windowHours < 1 ? `${Math.round(windowHours * 60)} minutes` : `${windowHours} ${windowHours === 1 ? "hour" : "hours"}`;
    const registerLoading = studentsLoading || todayQ.isLoading;

    // Local attendance toggle state (studentId -> boolean). Everyone starts present.
    const [localAttendance, setLocalAttendance] = useState<Record<string, boolean>>({});

    // Today's register list: filter, search and pages of 10.
    const [filter, setFilter] = useState<RegisterFilter>("ALL");
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    // Marking modal: find a student quickly.
    const [markSearch, setMarkSearch] = useState("");

    const toggleAttendance = (studentId: string) => {
        setLocalAttendance(prev => ({ ...prev, [studentId]: !(prev[studentId] ?? true) }));
    };

    const openMarking = () => {
        setLocalAttendance({});
        setMarkSearch("");
        setIsMarking(true);
    };

    const handleInitialSubmit = () => {
        setIsMarking(false);
        setIsConfirming(true);
    };

    const absentees = students.filter(s => localAttendance[s.id] === false);

    const handleFinalSubmit = async () => {
        const entries = students.map(s => ({
            studentId: s.id,
            status: (localAttendance[s.id] ?? true) ? 'PRESENT' as const : 'ABSENT' as const,
            teacherId,
            classroomId,
        }));

        try {
            await markAttendance(entries).unwrap();
            setIsConfirming(false);
            setLocalAttendance({});
            toast.success(`Attendance saved: ${students.length - absentees.length} present, ${absentees.length} absent.`);
            todayQ.refetch();
            studentsQ.refetch();
        } catch (err) {
            toast.error(apiErrorMessage(err, "Attendance not saved. Check your connection and try again."));
            setIsConfirming(false);
            setIsMarking(true);
        }
    };

    const presentCount = students.filter(s => localAttendance[s.id] !== false).length;
    const totalStudents = students.length;

    // Rows of today's list: the saved register when there is one, otherwise the class list as "Not Marked".
    const rows = markedToday
        ? records.map((r) => ({ key: r.studentId, roll: rollOf(r), name: r.fullName, status: r.status as string | null }))
        : students.map((s) => ({ key: s.id, roll: rollOf(s), name: s.fullName, status: null as string | null }));

    const q = search.trim().toLowerCase();
    const visibleRows = rows.filter((r) => (filter === "ALL" || r.status === filter) && (!q || r.name.toLowerCase().includes(q) || (r.roll ?? "").toLowerCase().includes(q)));
    const { pageCount, current, pageRows } = paginate(visibleRows, page);
    const presentToday = todayQ.data?.present ?? 0;
    const absentToday = todayQ.data?.absent ?? 0;
    const rate = markedToday ? Math.round((presentToday / Math.max(1, records.length)) * 100) : null;
    const mq = markSearch.trim().toLowerCase();
    const markRows = students.filter((s) => !mq || s.fullName.toLowerCase().includes(mq) || (rollOf(s) ?? "").toLowerCase().includes(mq));

    const statusBadge = (status: string | null) => (
        <span className={`px-3 py-1 rounded-full text-xs font-bold ${status === 'PRESENT' ? 'bg-green-100 text-green-700' : status === 'ABSENT' ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-600'}`}>
            {status === 'PRESENT' ? 'Present' : status === 'ABSENT' ? 'Absent' : 'Not Marked'}
        </span>
    );
    const listReady = !registerLoading && !studentsQ.isError && !todayQ.isError && students.length > 0;

    return (
        <div className="space-y-6 relative">
            {/* Modals. The overlay has m-0 because space-y-6 on the page would otherwise shorten it by 24px. */}
            {(isMarking || isConfirming) && (
                <div className="fixed inset-0 m-0 bg-black/50 z-40 flex items-center justify-center p-4">
                    {isMarking && (
                        <div role="dialog" aria-modal="true" aria-label="Mark attendance" className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden">
                            <div className="shrink-0 p-4 sm:p-6 border-b border-gray-100 flex justify-between items-center gap-3">
                                <div>
                                    <h2 className="text-xl font-bold text-gray-800">Mark Attendance</h2>
                                    <p className="text-sm text-gray-500">{todayLabel}</p>
                                </div>
                                <button onClick={() => setIsMarking(false)} aria-label="Close" className="flex h-10 w-10 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-700 transition-colors">
                                    <X size={22} />
                                </button>
                            </div>

                            {!studentsLoading && students.length > 0 && (
                                <div className="shrink-0 flex flex-col gap-3 border-b border-gray-100 px-4 sm:px-6 py-3 sm:flex-row sm:items-center sm:justify-between">
                                    <OldSearch label="Find a student" value={markSearch} onChange={setMarkSearch} placeholder="Find a student..." className="sm:w-64" />
                                    <div className="flex gap-2">
                                        <button type="button" onClick={() => setLocalAttendance({})} className="min-h-10 flex-1 sm:flex-none px-3 text-sm font-medium rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 transition-colors">
                                            All present
                                        </button>
                                        <button type="button" onClick={() => setLocalAttendance(Object.fromEntries(students.map((s) => [s.id, false])))} className="min-h-10 flex-1 sm:flex-none px-3 text-sm font-medium rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 transition-colors">
                                            All absent
                                        </button>
                                    </div>
                                </div>
                            )}

                            <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
                                {studentsLoading ? (
                                    <div className="flex justify-center py-12">
                                        <Loader2 className="w-8 h-8 animate-spin text-emerald-500" />
                                    </div>
                                ) : students.length === 0 ? (
                                    <div className="text-center py-12 text-gray-500">No students in this class.</div>
                                ) : (
                                    <div className="divide-y divide-gray-100">
                                        {markRows.length === 0 && <p className="py-6 text-center text-sm text-gray-500">No students match &ldquo;{markSearch.trim()}&rdquo;.</p>}
                                        {markRows.map((student) => {
                                            const isPresent = localAttendance[student.id] !== false;
                                            return (
                                                <div key={student.id} className={`flex items-center justify-between gap-3 py-2.5 px-2 rounded-lg transition-colors ${isPresent ? '' : 'bg-red-50'}`}>
                                                    <div className="flex items-center space-x-3 min-w-0">
                                                        <div className="min-w-8 h-8 px-1 shrink-0 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center font-bold text-xs">
                                                            {rollOf(student) ?? student.id.slice(-2).toUpperCase()}
                                                        </div>
                                                        <span className="font-medium text-gray-700 truncate">{student.fullName}</span>
                                                    </div>
                                                    <div className="flex items-center space-x-3 shrink-0">
                                                        <span className={`text-sm font-semibold ${isPresent ? 'text-green-600' : 'text-red-600'}`}>
                                                            {isPresent ? 'Present' : 'Absent'}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            role="switch"
                                                            aria-checked={isPresent}
                                                            aria-label={`${student.fullName}: ${isPresent ? 'present' : 'absent'}`}
                                                            onClick={() => toggleAttendance(student.id)}
                                                            className="flex h-10 items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-full"
                                                        >
                                                            <span className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${isPresent ? 'bg-green-500' : 'bg-gray-300'}`}>
                                                                <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${isPresent ? 'translate-x-6' : 'translate-x-1'}`} />
                                                            </span>
                                                        </button>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>

                            <div className="shrink-0 p-4 sm:p-6 border-t border-gray-100 bg-gray-50 flex justify-between items-center gap-3">
                                <span className="text-sm text-gray-500">
                                    Present: <span className="font-bold text-green-600">{presentCount}</span> / {totalStudents}
                                </span>
                                <button
                                    onClick={handleInitialSubmit}
                                    disabled={students.length === 0}
                                    className="min-h-10 bg-emerald-600 text-white px-6 py-2 rounded-lg font-semibold hover:bg-emerald-700 disabled:opacity-50 transition-colors"
                                >
                                    Save Attendance
                                </button>
                            </div>
                        </div>
                    )}

                    {isConfirming && (
                        <div role="dialog" aria-modal="true" aria-label="Confirm attendance" className="bg-white rounded-xl shadow-2xl w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden text-center">
                            <div className="shrink-0 px-6 pt-6">
                                <h3 className="text-xl font-bold text-gray-800 mb-2">Confirm Submission?</h3>
                                <p className="text-gray-500">
                                    You can correct the register for {windowText} after you submit it. After that it can&apos;t be changed.
                                </p>
                            </div>

                            {/* Review of who is absent before the register is saved */}
                            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
                                <div className="rounded-lg bg-gray-50 border border-gray-100 p-4 text-left">
                                    <p className="text-sm text-gray-600">
                                        Present: <span className="font-bold text-green-600">{students.length - absentees.length}</span>
                                        {" · "}Absent: <span className={`font-bold ${absentees.length ? 'text-red-600' : 'text-gray-700'}`}>{absentees.length}</span>
                                        {" · "}Total: <span className="font-bold text-gray-800">{students.length}</span>
                                    </p>
                                    {absentees.length > 0 ? (
                                        <ul className="mt-3 flex flex-wrap gap-2">
                                            {absentees.map((s) => (
                                                <li key={s.id} className="rounded-full bg-red-100 px-2.5 py-1 text-xs font-medium text-red-700">
                                                    {rollOf(s) ? `${rollOf(s)}. ` : ""}{s.fullName}
                                                </li>
                                            ))}
                                        </ul>
                                    ) : (
                                        <p className="mt-2 text-sm font-medium text-green-600">Everyone is present.</p>
                                    )}
                                </div>
                            </div>

                            <div className="shrink-0 flex gap-3 justify-center px-6 pb-6 pt-2">
                                <button
                                    onClick={() => { setIsConfirming(false); setIsMarking(true); }}
                                    disabled={isSubmitting}
                                    className="min-h-10 px-5 py-2 rounded-lg font-medium text-gray-600 hover:bg-gray-100 border border-gray-200 transition-all disabled:opacity-50"
                                >
                                    Edit
                                </button>
                                <button
                                    onClick={handleFinalSubmit}
                                    disabled={isSubmitting}
                                    className="min-h-10 px-5 py-2 rounded-lg font-semibold text-white bg-green-600 hover:bg-green-700 transition-colors shadow-lg shadow-green-200 flex items-center gap-2 disabled:opacity-50"
                                >
                                    {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : null}
                                    {isSubmitting ? 'Submitting...' : 'Confirm'}
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {isEditing && todayQ.data && (
                <EditRegisterDialog classroomId={classroomId} dateLabel={todayLabel} register={todayQ.data} onClose={() => { setIsEditing(false); studentsQ.refetch(); }} />
            )}

            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="text-3xl font-bold text-gray-800">Daily Attendance Log</h1>

                <div className="flex flex-wrap items-center gap-3">
                    <Link
                        href={`/teacher/classroom/${classroomId}/attendance/history`}
                        className="min-h-10 px-4 py-2.5 rounded-lg font-semibold shadow-sm transition-all flex items-center space-x-2 border border-gray-200 text-gray-700 bg-white hover:bg-gray-50"
                    >
                        <History size={18} />
                        <span>Attendance History</span>
                    </Link>

                    {profileLoading ? null : isClassTeacher ? (
                        canEdit ? (
                            <button
                                onClick={() => setIsEditing(true)}
                                className="min-h-10 px-5 py-2.5 rounded-lg font-semibold shadow-md transition-all flex items-center space-x-2 bg-emerald-600 text-white shadow-emerald-200 hover:bg-emerald-700"
                            >
                                <Pencil size={18} />
                                <span>Edit Attendance</span>
                            </button>
                        ) : markedToday ? (
                            <div className="flex items-center space-x-2 px-4 py-2.5 bg-green-50 text-green-700 border border-green-100 rounded-lg text-sm font-semibold">
                                <CheckCircle size={16} />
                                <span>Marked for today</span>
                            </div>
                        ) : (
                            <button
                                onClick={openMarking}
                                disabled={registerLoading || students.length === 0}
                                className="min-h-10 px-5 py-2.5 rounded-lg font-semibold shadow-md transition-all flex items-center space-x-2 bg-emerald-600 text-white shadow-emerald-200 hover:bg-emerald-700 disabled:opacity-50"
                            >
                                <Plus size={20} />
                                <span>Mark Attendance</span>
                            </button>
                        )
                    ) : (
                        <div className="flex items-center space-x-2 px-4 py-2 bg-gray-100 text-gray-600 rounded-lg text-sm font-medium">
                            <CheckCircle size={16} className="shrink-0" />
                            <span>View Only — Class Teacher can mark attendance</span>
                        </div>
                    )}
                </div>
            </div>

            {/* Stats Overview */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 lg:gap-6">
                <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100 flex items-center justify-between">
                    <div>
                        <p className="text-sm text-gray-500 font-medium">Total Students</p>
                        <p className="text-2xl font-bold text-gray-800">{studentsLoading ? "—" : students.length}</p>
                    </div>
                    <div className="p-3 bg-blue-50 text-blue-600 rounded-lg">
                        <Users size={24} />
                    </div>
                </div>
                <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                        <p className="text-sm text-gray-500 font-medium">Class Teacher</p>
                        <p className="text-lg font-bold text-gray-800 break-words">{details?.classTeacherName ?? '—'}</p>
                    </div>
                    <div className="p-3 bg-emerald-50 text-emerald-600 rounded-lg shrink-0">
                        <CheckCircle size={24} />
                    </div>
                </div>
                <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100 flex items-center justify-between">
                    <div>
                        <p className="text-sm text-gray-500 font-medium">Class</p>
                        <p className="text-lg font-bold text-gray-800">{details ? `${details.className} ${details.section}` : '—'}</p>
                    </div>
                    <div className="p-3 bg-purple-50 text-purple-600 rounded-lg">
                        <Calendar size={24} />
                    </div>
                </div>
            </div>

            {/* Today's summary */}
            <div className="bg-emerald-700 rounded-lg shadow-md p-5 sm:p-6 text-white">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <h2 className="text-lg font-bold">Today, {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</h2>
                    <p className="text-sm text-emerald-100">{registerLoading ? "Loading..." : markedToday ? "Register saved" : "Not marked yet"}</p>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-4">
                    <div>
                        <p className="text-sm text-emerald-100 font-medium">Present</p>
                        <p className="font-bold text-2xl">
                            {registerLoading || !markedToday ? "—" : presentToday}
                            {rate !== null && <span className="ml-2 text-sm font-medium text-emerald-100">{rate}%</span>}
                        </p>
                    </div>
                    <div>
                        <p className="text-sm text-emerald-100 font-medium">Absent</p>
                        <p className={`font-bold text-2xl ${absentToday > 0 ? "text-red-200" : ""}`}>{registerLoading || !markedToday ? "—" : absentToday}</p>
                    </div>
                    <div>
                        <p className="text-sm text-emerald-100 font-medium">In class</p>
                        <p className="font-bold text-2xl">{studentsLoading ? "—" : students.length}</p>
                    </div>
                </div>
                {markedToday && !registerLoading && (
                    <div aria-hidden="true" className="mt-5 flex h-2 overflow-hidden rounded-full bg-white/20">
                        <span className="bg-white" style={{ width: `${rate}%` }} />
                        <span className="bg-red-300" style={{ width: `${100 - (rate ?? 0)}%` }} />
                    </div>
                )}
            </div>

            {/* Today's register */}
            <div className="bg-white rounded-xl shadow-md overflow-hidden border border-gray-100">
                <div className="p-5 border-b border-gray-100">
                    <h2 className="text-lg font-bold text-gray-800">Today&apos;s Attendance</h2>
                </div>

                {listReady && (
                    <div className="flex flex-col gap-3 border-b border-gray-100 px-5 py-3 lg:flex-row lg:items-center lg:justify-between">
                        {markedToday ? (
                            <OldPills<RegisterFilter>
                                label="Show"
                                value={filter}
                                onChange={(v) => { setFilter(v); setPage(1); }}
                                options={[
                                    { value: "ALL", label: "All", count: records.length },
                                    { value: "PRESENT", label: "Present", count: presentToday },
                                    { value: "ABSENT", label: "Absent", count: absentToday },
                                ]}
                            />
                        ) : <span className="hidden lg:block" />}
                        <OldSearch label="Search the register" value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search by name or roll no..." className="lg:w-72" />
                    </div>
                )}

                {registerLoading ? (
                    <div className="flex justify-center py-12">
                        <Loader2 className="w-8 h-8 animate-spin text-emerald-500" />
                    </div>
                ) : studentsQ.isError || todayQ.isError ? (
                    <div className="text-center py-12 px-4 text-gray-500">
                        <p className="font-medium">Today&apos;s register couldn&apos;t be loaded.</p>
                        <p className="text-sm mt-1">It might be a temporary problem — try again in a moment.</p>
                        <button
                            onClick={() => { studentsQ.refetch(); todayQ.refetch(); }}
                            className="mt-3 min-h-10 px-4 py-2 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                        >
                            Try again
                        </button>
                    </div>
                ) : students.length === 0 ? (
                    <div className="text-center py-12 text-gray-500">
                        <Users size={40} className="mx-auto mb-3 text-gray-300" />
                        <p className="font-medium">No students found in this class.</p>
                    </div>
                ) : (
                    <>
                        {!markedToday && (
                            <p className="px-5 sm:px-6 py-3 text-sm text-gray-600 bg-amber-50 border-b border-amber-100">
                                {isClassTeacher
                                    ? "Today's register hasn't been marked. Everyone starts as present; switch off the students who are absent."
                                    : `Today's register hasn't been marked. ${details?.classTeacherName ?? "The class teacher"} marks attendance for this class; it will appear here once it's saved.`}
                            </p>
                        )}
                        {markedToday && isClassTeacher && todayQ.data?.editableUntil && (
                            <p className="px-5 sm:px-6 py-3 text-sm text-gray-600 bg-gray-50 border-b border-gray-100">
                                {canEdit
                                    ? <>Something wrong? You can correct this register until <strong className="text-gray-800">{editUntilText(todayQ.data.editableUntil)}</strong>.</>
                                    : `The time to correct this register ended at ${editUntilText(todayQ.data.editableUntil)}.`}
                            </p>
                        )}
                        {visibleRows.length === 0 ? (
                            <div className="px-6 py-10 text-center text-gray-500">
                                <p>{q ? `No students match "${search.trim()}".` : "No students in this group."}</p>
                                <button onClick={() => { setSearch(""); setFilter("ALL"); setPage(1); }} className="mt-3 min-h-10 px-4 py-2 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">
                                    Show everyone
                                </button>
                            </div>
                        ) : (
                            <>
                                {/* Phones: one row per student */}
                                <ul className="divide-y divide-gray-100 md:hidden">
                                    {pageRows.map((row) => (
                                        <li key={row.key} className="flex items-center gap-3 px-4 py-3">
                                            <span className="w-8 shrink-0 text-sm font-medium text-gray-500">{row.roll ?? '—'}</span>
                                            <span className="min-w-0 flex-1 truncate text-sm font-bold text-gray-800">{row.name}</span>
                                            {statusBadge(row.status)}
                                        </li>
                                    ))}
                                </ul>
                                {/* Tablets and up: table */}
                                <table className="ac-table hidden md:table w-full">
                                    <thead className="bg-gray-50">
                                        <tr>
                                            <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider w-32">Roll No</th>
                                            <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Name</th>
                                            <th className="px-6 py-4 text-right text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100">
                                        {pageRows.map((row) => (
                                            <tr key={row.key} className="hover:bg-gray-50 transition-colors">
                                                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-600">{row.roll ?? '—'}</td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-gray-800">{row.name}</td>
                                                <td className="px-6 py-4 whitespace-nowrap text-right">{statusBadge(row.status)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </>
                        )}
                        <OldPager total={visibleRows.length} page={current} pageCount={pageCount} onPage={setPage} />
                    </>
                )}
            </div>
        </div>
    );
}
