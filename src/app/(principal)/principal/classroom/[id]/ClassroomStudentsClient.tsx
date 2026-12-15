"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Users, Plus, BookOpen, User as UserIcon, Filter, X, Search, UserCheck, ListOrdered, AlertCircle, RefreshCw } from "lucide-react";
import toast from "react-hot-toast";
import { useGetClassroomStudentsQuery, useGetClassroomQuery, useRollArrangeByNameMutation, type ClassroomStudent } from "@/redux/api/principalApi";
import { apiErrorMessage } from "@/lib/apiError";
import ClassroomAdmissionForm from "./ClassroomAdmissionForm";
import StudentDetailModal, { type StudentTab } from "./StudentDetailModal";
import PromotionModal from "./PromotionModal";
import ModalShell from "@/components/principal/ModalShell";
import { FilterPills, Pager, paginate } from "@/components/principal/helpers";

type FilterState = {
    search: string;
    minMarks: string;
    maxMarks: string;
    minAttendance: string;
    maxAttendance: string;
    feeStatus: 'all' | 'CLEARED' | 'PENDING' | 'OVERDUE';
    students: 'all' | 'eligible' | 'not-eligible' | 'inactive';
};

type Sort = "roll" | "name" | "admission";

const EMPTY_FILTERS: FilterState = {
    search: '',
    minMarks: '',
    maxMarks: '',
    minAttendance: '',
    maxAttendance: '',
    feeStatus: 'all',
    students: 'all',
};

const byRoll = (a: ClassroomStudent, b: ClassroomStudent) => {
    const ra = a.classRoll ?? Number.POSITIVE_INFINITY;
    const rb = b.classRoll ?? Number.POSITIVE_INFINITY;
    return ra === rb ? a.fullName.localeCompare(b.fullName) : ra - rb;
};

const filterInput = "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900";

