"use client";

import { use, useState } from "react";
import { ArrowLeft, Search, AlertCircle, MessageSquare } from "lucide-react";
import Link from "next/link";
import { useGetClassStudentsQuery, type ClassStudent } from "@/redux/api/teacherApi";
import { byRoll, rollOf } from "@/lib/roll";
import { paginate } from "@/components/teacher/helpers";
import { OldPager } from "@/components/teacher/OldControls";
import { useMonthAttendance } from "@/components/teacher/attendanceSummary";

// The one measure shown per student: attendance this month (present days / registers marked).
function pctTone(pct: number) {
    if (pct >= 90) return "bg-green-100 text-green-800";
    if (pct >= 75) return "bg-amber-100 text-amber-800";
    return "bg-red-100 text-red-800";
}

export default function StudentListPage({ params }: { params: Promise<{ id: string }> }) {
    const { id: classroomId } = use(params);
    const [searchTerm, setSearchTerm] = useState("");
    const [page, setPage] = useState(1);

    const { data: students = [], isLoading, isError, refetch } = useGetClassStudentsQuery(classroomId);
    const attendance = useMonthAttendance(classroomId);

    // Sorted by the class roll (the number marks entry and attendance show), then the admission roll.
    const term = searchTerm.trim().toLowerCase();
    const filteredStudents = [...students].sort(byRoll).filter(student =>
        student.fullName.toLowerCase().includes(term) ||
        (rollOf(student) ?? "").toLowerCase().includes(term) ||
        (student.rollNumber ?? "").toLowerCase().includes(term)
    );
    const { pageCount, current, pageRows } = paginate(filteredStudents, page);
    const messageHref = (s: ClassStudent) => `/teacher/messages?to=${encodeURIComponent(s.userId)}`;

    const attendanceValue = (s: ClassStudent) => {
        if (attendance.loading) return <span className="text-sm text-gray-400">…</span>;
        const pct = attendance.percentOf(s.id);
        const days = attendance.daysOf(s.id);
        if (pct === null || !days) return <span className="text-sm text-gray-500">No register yet</span>;
        return (
            <span className="inline-flex items-center gap-2">
                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-sm font-bold ${pctTone(pct)}`}>{pct}%</span>
                <span className="text-xs text-gray-500">{days.present} of {days.days} days</span>
            </span>
        );
    };

    const messageLink = (s: ClassStudent, block = false) => (
        <Link
            href={messageHref(s)}
            aria-label={`Message ${s.fullName}`}
            className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium text-emerald-700 hover:bg-emerald-50 transition-colors ${block ? "border border-emerald-200" : ""}`}
        >
            <MessageSquare size={16} />
            Message
        </Link>
    );

    const emptyOrState = isLoading ? (
        <div className="px-6 py-10 text-center text-gray-500">
            <div className="w-8 h-8 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <p>Loading students...</p>
        </div>
    ) : isError ? (
        <div className="px-6 py-10 text-center text-gray-500">
            <AlertCircle className="mx-auto h-10 w-10 text-gray-300 mb-2" />
            <p>The class list couldn&apos;t be loaded. It might be a temporary problem — try again in a moment.</p>
            <button onClick={() => refetch()} className="mt-3 min-h-10 px-4 py-2 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">
                Try again
            </button>
        </div>
    ) : filteredStudents.length === 0 ? (
        <div className="px-6 py-10 text-center text-gray-500">
            <AlertCircle className="mx-auto h-10 w-10 text-gray-300 mb-2" />
            <p>{students.length === 0 ? "No students are enrolled in this class yet." : "No students found matching your search."}</p>
            {students.length > 0 && (
                <button onClick={() => { setSearchTerm(""); setPage(1); }} className="mt-3 min-h-10 px-4 py-2 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">
                    Show all students
                </button>
            )}
        </div>
    ) : null;

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="flex items-center space-x-4">
                    <Link href={`/teacher/classroom/${classroomId}`} className="flex min-h-10 items-center space-x-2 text-gray-600 hover:text-emerald-500 transition-colors">
                        <ArrowLeft size={20} />
                        <span className="font-medium">Back</span>
                    </Link>
                    <div className="h-6 w-px bg-gray-300"></div>
                    <h1 className="text-3xl font-bold text-gray-800">Students List</h1>
                </div>
            </div>

            {/* Controls */}
            <div className="flex flex-col md:flex-row justify-between md:items-center gap-3 bg-white p-4 rounded-xl shadow-sm border border-gray-100">
                <div className="relative w-full md:w-96">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={18} />
                    <input
                        type="text"
                        placeholder="Search by name or roll no..."
                        aria-label="Search students by name or roll number"
                        className="w-full min-h-10 pl-10 pr-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm text-gray-800"
                        value={searchTerm}
                        onChange={(e) => { setSearchTerm(e.target.value); setPage(1); }}
                    />
                </div>
                {!isLoading && !isError && (
                    <p className="text-sm text-gray-500 md:text-right">
                        {students.length.toLocaleString("en-IN")} {students.length === 1 ? "student" : "students"}, sorted by roll number.
                        {" "}Attendance is for {attendance.monthLabel}: days present out of the {attendance.markedDays} {attendance.markedDays === 1 ? "register" : "registers"} marked so far.
                    </p>
                )}
            </div>

            {/* Students */}
            <div className="bg-white rounded-xl shadow-md overflow-hidden border border-gray-100">
                {emptyOrState ?? (
                    <>
                        {/* Phones: one row per student */}
                        <ul className="divide-y divide-gray-100 md:hidden">
                            {pageRows.map((student) => (
                                <li key={student.id} className="flex items-center gap-3 px-4 py-3">
                                    <div className="h-9 w-9 shrink-0 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center font-bold text-sm">
                                        {student.fullName.charAt(0)}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-semibold text-gray-900">{student.fullName}</p>
                                        <p className="text-xs text-gray-500">Roll {rollOf(student) ?? "not set"}</p>
                                        <div className="mt-1">{attendanceValue(student)}</div>
                                    </div>
                                    {messageLink(student, true)}
                                </li>
                            ))}
                        </ul>

                        {/* Tablets and up: table */}
                        <div className="hidden md:block overflow-x-auto">
                            <table className="ac-table w-full">
                                <thead className="bg-gray-50 border-b border-gray-100">
                                    <tr>
                                        <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Student Name</th>
                                        <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Roll No</th>
                                        <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Attendance ({attendance.monthLabel})</th>
                                        <th className="px-6 py-4 text-right text-xs font-semibold text-gray-500 uppercase tracking-wider">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {pageRows.map((student) => (
                                        <tr key={student.id} className="hover:bg-gray-50 transition-colors group">
                                            <td className="px-6 py-4 whitespace-nowrap">
                                                <div className="flex items-center">
                                                    <div className="h-9 w-9 shrink-0 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center font-bold text-sm mr-3">
                                                        {student.fullName.charAt(0)}
                                                    </div>
                                                    <div className="text-sm font-medium text-gray-900 group-hover:text-blue-600 transition-colors">{student.fullName}</div>
                                                </div>
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{rollOf(student) ?? "—"}</td>
                                            <td className="px-6 py-4 whitespace-nowrap">{attendanceValue(student)}</td>
                                            <td className="px-6 py-4 whitespace-nowrap text-right">{messageLink(student)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <OldPager total={filteredStudents.length} page={current} pageCount={pageCount} onPage={setPage} />
                    </>
                )}
            </div>
        </div>
    );
}
