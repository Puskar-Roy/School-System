"use client";

import { use, useMemo, useState } from "react";
import { Calendar, Users, CheckCircle, X, Loader2, Download, ChevronLeft, ChevronRight, Pencil } from "lucide-react";
import * as XLSX from 'xlsx';
import toast from 'react-hot-toast';
import { useGetAttendanceHistoryQuery, useGetAttendanceByDateQuery, useGetClassDetailsQuery, useGetTeacherClassesQuery, type AttendanceByDateResponse } from "@/redux/api/teacherApi";
import { todayLocal } from "@/lib/dates";
import { byRoll, rollOf } from "@/lib/roll";
import { isSunday, paginate, parseDay } from "@/components/teacher/helpers";
import { OldPager, OldPills } from "@/components/teacher/OldControls";
import EditRegisterDialog from "@/components/teacher/EditRegisterDialog";

type DayFilter = "ALL" | "MARKED" | "UNMARKED";
type RegisterFilter = "ALL" | "PRESENT" | "ABSENT";

const MONTHS = [
    { value: 1, label: "January" },
    { value: 2, label: "February" },
    { value: 3, label: "March" },
    { value: 4, label: "April" },
    { value: 5, label: "May" },
    { value: 6, label: "June" },
    { value: 7, label: "July" },
    { value: 8, label: "August" },
    { value: 9, label: "September" },
    { value: 10, label: "October" },
    { value: 11, label: "November" },
    { value: 12, label: "December" },
];

function formatDate(dateStr: string) {
    try {
        return parseDay(dateStr).toLocaleDateString('en-US', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
        });
    } catch {
        return dateStr;
    }
}