export default function ClassroomStudentsClient({ classroomId }: { classroomId: string }) {
    const [showAdmissionForm, setShowAdmissionForm] = useState(false);
    // `?student=<id>&tab=academic` opens a student's record (used by the admit-card page to review eligibility).
    const searchParams = useSearchParams();
    const router = useRouter();
    const [selectedStudentId, setSelectedStudentId] = useState<string | null>(() => searchParams.get("student"));
    const [studentTab, setStudentTab] = useState<StudentTab>(() => (searchParams.get("tab") === "academic" ? "academic" : "personal"));
    const openStudent = (id: string) => {
        setStudentTab("personal");
        setSelectedStudentId(id);
    };
    const closeStudent = () => {
        setSelectedStudentId(null);
        if (searchParams.get("student")) router.replace(`/principal/classroom/${classroomId}`, { scroll: false });
    };
    const [showFilters, setShowFilters] = useState(false);
    const [showPromotionModal, setShowPromotionModal] = useState(false);
    const [showRollArrangeModal, setShowRollArrangeModal] = useState(false);
    const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS);
    const [sort, setSort] = useState<Sort>("roll");
    const [page, setPage] = useState(1);

    const { data: classroom, isError: classroomError, refetch: refetchClassroom } = useGetClassroomQuery(classroomId);
    const { data: students = [], isLoading, isError: studentsError, error: studentsLoadError, refetch } = useGetClassroomStudentsQuery(classroomId);
    const [rollArrangeByName, { isLoading: isArranging }] = useRollArrangeByNameMutation();

    const totalStudents = students.length;
    const capacity = classroom?.capacity ?? 0;
    const capacityPercentage = capacity > 0 ? (totalStudents / capacity) * 100 : 0;
    const inactiveCount = students.filter((s) => !s.isActive).length;
    const eligibleCount = students.filter((s) => s.examEligibility).length;

    // Only offer filters for data the endpoint actually fills in.
    const hasAttendance = students.some((s) => typeof s.attendancePercentage === "number");
    const hasMarks = students.some((s) => typeof s.averageMarks === "number");
    const hasFees = students.some((s) => !!s.feeStatus);

    const getCapacityColor = () => {
        if (!classroom) return "text-gray-600 bg-gray-50 border-gray-200";
        if (capacityPercentage >= 95) return "text-red-600 bg-red-50 border-red-200";
        if (capacityPercentage >= 80) return "text-yellow-600 bg-yellow-50 border-yellow-200";
        return "text-green-600 bg-green-50 border-green-200";
    };

    const filteredStudents = useMemo(() => {
        const list = students.filter(student => {
            if (filters.search) {
                const searchLower = filters.search.toLowerCase();
                const matchesSearch =
                    student.fullName.toLowerCase().includes(searchLower) ||
                    student.admissionNo.toLowerCase().includes(searchLower) ||
                    student.email.toLowerCase().includes(searchLower) ||
                    (student.rollNumber ?? "").toLowerCase().includes(searchLower) ||
                    (student.classRoll != null && String(student.classRoll) === searchLower.trim());
                if (!matchesSearch) return false;
            }

            // A student with no figure for a measure can't satisfy a filter on that measure.
            if (filters.minMarks && (student.averageMarks === undefined || student.averageMarks < parseFloat(filters.minMarks))) return false;
            if (filters.maxMarks && (student.averageMarks === undefined || student.averageMarks > parseFloat(filters.maxMarks))) return false;

            if (filters.minAttendance && (student.attendancePercentage === undefined || student.attendancePercentage < parseFloat(filters.minAttendance))) return false;
            if (filters.maxAttendance && (student.attendancePercentage === undefined || student.attendancePercentage > parseFloat(filters.maxAttendance))) return false;

            if (filters.feeStatus !== 'all' && student.feeStatus !== filters.feeStatus) return false;

            if (filters.students === 'eligible' && !student.examEligibility) return false;
            if (filters.students === 'not-eligible' && student.examEligibility) return false;
            if (filters.students === 'inactive' && student.isActive) return false;

            return true;
        });
        if (sort === "name") return [...list].sort((a, b) => a.fullName.localeCompare(b.fullName));
        if (sort === "admission") return [...list].sort((a, b) => a.admissionNo.localeCompare(b.admissionNo));
        return [...list].sort(byRoll);
    }, [students, filters, sort]);

    const updateFilters = (next: FilterState) => {
        setFilters(next);
        setPage(1);
    };

    const clearFilters = () => {
        updateFilters(EMPTY_FILTERS);
    };

    const { pageCount, current, pageRows } = paginate(filteredStudents, page);

    const hasActiveFilters =
        filters.search ||
        filters.minMarks ||
        filters.maxMarks ||
        filters.minAttendance ||
        filters.maxAttendance ||
        filters.feeStatus !== 'all' ||
        filters.students !== 'all';

    const handleStudentAdded = () => {
        setShowAdmissionForm(false);
        refetch();
    };

    const handleStudentUpdated = () => {
        refetch();
    };

    const handleOpenRollArrange = () => {
        if (students.length === 0) {
            toast.error("No students in this class to re-number.");
            return;
        }
        setShowRollArrangeModal(true);
    };

    const confirmRollArrange = async () => {
        try {
            const result = await rollArrangeByName({ classroomId }).unwrap();
            toast.success(`Re-numbered ${result.count} students alphabetically by name.`);
            setShowRollArrangeModal(false);
            setSort("roll");
            refetch();
        } catch (err) {
            toast.error(apiErrorMessage(err, "Couldn't arrange class rolls. Try again in a moment."));
        }
    };

    if (classroomError && !classroom) {
        return (
            <div className="space-y-6">
                <Link href="/principal" className="inline-flex items-center space-x-2 text-slate-500 hover:text-purple-600 transition-colors">
                    <ArrowLeft size={20} />
                    <span className="font-medium">Back to Classrooms</span>
                </Link>
                <div className="bg-white rounded-xl shadow-sm border p-12 text-center text-gray-500">
                    <AlertCircle size={48} className="mx-auto mb-3 text-gray-300" />
                    <p className="font-medium">This class couldn&apos;t be loaded.</p>
                    <p className="mt-1 text-sm">It might be a temporary problem — try again in a moment.</p>
                    <button
                        onClick={() => { refetchClassroom(); refetch(); }}
                        className="mt-4 inline-flex items-center gap-2 rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700 transition-colors"
                    >
                        <RefreshCw size={16} />
                        Try again
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-3">
                    <Link href="/principal" className="flex items-center space-x-2 whitespace-nowrap text-slate-500 hover:text-purple-600 transition-colors">
                        <ArrowLeft size={20} />
                        <span className="font-medium">Back to Classrooms</span>
                    </Link>
                    <div className="hidden sm:block h-6 w-px bg-slate-300"></div>
                    <div className="min-w-0">
                        <h1 className="text-3xl font-bold text-gray-800">{classroom?.name ?? "Loading..."}</h1>
                        {classroom && (
                            <p className="text-gray-500 mt-1">
                                Grade {classroom.grade} &bull; Section {classroom.section}
                                {classroom.classTeacher && ` • Class Teacher: ${classroom.classTeacher.fullName}`}
                            </p>
                        )}
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                    <button
                        onClick={() => setShowPromotionModal(true)}
                        disabled={!classroom}
                        className="flex items-center space-x-2 bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition shadow-md hover:shadow-lg"
                    >
                        <UserCheck size={20} />
                        <span>Promote Students</span>
                    </button>
                    <button
                        onClick={handleOpenRollArrange}
                        disabled={students.length === 0}
                        className="flex items-center space-x-2 bg-amber-500 text-white px-4 py-2 rounded-lg hover:bg-amber-600 disabled:opacity-50 disabled:cursor-not-allowed transition shadow-md hover:shadow-lg"
                        title="Re-number every student's ClassRoll (1, 2, 3…) in alphabetical order by full name"
                    >
                        <ListOrdered size={20} />
                        <span>Arrange Roll</span>
                    </button>
                    <button
                        onClick={() => setShowAdmissionForm(true)}
                        disabled={!classroom}
                        className="flex items-center space-x-2 bg-purple-600 text-white px-4 py-2 rounded-lg hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed transition shadow-md hover:shadow-lg"
                    >
                        <Plus size={20} />
                        <span>Admit Student</span>
                    </button>
                </div>
            </div>

            {/* Capacity Indicator */}
            <div className={`p-4 rounded-lg border ${getCapacityColor()}`}>
                <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                        <Users size={24} />
                        <div>
                            <p className="font-semibold">Classroom Capacity</p>
                            <p className="text-sm opacity-80">
                                {classroom
                                    ? `${totalStudents} / ${capacity} students (${capacityPercentage.toFixed(1)}%)${capacityPercentage >= 100 ? " • Class is full" : capacityPercentage >= 80 ? " • Nearly full" : ""}`
                                    : "Loading..."}
                            </p>
                        </div>
                    </div>
                    {classroom && (
                        <div className="text-right">
                            <p className="text-2xl font-bold">{Math.max(0, capacity - totalStudents)}</p>
                            <p className="text-sm opacity-80">seats available</p>
                        </div>
                    )}
                </div>
            </div>

            {/* Class summary */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white rounded-xl shadow-sm border p-4 min-w-0">
                    <p className="text-sm font-medium text-gray-500">Class teacher</p>
                    <p className="mt-1 font-semibold text-gray-800 truncate">
                        {!classroom ? "Loading..." : classroom.classTeacher ? classroom.classTeacher.fullName : <span className="text-amber-600">Not assigned</span>}
                    </p>
                    {classroom?.classTeacher?.employeeId && <p className="text-xs text-gray-500">{classroom.classTeacher.employeeId}</p>}
                </div>
                <div className="bg-white rounded-xl shadow-sm border p-4 min-w-0">
                    <p className="text-sm font-medium text-gray-500">Eligible for exams</p>
                    <p className="mt-1 font-semibold text-gray-800">
                        {isLoading ? "Loading..." : <>{eligibleCount} <span className="font-normal text-gray-500">of {totalStudents}</span></>}
                    </p>
                    {!isLoading && totalStudents - eligibleCount > 0 && <p className="text-xs text-red-600">{totalStudents - eligibleCount} not eligible</p>}
                </div>
                <div className="bg-white rounded-xl shadow-sm border p-4 min-w-0">
                    <p className="text-sm font-medium text-gray-500">Class type</p>
                    <p className="mt-1 font-semibold text-gray-800">
                        {!classroom ? "Loading..." : classroom.classType === "PRIMARY" ? "Primary" : classroom.classType === "SECONDARY" ? "Secondary" : "Not set"}
                    </p>
                </div>
            </div>

            {/* Filters Section */}
            <div className="bg-white rounded-xl shadow-sm border overflow-hidden">
                <div className="p-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-1 items-center space-x-3">
                        <Search size={20} className="shrink-0 text-gray-400" />
                        <input
                            type="text"
                            aria-label="Search students"
                            placeholder="Search by name, admission no, or email..."
                            value={filters.search}
                            onChange={(e) => updateFilters({ ...filters, search: e.target.value })}
                            className="border-none outline-none text-gray-700 placeholder-gray-400 w-full min-w-0 sm:max-w-md"
                        />
                    </div>
                    <div className="flex items-center space-x-2">
                        {hasActiveFilters && (
                            <button
                                onClick={clearFilters}
                                className="text-sm text-gray-600 hover:text-purple-600 font-medium flex items-center space-x-1"
                            >
                                <X size={16} />
                                <span>Clear Filters</span>
                            </button>
                        )}
                        {(hasMarks || hasFees || hasAttendance) && <button
                            onClick={() => setShowFilters(!showFilters)}
                            aria-expanded={showFilters}
                            className={`flex items-center space-x-2 px-3 py-2 rounded-lg font-medium transition ${showFilters ? 'bg-purple-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                        >
                            <Filter size={18} />
                            <span>Filters</span>
                        </button>}
                    </div>
                </div>

                <div className="p-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
                    <FilterPills<FilterState["students"]>
                        label="Filter students"
                        value={filters.students}
                        onChange={(v) => updateFilters({ ...filters, students: v })}
                        options={[
                            { value: "all", label: "All", count: students.length },
                            { value: "eligible", label: "Eligible for exams", count: eligibleCount },
                            { value: "not-eligible", label: "Not eligible", count: students.length - eligibleCount },
                            ...(inactiveCount > 0 || filters.students === "inactive" ? [{ value: "inactive" as const, label: "Inactive", count: inactiveCount }] : []),
                        ]}
                    />
                    <div className="flex items-center gap-2">
                        <label htmlFor="sort-students" className="text-sm text-gray-500">Sort by</label>
                        <select
                            id="sort-students"
                            value={sort}
                            onChange={(e) => { setSort(e.target.value as Sort); setPage(1); }}
                            className="border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900"
                        >
                            <option value="roll">Class roll</option>
                            <option value="name">Name</option>
                            <option value="admission">Admission number</option>
                        </select>
                    </div>
                </div>

                {showFilters && (hasMarks || hasFees || hasAttendance) && (
                    <div className="p-4 bg-gray-50 border-b border-gray-100">
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                            {hasMarks && (
                                <>
                                    <div>
                                        <label htmlFor="filter-min-marks" className="text-xs font-semibold text-gray-600 mb-1 block">Min Marks</label>
                                        <input
                                            id="filter-min-marks"
                                            type="number"
                                            value={filters.minMarks}
                                            onChange={(e) => updateFilters({ ...filters, minMarks: e.target.value })}
                                            placeholder="0"
                                            className={filterInput}
                                        />
                                    </div>
                                    <div>
                                        <label htmlFor="filter-max-marks" className="text-xs font-semibold text-gray-600 mb-1 block">Max Marks</label>
                                        <input
                                            id="filter-max-marks"
                                            type="number"
                                            value={filters.maxMarks}
                                            onChange={(e) => updateFilters({ ...filters, maxMarks: e.target.value })}
                                            placeholder="100"
                                            className={filterInput}
                                        />
                                    </div>
                                </>
                            )}
                            {hasFees && (
                                <div>
                                    <label htmlFor="filter-fee" className="text-xs font-semibold text-gray-600 mb-1 block">Fee Status</label>
                                    <select
                                        id="filter-fee"
                                        value={filters.feeStatus}
                                        onChange={(e) => updateFilters({ ...filters, feeStatus: e.target.value as FilterState['feeStatus'] })}
                                        className={filterInput}
                                    >
                                        <option value="all">All</option>
                                        <option value="CLEARED">Cleared</option>
                                        <option value="PENDING">Pending</option>
                                        <option value="OVERDUE">Overdue</option>
                                    </select>
                                </div>
                            )}
                            {hasAttendance && (
                                <>
                                    <div>
                                        <label htmlFor="filter-min-att" className="text-xs font-semibold text-gray-600 mb-1 block">Min Attendance %</label>
                                        <input
                                            id="filter-min-att"
                                            type="number"
                                            value={filters.minAttendance}
                                            onChange={(e) => updateFilters({ ...filters, minAttendance: e.target.value })}
                                            placeholder="0"
                                            className={filterInput}
                                        />
                                    </div>
                                    <div>
                                        <label htmlFor="filter-max-att" className="text-xs font-semibold text-gray-600 mb-1 block">Max Attendance %</label>
                                        <input
                                            id="filter-max-att"
                                            type="number"
                                            value={filters.maxAttendance}
                                            onChange={(e) => updateFilters({ ...filters, maxAttendance: e.target.value })}
                                            placeholder="100"
                                            className={filterInput}
                                        />
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* Students Table */}
            <div className="bg-white rounded-xl shadow-sm border overflow-hidden">
                <div className="p-6 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center space-x-3">
                        <div className="bg-purple-50 p-2 rounded-lg text-purple-600">
                            <BookOpen size={24} />
                        </div>
                        <h2 className="text-xl font-bold text-slate-800">Students List</h2>
                    </div>
                    <div className="text-sm text-gray-500">
                        {isLoading ? (
                            <span className="italic">Loading...</span>
                        ) : (
                            <><span className="font-semibold text-gray-800">{filteredStudents.length}</span> of <span className="font-semibold text-gray-800">{totalStudents}</span> students, sorted by {sort === "roll" ? "class roll" : sort === "name" ? "name" : "admission number"}</>
                        )}
                    </div>
                </div>

                {/* Phones and tablets: one stacked row per student */}
                <ul className="divide-y divide-gray-100 lg:hidden">
                    {pageRows.map((student) => (
                        <li key={student.id} className="px-4 py-4 sm:px-6">
                            <div className="flex items-start gap-3">
                                {student.profileImage ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={student.profileImage} alt="" className="w-10 h-10 shrink-0 rounded-full object-cover" />
                                ) : (
                                    <div aria-hidden="true" className="w-10 h-10 shrink-0 rounded-full bg-purple-100 flex items-center justify-center text-purple-600 font-semibold">
                                        {student.fullName.charAt(0).toUpperCase()}
                                    </div>
                                )}
                                <div className="min-w-0 flex-1">
                                    <p className="font-semibold text-gray-800 flex flex-wrap items-center gap-x-2">
                                        <span className="break-words">{student.fullName}</span>
                                        {!student.isActive && <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">Inactive</span>}
                                    </p>
                                    <p className="text-sm text-gray-500">
                                        {student.classRoll != null ? `Roll ${student.classRoll}` : "No class roll"} · {student.admissionNo}
                                    </p>
                                    <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                                        <div className="flex items-center gap-1.5">
                                            <dt className="text-gray-500">Exams</dt>
                                            <dd className={`font-semibold ${student.examEligibility ? 'text-green-700' : 'text-red-700'}`}>{student.examEligibility ? 'Eligible' : 'Not eligible'}</dd>
                                        </div>
                                        {hasAttendance && student.attendancePercentage !== undefined && (
                                            <div className="flex items-center gap-1.5">
                                                <dt className="text-gray-500">Attendance</dt>
                                                <dd className="font-semibold text-gray-800">{student.attendancePercentage.toFixed(1)}%</dd>
                                            </div>
                                        )}
                                        {hasMarks && student.averageMarks !== undefined && (
                                            <div className="flex items-center gap-1.5">
                                                <dt className="text-gray-500">Avg marks</dt>
                                                <dd className="font-semibold text-gray-800">{student.averageMarks}</dd>
                                            </div>
                                        )}
                                        {hasFees && student.feeStatus && (
                                            <div className="flex items-center gap-1.5">
                                                <dt className="text-gray-500">Fees</dt>
                                                <dd className={`font-semibold ${student.feeStatus === 'CLEARED' ? 'text-green-700' : student.feeStatus === 'PENDING' ? 'text-yellow-700' : 'text-red-700'}`}>{student.feeStatus.charAt(0) + student.feeStatus.slice(1).toLowerCase()}</dd>
                                            </div>
                                        )}
                                    </dl>
                                </div>
                            </div>
                            <button
                                onClick={() => openStudent(student.id)}
                                aria-label={`View details of ${student.fullName}`}
                                className="mt-3 min-h-10 w-full rounded-lg border border-purple-300 text-sm font-semibold text-purple-600 hover:bg-purple-50 transition-colors"
                            >
                                View Details
                            </button>
                        </li>
                    ))}
                </ul>

                <div className="hidden lg:block overflow-x-auto">
                    <table className="w-full text-left">
                        <thead className="bg-gray-50 border-b whitespace-nowrap">
                            <tr>
                                <th className="p-4 font-semibold text-gray-600">Name</th>
                                <th className="p-4 font-semibold text-gray-600">Roll Number</th>
                                <th className="hidden 2xl:table-cell p-4 font-semibold text-gray-600">Parent Contact</th>
                                <th className="p-4 font-semibold text-gray-600">Exams</th>
                                {hasAttendance && <th className="p-4 font-semibold text-gray-600">Attendance</th>}
                                {hasMarks && <th className="p-4 font-semibold text-gray-600">Avg Marks</th>}
                                {hasFees && <th className="p-4 font-semibold text-gray-600">Fee Status</th>}
                                <th className="p-4 font-semibold text-gray-600">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {pageRows.map((student) => (
                                <tr key={student.id} className="hover:bg-gray-50">
                                    <td className="p-4">
                                        <div className="flex items-center space-x-3">
                                            {student.profileImage ? (
                                                // eslint-disable-next-line @next/next/no-img-element
                                                <img src={student.profileImage} alt="" className="w-8 h-8 shrink-0 rounded-full object-cover" />
                                            ) : (
                                                <div aria-hidden="true" className="w-8 h-8 shrink-0 rounded-full bg-purple-100 flex items-center justify-center text-purple-600 font-semibold text-sm">
                                                    {student.fullName.charAt(0).toUpperCase()}
                                                </div>
                                            )}
                                            <div className="min-w-0">
                                                <p className="font-medium text-gray-800 flex items-center gap-2">
                                                    {student.fullName}
                                                    {!student.isActive && <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">Inactive</span>}
                                                </p>
                                                <p className="text-xs text-gray-500">{student.email}</p>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="p-4">
                                        <span className="font-mono text-sm bg-gray-100 px-2 py-1 rounded text-gray-700">
                                            {student.classRoll ?? student.rollNumber ?? 'N/A'}
                                        </span>
                                        <p className="mt-1 text-xs text-gray-500">{student.admissionNo}</p>
                                    </td>
                                    <td className="hidden 2xl:table-cell p-4 text-sm text-gray-700">
                                        {student.parentContact || student.primaryContact || <span className="text-gray-400">N/A</span>}
                                    </td>
                                    <td className="p-4">
                                        <span className={`px-2 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${student.examEligibility ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                                            {student.examEligibility ? 'Eligible' : 'Not Eligible'}
                                        </span>
                                    </td>
                                    {hasAttendance && (
                                        <td className="p-4">
                                            {student.attendancePercentage !== undefined ? (
                                                <span className={`px-2 py-1 rounded-full text-xs font-semibold ${student.attendancePercentage >= 75
                                                    ? 'bg-green-100 text-green-700'
                                                    : student.attendancePercentage >= 60
                                                        ? 'bg-yellow-100 text-yellow-700'
                                                        : 'bg-red-100 text-red-700'
                                                    }`}>
                                                    {student.attendancePercentage.toFixed(1)}%
                                                </span>
                                            ) : (
                                                <span className="text-gray-400 text-sm">N/A</span>
                                            )}
                                        </td>
                                    )}
                                    {hasMarks && (
                                        <td className="p-4">
                                            {student.averageMarks !== undefined ? (
                                                <span className="font-semibold text-gray-800">{student.averageMarks}</span>
                                            ) : (
                                                <span className="text-gray-400 text-sm">N/A</span>
                                            )}
                                        </td>
                                    )}
                                    {hasFees && (
                                        <td className="p-4">
                                            {student.feeStatus ? (
                                                <span className={`px-2 py-1 rounded-full text-xs font-semibold ${student.feeStatus === 'CLEARED'
                                                    ? 'bg-green-100 text-green-700'
                                                    : student.feeStatus === 'PENDING'
                                                        ? 'bg-yellow-100 text-yellow-700'
                                                        : 'bg-red-100 text-red-700'
                                                    }`}>
                                                    {student.feeStatus}
                                                </span>
                                            ) : (
                                                <span className="text-gray-400 text-sm">N/A</span>
                                            )}
                                        </td>
                                    )}
                                    <td className="p-4">
                                        <button
                                            onClick={() => openStudent(student.id)}
                                            aria-label={`View details of ${student.fullName}`}
                                            className="inline-flex min-h-10 items-center text-purple-600 text-sm hover:underline font-medium whitespace-nowrap"
                                        >
                                            View Details
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                {filteredStudents.length === 0 && !isLoading && (
                    <div className="p-8 text-center text-gray-500">
                        <div className="flex flex-col items-center space-y-3">
                                            {studentsError ? (
                                                <>
                                                    <AlertCircle size={48} className="text-gray-300" />
                                                    <p className="font-medium">The class list couldn&apos;t be loaded</p>
                                                    <p className="text-sm">{apiErrorMessage(studentsLoadError, "Check your connection and try again.")}</p>
                                                    <button onClick={() => refetch()} className="text-purple-600 hover:underline text-sm font-medium">
                                                        Try again
                                                    </button>
                                                </>
                                            ) : (
                                                <>
                                                    <UserIcon size={48} className="text-gray-300" />
                                                    <p className="font-medium">
                                                        {hasActiveFilters ? 'No students match the filters' : 'No students admitted yet'}
                                                    </p>
                                                    {hasActiveFilters ? (
                                                        <button
                                                            onClick={clearFilters}
                                                            className="text-purple-600 hover:underline text-sm font-medium"
                                                        >
                                                            Clear filters
                                                        </button>
                                                    ) : (
                                                        <button
                                                            onClick={() => setShowAdmissionForm(true)}
                                                            disabled={!classroom}
                                                            className="text-purple-600 hover:underline text-sm font-medium"
                                                        >
                                                            Admit your first student
                                                        </button>
                                                    )}
                                                </>
                                            )}
                        </div>
                    </div>
                )}
                <Pager total={filteredStudents.length} page={current} pageCount={pageCount} onPage={setPage} noun="students" />
            </div>

            {/* Admission Form Modal */}
            {showAdmissionForm && classroom && (
                <ClassroomAdmissionForm
                    classroom={classroom}
                    classroomId={classroomId}
                    onClose={() => setShowAdmissionForm(false)}
                    onSuccess={handleStudentAdded}
                />
            )}

            {/* Student Detail Modal */}
            {selectedStudentId && (
                <StudentDetailModal
                    studentId={selectedStudentId}
                    photo={students.find((s) => s.id === selectedStudentId)?.profileImage}
                    initialTab={studentTab}
                    onClose={closeStudent}
                    onStudentUpdate={handleStudentUpdated}
                />
            )}

            {/* Promotion Modal */}
            {showPromotionModal && classroom && (
                <PromotionModal
                    classroom={classroom}
                    students={students}
                    onClose={() => setShowPromotionModal(false)}
                    onSuccess={handleStudentUpdated}
                />
            )}

            {/* Roll-Arrange Confirmation Modal */}
            {showRollArrangeModal && (
                <ModalShell role="alertdialog" label="Arrange class rolls" onClose={() => { if (!isArranging) setShowRollArrangeModal(false); }}>
                    <div className="bg-white rounded-xl shadow-2xl max-w-md w-full">
                        <div className="p-6">
                            <div className="flex items-center justify-center mb-4">
                                <div className="p-3 rounded-full bg-amber-100">
                                    <AlertCircle size={24} className="text-amber-600" />
                                </div>
                            </div>
                            <h3 className="text-xl font-bold text-gray-800 text-center mb-2">Arrange ClassRolls Alphabetically?</h3>
                            <p className="text-gray-600 text-center mb-6">
                                This will overwrite the <strong>ClassRoll</strong> for every student in <strong>{classroom?.name ?? "this class"}</strong> — assigning 1 to the first name alphabetically, 2 to the second, and so on, for all <strong>{students.length}</strong> students. Admission numbers, the Admission Roll (EZNK…) and the order of records stay unchanged.
                            </p>
                            <div className="flex gap-3">
                                <button
                                    onClick={() => setShowRollArrangeModal(false)}
                                    disabled={isArranging}
                                    className="flex-1 px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors font-medium disabled:opacity-50"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={confirmRollArrange}
                                    disabled={isArranging}
                                    className="flex-1 px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 disabled:opacity-50 transition-colors font-medium"
                                >
                                    {isArranging ? "Re-numbering..." : "Yes, Re-number"}
                                </button>
                            </div>
                        </div>
                    </div>
                </ModalShell>
            )}
        </div>
    );
}