export default function AttendanceHistoryPage({ params }: { params: Promise<{ id: string }> }) {
    const { id: classroomId } = use(params);

    const now = new Date();
    const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1);
    const [selectedYear, setSelectedYear] = useState(now.getFullYear());
    const [viewDate, setViewDate] = useState<string | null>(null);
    const [editing, setEditing] = useState<AttendanceByDateResponse | null>(null);
    const [filter, setFilter] = useState<DayFilter>("ALL");
    const [page, setPage] = useState(1);
    const [dayFilter, setDayFilter] = useState<RegisterFilter>("ALL");
    // The last three years, ending with this one.
    const years = [now.getFullYear() - 2, now.getFullYear() - 1, now.getFullYear()];

    const { data: myClasses = [] } = useGetTeacherClassesQuery();
    const { data: details } = useGetClassDetailsQuery(classroomId);
    const isClassTeacher = myClasses.some((c) => c.id === classroomId && c.isClassTeacher);
    const className = myClasses.find((c) => c.id === classroomId)?.name ?? details?.className ?? "Classroom";

    const { data: history, isLoading, isError, refetch } = useGetAttendanceHistoryQuery(
        { classroomId, month: selectedMonth, year: selectedYear },
    );

    const dayQ = useGetAttendanceByDateQuery(
        { classroomId, date: viewDate ?? '' },
        { skip: !viewDate, refetchOnMountOrArgChange: true },
    );
    // currentData, not data: opening another day must not show the previous day's register while it loads.
    const dateDetails = dayQ.currentData;
    const dayRecords = useMemo(
        () => [...(dateDetails?.records ?? [])].map((r) => ({ ...r, rollNumber: r.rollNumber === "—" ? null : r.rollNumber })).sort(byRoll),
        [dateDetails]
    );

    const monthLabel = MONTHS.find(m => m.value === selectedMonth)?.label ?? '';
    // Compare day keys as text so the time zone can't move a day.
    const today = todayLocal();
    // Days up to today, newest first. Future days are left out. Sundays are listed but never counted
    // as school days still waiting for a register.
    const days = (history?.days ?? []).filter((d) => d.date <= today).reverse();
    const schoolDays = days.filter((d) => !isSunday(d.date));
    const markedDays = days.filter((d) => d.isMarked);
    const visibleDays = days.filter((d) => filter === "ALL" || (filter === "MARKED" ? d.isMarked : !d.isMarked && !isSunday(d.date)));
    const { pageCount, current, pageRows } = paginate(visibleDays, page);
    const records = dayRecords.filter((r) => dayFilter === "ALL" || r.status === dayFilter);

    // Month stepper: one month back or forward, never past this month.
    const minYear = years[0];
    const isThisMonth = selectedYear === now.getFullYear() && selectedMonth === now.getMonth() + 1;
    const atStart = selectedYear === minYear && selectedMonth === 1;
    const shiftMonth = (delta: number) => {
        const d = new Date(selectedYear, selectedMonth - 1 + delta, 1);
        setSelectedMonth(d.getMonth() + 1);
        setSelectedYear(d.getFullYear());
        setPage(1);
    };
    const goThisMonth = () => {
        setSelectedMonth(now.getMonth() + 1);
        setSelectedYear(now.getFullYear());
        setPage(1);
    };

    const handleDownloadAttendance = () => {
        if (!history) return;
        const worksheetData: (string | number)[][] = [
            ['Date', 'Day', 'Total Students', 'Present', 'Absent', 'Status']
        ];

        days.slice().reverse().forEach((day) => {
            worksheetData.push([
                formatDate(day.date),
                day.dayName,
                day.totalStudents,
                day.present,
                day.absent,
                day.isMarked ? 'Marked' : isSunday(day.date) ? 'Sunday' : 'Not Marked'
            ]);
        });

        // Add summary row
        worksheetData.push([]);
        worksheetData.push(['Summary']);
        worksheetData.push(['Average Attendance', `${history.avgAttendance}%`]);
        worksheetData.push(['Days Marked', history.totalWorkingDays]);
        worksheetData.push(['Total Students', history.totalStudents]);
        worksheetData.push(['Month', `${monthLabel} ${selectedYear}`]);

        const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Attendance');
        XLSX.writeFile(workbook, `Attendance_${className.replace(/[^\w]+/g, '_')}_${monthLabel}_${selectedYear}.xlsx`);
        toast.success('Attendance history downloaded!');
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between flex-wrap gap-4">
                <h1 className="text-3xl font-bold text-gray-800">Attendance History</h1>
                {history && (
                    <button
                        onClick={handleDownloadAttendance}
                        className="px-4 py-2 rounded-lg font-semibold shadow-md transition-all flex items-center space-x-2 bg-emerald-600 text-white shadow-emerald-200 hover:bg-emerald-700"
                    >
                        <Download size={18} />
                        <span>Download Excel</span>
                    </button>
                )}
            </div>

            {/* Month Selector */}
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 bg-white rounded-xl shadow-sm p-4 border border-gray-100">
                <Calendar size={20} className="hidden sm:block text-gray-500" />
                <button
                    onClick={() => shiftMonth(-1)}
                    disabled={atStart}
                    aria-label="Previous month"
                    className="flex h-10 w-10 items-center justify-center rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                    <ChevronLeft size={18} />
                </button>
                <select
                    value={selectedMonth}
                    onChange={(e) => { setSelectedMonth(Number(e.target.value)); setPage(1); }}
                    aria-label="Month"
                    className="h-10 bg-gray-50 border border-gray-200 text-gray-700 text-sm rounded-lg px-3 focus:ring-emerald-500 focus:border-emerald-500"
                >
                    {MONTHS.map(m => (
                        <option key={m.value} value={m.value}>{m.label}</option>
                    ))}
                </select>
                <select
                    value={selectedYear}
                    onChange={(e) => { setSelectedYear(Number(e.target.value)); setPage(1); }}
                    aria-label="Year"
                    className="h-10 bg-gray-50 border border-gray-200 text-gray-700 text-sm rounded-lg px-3 focus:ring-emerald-500 focus:border-emerald-500"
                >
                    {years.map(y => (
                        <option key={y} value={y}>{y}</option>
                    ))}
                </select>
                <button
                    onClick={() => shiftMonth(1)}
                    disabled={isThisMonth}
                    aria-label="Next month"
                    className="flex h-10 w-10 items-center justify-center rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                    <ChevronRight size={18} />
                </button>
                {!isThisMonth && (
                    <button onClick={goThisMonth} className="h-10 px-3 text-sm font-medium rounded-lg border border-gray-200 text-emerald-700 hover:bg-emerald-50 transition-colors">
                        This month
                    </button>
                )}
            </div>

            {isLoading ? (
                <div className="flex justify-center py-20">
                    <Loader2 className="w-10 h-10 animate-spin text-emerald-500" />
                </div>
            ) : isError ? (
                <div className="text-center py-20 text-gray-500">
                    <Calendar size={48} className="mx-auto mb-3 text-gray-300" />
                    <p className="font-medium">{monthLabel} {selectedYear} couldn&apos;t be loaded.</p>
                    <p className="text-sm mt-1">It might be a temporary problem — try again in a moment.</p>
                    <button onClick={() => refetch()} className="mt-4 px-4 py-2 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-white transition-colors">
                        Try again
                    </button>
                </div>
            ) : history ? (
                <>
                    {/* KPI Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex items-center justify-between">
                            <div>
                                <p className="text-sm text-gray-500 font-medium">Average Attendance</p>
                                <p className="text-3xl font-bold text-emerald-600 mt-1">{history.totalWorkingDays > 0 ? `${history.avgAttendance}%` : '—'}</p>
                            </div>
                            <div className="p-3 bg-emerald-50 text-emerald-600 rounded-lg">
                                <CheckCircle size={28} />
                            </div>
                        </div>
                        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex items-center justify-between">
                            <div>
                                <p className="text-sm text-gray-500 font-medium">Total Working Days</p>
                                <p className="text-3xl font-bold text-gray-800 mt-1">{history.totalWorkingDays}</p>
                                {schoolDays.length > 0 && (
                                    <p className="text-xs text-gray-500 mt-1">days marked, of {schoolDays.length} school days so far</p>
                                )}
                            </div>
                            <div className="p-3 bg-purple-50 text-purple-600 rounded-lg">
                                <Calendar size={28} />
                            </div>
                        </div>
                        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex items-center justify-between">
                            <div>
                                <p className="text-sm text-gray-500 font-medium">Total Students</p>
                                <p className="text-3xl font-bold text-gray-800 mt-1">{history.totalStudents}</p>
                            </div>
                            <div className="p-3 bg-blue-50 text-blue-600 rounded-lg">
                                <Users size={28} />
                            </div>
                        </div>
                    </div>

                    {/* Attendance Log Table */}
                    <div className="bg-white rounded-xl shadow-md overflow-hidden border border-gray-100">
                        <div className="p-5 border-b border-gray-100 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                            <h2 className="text-lg font-bold text-gray-800">
                                Monthly Attendance Log — {monthLabel} {selectedYear}
                            </h2>
                            <OldPills<DayFilter>
                                label="Show days"
                                value={filter}
                                onChange={(v) => { setFilter(v); setPage(1); }}
                                options={[
                                    { value: "ALL", label: "All days", count: days.length },
                                    { value: "MARKED", label: "Marked", count: markedDays.length },
                                    { value: "UNMARKED", label: "Not marked", count: Math.max(0, schoolDays.length - markedDays.length) },
                                ]}
                            />
                        </div>

                        {/* Phones: one row per day */}
                        <ul className="divide-y divide-gray-100 md:hidden">
                            {visibleDays.length === 0 && (
                                <li className="px-4 py-10 text-center text-gray-500">
                                    <Calendar size={36} className="mx-auto mb-2 text-gray-300" />
                                    <p className="font-medium">
                                        {days.length === 0 ? `${monthLabel} ${selectedYear} hasn't started yet.` : filter === "MARKED" ? `No register was marked in ${monthLabel}.` : "Every school day so far has been marked."}
                                    </p>
                                </li>
                            )}
                            {pageRows.map((day) => (
                                <li key={day.date} className="flex items-center gap-3 px-4 py-3">
                                    <div className="min-w-0 flex-1">
                                        <p className="text-sm font-semibold text-gray-800">{formatDate(day.date)} <span className="font-normal text-gray-500">· {day.dayName}</span></p>
                                        {day.isMarked ? (
                                            <p className="mt-1 text-sm text-gray-600">
                                                <span className="font-semibold text-green-700">{day.present} present</span>
                                                {" · "}
                                                <span className={day.absent ? "font-semibold text-red-700" : ""}>{day.absent} absent</span>
                                                <span className="text-gray-500"> of {day.totalStudents}</span>
                                            </p>
                                        ) : (
                                            <p className="mt-1 text-sm text-gray-500">{isSunday(day.date) ? 'Sunday' : 'Not Marked'}</p>
                                        )}
                                    </div>
                                    {day.isMarked && (
                                        <button
                                            onClick={() => { setDayFilter("ALL"); setViewDate(day.date); }}
                                            className="min-h-10 shrink-0 rounded-lg border border-emerald-200 px-4 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 transition-colors"
                                        >
                                            View<span className="sr-only"> register for {formatDate(day.date)}</span>
                                        </button>
                                    )}
                                </li>
                            ))}
                        </ul>

                        <div className="relative hidden md:block overflow-x-auto">
                            <table className="ac-table w-full">
                                <thead className="bg-gray-50">
                                    <tr>
                                        <th className="px-3 min-[1360px]:px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase">Date</th>
                                        <th className="px-3 min-[1360px]:px-6 py-4 text-center text-xs font-semibold text-gray-500 uppercase">Day</th>
                                        <th className="px-3 min-[1360px]:px-6 py-4 text-center text-xs font-semibold text-gray-500 uppercase">Total Students</th>
                                        <th className="px-3 min-[1360px]:px-6 py-4 text-center text-xs font-semibold text-gray-500 uppercase">Present</th>
                                        <th className="px-3 min-[1360px]:px-6 py-4 text-center text-xs font-semibold text-gray-500 uppercase">Absent</th>
                                        <th className="px-3 min-[1360px]:px-6 py-4 text-center text-xs font-semibold text-gray-500 uppercase">Status</th>
                                        <th className="sticky right-0 bg-gray-50 px-3 min-[1360px]:px-6 py-4 text-right text-xs font-semibold text-gray-500 uppercase">Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {visibleDays.length === 0 && (
                                        <tr>
                                            <td colSpan={7} className="px-6 py-12 text-center text-gray-500">
                                                <Calendar size={40} className="mx-auto mb-2 text-gray-300" />
                                                <p className="font-medium">
                                                    {days.length === 0 ? `${monthLabel} ${selectedYear} hasn't started yet.` : filter === "MARKED" ? `No register was marked in ${monthLabel}.` : "Every school day so far has been marked."}
                                                </p>
                                            </td>
                                        </tr>
                                    )}
                                    {pageRows.map((day) => {
                                        return (
                                            <tr key={day.date} className="group hover:bg-gray-50 transition-colors">
                                                <td className="px-3 min-[1360px]:px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-800">
                                                    {formatDate(day.date)}
                                                </td>
                                                <td className="px-3 min-[1360px]:px-6 py-4 whitespace-nowrap text-center text-sm text-gray-500">
                                                    {day.dayName}
                                                </td>
                                                <td className="px-3 min-[1360px]:px-6 py-4 whitespace-nowrap text-center text-sm font-medium text-gray-600">
                                                    {day.totalStudents}
                                                </td>
                                                <td className="px-3 min-[1360px]:px-6 py-4 whitespace-nowrap text-center">
                                                    <span className="bg-green-100 text-green-700 px-3 py-1 rounded-full text-xs font-bold">
                                                        {day.present}
                                                    </span>
                                                </td>
                                                <td className="px-3 min-[1360px]:px-6 py-4 whitespace-nowrap text-center">
                                                    <span className={`px-3 py-1 rounded-full text-xs font-bold ${day.absent === 0 ? 'bg-gray-100 text-gray-600' : 'bg-red-100 text-red-700'}`}>
                                                        {day.absent}
                                                    </span>
                                                </td>
                                                <td className="px-3 min-[1360px]:px-6 py-4 whitespace-nowrap text-center">
                                                    {day.isMarked ? (
                                                        <span className="text-xs font-medium text-emerald-600 flex items-center justify-center gap-1">
                                                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                                                            Marked
                                                        </span>
                                                    ) : (
                                                        <span className="text-xs text-gray-500">{isSunday(day.date) ? 'Sunday' : 'Not Marked'}</span>
                                                    )}
                                                </td>
                                                <td className="sticky right-0 bg-white group-hover:bg-gray-50 px-3 min-[1360px]:px-6 py-4 whitespace-nowrap text-right transition-colors">
                                                    {day.isMarked ? (
                                                        <button
                                                            onClick={() => { setDayFilter("ALL"); setViewDate(day.date); }}
                                                            className="min-h-10 text-emerald-600 hover:text-emerald-700 font-semibold text-sm px-3 rounded-lg hover:bg-emerald-50 transition-colors"
                                                        >
                                                            View<span className="sr-only"> register for {formatDate(day.date)}</span>
                                                        </button>
                                                    ) : (
                                                        <span className="text-gray-400 text-xs">—</span>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                        <OldPager total={visibleDays.length} page={current} pageCount={pageCount} onPage={setPage} />
                    </div>
                </>
            ) : (
                <div className="text-center py-20 text-gray-500">
                    <Calendar size={48} className="mx-auto mb-3 text-gray-300" />
                    <p className="font-medium">No attendance history found for this month.</p>
                </div>
            )}

            {editing && <EditRegisterDialog classroomId={classroomId} dateLabel={formatDate(editing.date)} register={editing} onClose={() => setEditing(null)} />}

            {/* View Details Modal */}
            {viewDate && (
                <div role="dialog" aria-modal="true" aria-label={`Attendance on ${formatDate(viewDate)}`} className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden">
                        <div className="shrink-0 p-4 sm:p-6 border-b border-gray-100 flex justify-between items-center">
                            <div>
                                <h2 className="text-xl font-bold text-gray-800">Attendance Details</h2>
                                <p className="text-sm text-gray-500 mt-1">{formatDate(viewDate)}</p>
                            </div>
                            <button
                                onClick={() => setViewDate(null)}
                                aria-label="Close"
                                className="flex h-10 w-10 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-700 transition-colors"
                            >
                                <X size={22} />
                            </button>
                        </div>

                        {dayQ.isError ? (
                            <p className="min-h-0 flex-1 px-6 py-16 text-center text-sm text-gray-500">The register couldn&apos;t be loaded. Close this and try again.</p>
                        ) : !dateDetails ? (
                            <div className="flex justify-center py-16">
                                <Loader2 className="w-8 h-8 animate-spin text-emerald-500" />
                            </div>
                        ) : (
                            <>
                                {/* Stats */}
                                <div className="shrink-0 px-6 py-4 bg-gray-50 border-b border-gray-100 flex justify-around">
                                    <div className="text-center">
                                        <p className="text-2xl font-bold text-gray-800">{dateDetails.present}</p>
                                        <p className="text-xs text-gray-500">Present</p>
                                    </div>
                                    <div className="text-center">
                                        <p className="text-2xl font-bold text-red-600">{dateDetails.absent}</p>
                                        <p className="text-xs text-gray-500">Absent</p>
                                    </div>
                                    <div className="text-center">
                                        <p className="text-2xl font-bold text-gray-800">{dateDetails.total}</p>
                                        <p className="text-xs text-gray-500">Total</p>
                                    </div>
                                </div>

                                <div className="shrink-0 px-4 sm:px-6 py-3 border-b border-gray-100">
                                    <OldPills<RegisterFilter>
                                        label="Show"
                                        value={dayFilter}
                                        onChange={setDayFilter}
                                        options={[
                                            { value: "ALL", label: "Everyone", count: dateDetails.total },
                                            { value: "PRESENT", label: "Present", count: dateDetails.present },
                                            { value: "ABSENT", label: "Absent", count: dateDetails.absent },
                                        ]}
                                    />
                                </div>

                                <div className="min-h-0 flex-1 overflow-y-auto px-4 sm:px-6 py-2">
                                    {records.length === 0 && <p className="py-6 text-center text-sm text-gray-500">{dayFilter === "ABSENT" ? "No one was absent." : "No one in this group."}</p>}
                                    <ul className="divide-y divide-gray-100">
                                        {records.map((record) => (
                                            <li key={record.studentId} className="flex items-center justify-between gap-3 py-3">
                                                <div className="flex items-center space-x-3 min-w-0">
                                                    <div className={`min-w-8 h-8 px-1 shrink-0 rounded-full flex items-center justify-center font-bold text-xs ${record.status === 'PRESENT' ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'}`}>
                                                        {rollOf(record) ?? '?'}
                                                    </div>
                                                    <p className="text-sm font-medium text-gray-800 truncate">{record.fullName}</p>
                                                </div>
                                                <span className={`shrink-0 px-3 py-1 rounded-full text-xs font-bold ${record.status === 'PRESENT' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                                                    {record.status === 'PRESENT' ? 'Present' : 'Absent'}
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            </>
                        )}

                        <div className="shrink-0 p-4 sm:p-6 border-t border-gray-100 flex justify-end gap-3">
                            {isClassTeacher && dateDetails?.editable && (
                                <button
                                    onClick={() => { setEditing(dateDetails); setViewDate(null); }}
                                    className="inline-flex min-h-10 items-center gap-2 px-5 py-2 bg-emerald-600 text-white rounded-lg font-semibold hover:bg-emerald-700 transition-colors"
                                >
                                    <Pencil size={16} />
                                    Edit
                                </button>
                            )}
                            <button
                                onClick={() => setViewDate(null)}
                                className="min-h-10 px-6 py-2 bg-gray-200 text-gray-700 rounded-lg font-semibold hover:bg-gray-300 transition-colors"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
