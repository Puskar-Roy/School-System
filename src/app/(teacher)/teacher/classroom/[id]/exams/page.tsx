"use client";

import { use, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { ArrowLeft, CheckCircle2, ClipboardEdit, Eye, FileSpreadsheet, Lock, MessageSquareText, Save, X } from "lucide-react";
import {
    useGetClassAssessmentsQuery,
    useSaveStudentAssessmentMutation,
    type ClassAssessmentStudent,
    type ClassAssessments,
    type ExamTerm,
    type PrimaryGradeField,
    type SecondaryComponentKey,
} from "@/redux/api/teacherApi";
import { apiErrorMessage } from "@/lib/apiError";
import { paginate } from "@/components/teacher/helpers";
import { OldPager, OldPills, OldSearch } from "@/components/teacher/OldControls";
import {
    EXAM_TERMS,
    byRoll,
    coScholasticCount,
    formatMarks,
    parseMarks,
    studentSummary,
    subjectsPayload,
    toDraft,
    type DraftRow,
    type Progress as ProgressState,
} from "@/components/teacher/marksLogic";

type ProgressFilter = "all" | ProgressState;

export default function ExamMarksPage({ params }: { params: Promise<{ id: string }> }) {
    const { id: classroomId } = use(params);
    const [examType, setExamType] = useState<ExamTerm>("HALF_YEARLY");
    const [activeStudentId, setActiveStudentId] = useState<string | null>(null);
    const [query, setQuery] = useState("");
    const [filter, setFilter] = useState<ProgressFilter>("all");
    const [page, setPage] = useState(1);

    // Always refetch so a permission the principal just toggled is picked up.
    // currentData, not data: after switching exams, `data` still holds the previous exam until the new one
    // arrives, and a student opened in that moment would save Final marks into Half Yearly (or the reverse).
    const { currentData: data, isFetching, isError, refetch } = useGetClassAssessmentsQuery(
        { classroomId, examType },
        { refetchOnMountOrArgChange: true },
    );
    const isLoading = !data && isFetching;

    const students = useMemo(() => [...(data?.students ?? [])].sort(byRoll), [data]);
    const summaries = useMemo(
        () => new Map(students.map((student) => [student.studentId, studentSummary(student, data!)])),
        [students, data],
    );
    const counts = useMemo(() => {
        const values = [...summaries.values()];
        return {
            complete: values.filter((item) => item.state === "complete").length,
            partial: values.filter((item) => item.state === "partial").length,
            empty: values.filter((item) => item.state === "empty").length,
        };
    }, [summaries]);

    // The list the teacher is looking at: filtered by progress and search, 10 per page.
    const q = query.trim().toLowerCase();
    const rows = students.filter(
        (s) => (filter === "all" || summaries.get(s.studentId)?.state === filter) && (!q || s.fullName.toLowerCase().includes(q) || String(s.classRoll ?? s.rollNumber ?? "").toLowerCase().includes(q))
    );
    const { pageCount, current, pageRows } = paginate(rows, page);
    const activeStudent = students.find((student) => student.studentId === activeStudentId) ?? null;
    // "Save & Next" follows the list as filtered.
    const nextStudent = activeStudent ? rows[rows.findIndex((s) => s.studentId === activeStudent.studentId) + 1] ?? null : null;
    const examLabel = EXAM_TERMS.find((term) => term.value === examType)?.label ?? "";
    const isPrimary = data?.classType === "PRIMARY";
    // Only the class teacher enters or edits marks; subject teachers see the sheet read-only.
    const canEdit = !!data?.entryEnabled && !!data?.isClassTeacher;

    const openButton = (student: ClassAssessmentStudent, block = false) => (
        <button
            onClick={() => setActiveStudentId(student.studentId)}
            aria-label={`${canEdit ? "Enter marks for" : "View marks for"} ${student.fullName}`}
            className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors ${block ? "shrink-0" : ""} ${canEdit ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-200" : "bg-blue-100 text-blue-700 hover:bg-blue-200"}`}
        >
            {canEdit ? <ClipboardEdit size={15} className="shrink-0" /> : <Eye size={15} className="shrink-0" />}
            {canEdit ? "Enter Marks" : "View"}
        </button>
    );

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-4">
                    <Link href={`/teacher/classroom/${classroomId}`} className="flex items-center gap-2 font-medium text-gray-600 transition-colors hover:text-emerald-600">
                        <ArrowLeft size={20} />
                        <span>Back to Classroom</span>
                    </Link>
                    <div className="hidden h-6 w-px bg-gray-300 lg:block" />
                    <div>
                        <h1 className="text-3xl font-bold text-gray-800">Exam Marks</h1>
                        {data && <p className="text-sm text-gray-500">{data.classroomName} · {isPrimary ? "Primary (grades)" : "Secondary (marks)"} · Session {data.session}</p>}
                    </div>
                </div>

                <div role="tablist" aria-label="Exam" className="inline-flex rounded-lg border border-gray-200 bg-white p-1 shadow-sm">
                    {EXAM_TERMS.map((term) => (
                        <button
                            key={term.value}
                            role="tab"
                            aria-selected={examType === term.value}
                            onClick={() => { setExamType(term.value); setActiveStudentId(null); setPage(1); }}
                            className={`min-h-10 rounded-md px-4 py-2 text-sm font-semibold transition-colors ${examType === term.value ? "bg-emerald-600 text-white shadow" : "text-gray-600 hover:bg-gray-100"}`}
                        >
                            {term.label} Exam
                        </button>
                    ))}
                </div>
            </div>

            {data && !data.isClassTeacher && (
                <div className="flex gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4 text-blue-900">
                    <Eye size={20} className="mt-0.5 shrink-0" />
                    <p className="text-sm">Only the class teacher enters and edits marks for this class. You can view the marks here.</p>
                </div>
            )}

            {data && data.isClassTeacher && !data.entryEnabled && (
                <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
                    <Lock size={20} className="mt-0.5 shrink-0" />
                    <p className="text-sm">The principal has not enabled marks entry for the <strong>{examLabel} exam</strong>. You can view the marks already entered, but changes cannot be saved until it is enabled.</p>
                </div>
            )}

            {data && isPrimary && <GradeLegend options={data.gradeOptions} />}

            {/* Statistics */}
            {data && (
                <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                    <StatCard label="Total Students" value={data.students.length} accent="border-blue-500" />
                    <StatCard label="Completed" value={counts.complete} accent="border-emerald-500" />
                    <StatCard label="In Progress" value={counts.partial} accent="border-amber-500" />
                    <StatCard label="Not Started" value={counts.empty} accent="border-gray-400" />
                </div>
            )}

            {/* Student list */}
            <div className="overflow-hidden rounded-xl bg-white shadow-xl">
                <div className="flex items-center gap-3 bg-emerald-700 p-5 sm:p-6 text-white">
                    <div className="hidden sm:block rounded-lg bg-white/20 p-2"><FileSpreadsheet size={24} /></div>
                    <div>
                        <h2 className="text-xl font-bold">{examLabel} Exam — Student Marks</h2>
                        <p className="text-sm text-emerald-100">
                            {data ? `${data.subjects.length} subject(s). ` : ""}
                            {data && !data.isClassTeacher
                                ? "Open a student to view their marks."
                                : "Open a student to enter marks. Partial entries can be saved and completed later."}
                        </p>
                    </div>
                </div>

                {isLoading ? (
                    <div className="p-12 text-center">
                        <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-emerald-500 border-t-transparent" />
                        <p className="text-gray-500">Loading marks...</p>
                    </div>
                ) : isError || !data ? (
                    <div className="p-12 text-center text-gray-500">
                        <p>Marks for this class couldn&apos;t be loaded. It might be a temporary problem — try again in a moment.</p>
                        <button onClick={() => refetch()} className="mt-4 rounded-lg border-2 border-gray-300 px-5 py-2 font-medium text-gray-700 transition-colors hover:bg-gray-50">
                            Try again
                        </button>
                    </div>
                ) : data.subjects.length === 0 ? (
                    <EmptyState title="No subjects yet" text="Subjects must be added to this classroom before marks can be entered." />
                ) : students.length === 0 ? (
                    <EmptyState title="No students" text="There are no students in this classroom." />
                ) : (
                    <>
                    <div className="flex flex-col gap-3 border-b border-gray-200 px-5 py-3 lg:flex-row lg:items-center lg:justify-between">
                        <OldPills<ProgressFilter>
                            label="Filter by progress"
                            value={filter}
                            onChange={(v) => { setFilter(v); setPage(1); }}
                            options={[
                                { value: "all", label: "All", count: students.length },
                                { value: "empty", label: "Not started", count: counts.empty },
                                { value: "partial", label: "In progress", count: counts.partial },
                                { value: "complete", label: "Completed", count: counts.complete },
                            ]}
                        />
                        <OldSearch label="Search students" value={query} onChange={(v) => { setQuery(v); setPage(1); }} placeholder="Search by name or roll no..." className="lg:w-72" />
                    </div>
                    {/* Phones: one row per student */}
                    <ul className={`divide-y divide-gray-100 md:hidden ${isFetching ? "opacity-60" : ""}`}>
                        {rows.length === 0 && (
                            <li className="px-4 py-10 text-center text-gray-500">
                                <p>{q ? `No students match "${query.trim()}".` : "No students in this group."}</p>
                                <button onClick={() => { setQuery(""); setFilter("all"); setPage(1); }} className="mt-3 min-h-10 rounded-lg border border-gray-300 px-4 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50">
                                    Clear filters
                                </button>
                            </li>
                        )}
                        {pageRows.map((student) => {
                            const summary = summaries.get(student.studentId)!;
                            const maxTotal = (data.subjectMaxMarks ?? 0) * data.subjects.length;
                            return (
                                <li key={student.studentId} className="px-4 py-3">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="truncate text-sm font-semibold text-gray-900">{student.fullName}</p>
                                            <p className="text-xs text-gray-500">Roll {student.classRoll ?? student.rollNumber ?? "not set"}</p>
                                        </div>
                                        <StatusBadge state={summary.state} />
                                    </div>
                                    <div className="mt-2 flex items-center justify-between gap-3">
                                        <div className="min-w-0 space-y-0.5 text-sm text-gray-600">
                                            <p>Subjects: <span className="font-semibold text-gray-800">{summary.completed}/{data.subjects.length}</span></p>
                                            {!isPrimary && summary.hasTotals && <p>Total: <span className="font-semibold text-gray-800">{formatMarks(summary.obtained)}</span> / {maxTotal}</p>}
                                            {data.coScholastic && <p>Co-scholastic: <span className="font-semibold text-gray-800">{coScholasticCount(student.coScholastic)}</span> / {data.coScholastic.areas.length}</p>}
                                            {data.showRemarks && <p>Remarks: {student.remarks ? <span className="font-semibold text-emerald-700">Added</span> : "—"}</p>}
                                        </div>
                                        {openButton(student, true)}
                                    </div>
                                </li>
                            );
                        })}
                    </ul>

                    <div className={`hidden md:block overflow-x-auto ${isFetching ? "opacity-60" : ""}`}>
                        <table className="ac-table w-full">
                            <thead className="border-b-2 border-gray-200 bg-gray-50">
                                <tr>
                                    <Th align="left">Roll No</Th>
                                    <Th align="left">Student Name</Th>
                                    <Th>Subjects Completed</Th>
                                    {!isPrimary && <Th>Total Marks</Th>}
                                    {data.coScholastic && <Th>Co-scholastic</Th>}
                                    {data.showRemarks && <Th>Remarks</Th>}
                                    <Th>Status</Th>
                                    <Th sticky>Actions</Th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-200">
                                {pageRows.map((student) => {
                                    const summary = summaries.get(student.studentId)!;
                                    const maxTotal = (data.subjectMaxMarks ?? 0) * data.subjects.length;
                                    return (
                                        <tr key={student.studentId} className="group transition-colors hover:bg-gray-50">
                                            <td className="whitespace-nowrap px-3 min-[1360px]:px-6 py-4 text-sm font-medium text-gray-900">{student.classRoll ?? student.rollNumber ?? "—"}</td>
                                            <td className="whitespace-nowrap px-3 min-[1360px]:px-6 py-4 text-sm font-medium text-gray-900">{student.fullName}</td>
                                            <td className="px-3 min-[1360px]:px-6 py-4 text-center">
                                                <div className="mx-auto w-20 min-[1360px]:w-28">
                                                    <div className="mb-1 text-sm font-semibold text-gray-700">{summary.completed}/{data.subjects.length}</div>
                                                    <div className="h-1.5 overflow-hidden rounded-full bg-gray-200">
                                                        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${(summary.completed / data.subjects.length) * 100}%` }} />
                                                    </div>
                                                </div>
                                            </td>
                                            {!isPrimary && (
                                                <td className="whitespace-nowrap px-3 min-[1360px]:px-6 py-4 text-center text-sm">
                                                    {summary.hasTotals
                                                        ? <span className="font-semibold text-gray-900">{formatMarks(summary.obtained)}<span className="font-normal text-gray-500"> / {maxTotal}</span></span>
                                                        : <span className="text-gray-500">—</span>}
                                                </td>
                                            )}
                                            {data.coScholastic && (
                                                <td className="whitespace-nowrap px-3 min-[1360px]:px-6 py-4 text-center text-sm font-semibold text-gray-700">
                                                    {coScholasticCount(student.coScholastic)}<span className="font-normal text-gray-500"> / {data.coScholastic.areas.length}</span>
                                                </td>
                                            )}
                                            {data.showRemarks && (
                                                <td className="px-3 min-[1360px]:px-6 py-4 text-center">
                                                    {student.remarks
                                                        ? <MessageSquareText size={18} className="mx-auto text-emerald-600" aria-label="Remarks added" />
                                                        : <span className="text-sm text-gray-500">—</span>}
                                                </td>
                                            )}
                                            <td className="whitespace-nowrap px-3 min-[1360px]:px-6 py-4 text-center"><StatusBadge state={summary.state} /></td>
                                            <td className="sticky right-0 whitespace-nowrap bg-white px-3 min-[1360px]:px-6 py-4 text-center transition-colors group-hover:bg-gray-50">
                                                {openButton(student)}
                                            </td>
                                        </tr>
                                    );
                                })}
                                {rows.length === 0 && (
                                    <tr>
                                        <td colSpan={8} className="px-6 py-10 text-center text-gray-500">
                                            <p>{q ? `No students match "${query.trim()}".` : "No students in this group."}</p>
                                            <button onClick={() => { setQuery(""); setFilter("all"); setPage(1); }} className="mt-3 rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50">
                                                Clear filters
                                            </button>
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                    <OldPager total={rows.length} page={current} pageCount={pageCount} onPage={setPage} />
                    </>
                )}
            </div>

            {data && activeStudent && (
                <StudentMarksModal
                    key={`${activeStudent.studentId}:${examType}`}
                    data={data}
                    student={activeStudent}
                    examLabel={examLabel}
                    next={nextStudent}
                    canEdit={canEdit}
                    onNext={setActiveStudentId}
                    onClose={() => setActiveStudentId(null)}
                />
            )}
        </div>
    );
}

// ─── Entry modal ───────────────────────────────────────────────────────────────

function StudentMarksModal({ data, student, examLabel, next, canEdit, onNext, onClose }: {
    data: ClassAssessments;
    student: ClassAssessmentStudent;
    examLabel: string;
    next: ClassAssessmentStudent | null;
    canEdit: boolean;
    onNext: (studentId: string) => void;
    onClose: () => void;
}) {
    const isPrimary = data.classType === "PRIMARY";
    const readOnly = !canEdit;
    const initialDrafts = useMemo(() => {
        const byId = new Map(student.assessments.map((entry) => [entry.subjectId, entry]));
        return Object.fromEntries(data.subjects.map((subject) => [subject.id, toDraft(byId.get(subject.id))])) as Record<string, DraftRow>;
    }, [data.subjects, student.assessments]);
    const [drafts, setDrafts] = useState(initialDrafts);
    const [remarks, setRemarks] = useState(student.remarks ?? "");
    const initialCo = useMemo(
        () => Object.fromEntries((data.coScholastic?.areas ?? []).map((area) => [area.key, student.coScholastic?.[area.key] ?? ""])) as Record<string, string>,
        [data.coScholastic, student.coScholastic],
    );
    const [coDraft, setCoDraft] = useState(initialCo);
    const [saveAssessment, { isLoading: isSaving }] = useSaveStudentAssessmentMutation();

    const isDirty =
        JSON.stringify(drafts) !== JSON.stringify(initialDrafts) ||
        (data.showRemarks && remarks !== (student.remarks ?? "")) ||
        (!!data.coScholastic && JSON.stringify(coDraft) !== JSON.stringify(initialCo));
    const hasInvalid = !isPrimary && data.subjects.some((subject) =>
        data.components.some((component) => Number.isNaN(parseMarks(drafts[subject.id][component.key], component.maxMarks))));

    const requestClose = () => {
        if (isDirty && !readOnly && !window.confirm("Discard unsaved changes?")) return;
        onClose();
    };

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") requestClose(); };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    });

    const update = (subjectId: string, field: PrimaryGradeField | SecondaryComponentKey, value: string) =>
        setDrafts((current) => ({ ...current, [subjectId]: { ...current[subjectId], [field]: value } }));

    const subjectTotal = (subjectId: string) => {
        const values = data.components
            .map((component) => parseMarks(drafts[subjectId][component.key], component.maxMarks))
            .filter((value): value is number => value != null && !Number.isNaN(value));
        return values.length ? values.reduce((sum, value) => sum + value, 0) : null;
    };
    const grandTotal = isPrimary ? null : data.subjects.reduce((sum, subject) => sum + (subjectTotal(subject.id) ?? 0), 0);

    const handleSave = async (goNext: boolean) => {
        if (readOnly || hasInvalid) return;
        // Nothing changed: moving on needs no request (and must not write empty marks for a student who has none).
        if (!isDirty) {
            if (goNext && next) onNext(next.studentId);
            return;
        }
        try {
            await saveAssessment({
                classroomId: data.classroomId,
                examType: data.examType,
                studentId: student.studentId,
                subjects: subjectsPayload(data, drafts),
                ...(data.showRemarks ? { remarks: remarks.trim() || null } : {}),
                ...(data.coScholastic ? { coScholastic: Object.fromEntries(Object.entries(coDraft).map(([key, value]) => [key, value || null])) } : {}),
            }).unwrap();
            toast.success(`Marks saved for ${student.fullName}.`);
            if (goNext && next) onNext(next.studentId);
            else onClose();
        } catch (err) {
            toast.error(apiErrorMessage(err, "Marks not saved. Check your connection and try again."));
        }
    };

    const inputClass = "w-full rounded-lg border px-3 py-2 text-sm text-gray-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-500";

    return (
        <div role="dialog" aria-modal="true" aria-label={`${examLabel} marks for ${student.fullName}`} className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onMouseDown={requestClose}>
            <div className="flex max-h-[90dvh] w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl" onMouseDown={(event) => event.stopPropagation()}>
                <div className="flex shrink-0 items-start justify-between gap-4 border-b border-gray-200 p-4 sm:p-6">
                    <div className="min-w-0">
                        <h2 className="text-xl font-bold text-gray-800">{readOnly ? "View Marks" : "Enter Marks"} — {examLabel} Exam</h2>
                        <p className="mt-1 text-sm text-gray-500">
                            {student.fullName}{student.classRoll != null ? ` · Roll ${student.classRoll}` : ""} · {data.subjects.length} subject(s)
                        </p>
                    </div>
                    <button onClick={requestClose} aria-label="Close" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-gray-100">
                        <X size={22} className="text-gray-600" />
                    </button>
                </div>

                <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
                    {readOnly && (
                        <p className="flex items-center gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900"><Lock size={16} className="shrink-0" />{data.isClassTeacher ? "Marks entry is closed for this exam. Showing saved marks only." : "Only the class teacher can enter or edit these marks. Showing saved marks only."}</p>
                    )}
                    {isPrimary && <GradeLegend options={data.gradeOptions} compact />}

                    {/* Phones: one block per subject, fields stacked */}
                    <div className="divide-y divide-gray-100 rounded-lg border border-gray-200 md:hidden">
                        {data.subjects.map((subject) => {
                            const draft = drafts[subject.id];
                            const disabled = readOnly || !subject.editable;
                            const total = isPrimary ? null : subjectTotal(subject.id);
                            return (
                                <div key={subject.id} className={`p-4 ${subject.editable ? "" : "bg-gray-50/70"}`}>
                                    <div className="flex items-baseline justify-between gap-3">
                                        <p className="font-semibold text-gray-800">{subject.name}</p>
                                        {!isPrimary && <p className="text-sm text-gray-600">Total <span className="font-bold text-gray-900">{total == null ? "—" : formatMarks(total)}</span> / {data.subjectMaxMarks}</p>}
                                    </div>
                                    {!subject.editable && <p className="mt-0.5 flex items-center gap-1 text-xs text-gray-500"><Lock size={12} className="shrink-0" />Another teacher&apos;s subject</p>}
                                    <div className="mt-3 grid grid-cols-2 gap-3">
                                        {isPrimary
                                            ? data.gradeFields.map(({ key: field, label }) => (
                                                <label key={field} className="col-span-2 block text-xs font-semibold text-gray-600">
                                                    {label}
                                                    <select
                                                        value={draft[field]}
                                                        disabled={disabled}
                                                        onChange={(event) => update(subject.id, field, event.target.value)}
                                                        className={`${inputClass} mt-1 min-h-10 border-gray-200 bg-white`}
                                                    >
                                                        <option value="">Not graded</option>
                                                        {data.gradeOptions.map((grade) => <option key={grade.code} value={grade.code}>{grade.code} — {grade.label}</option>)}
                                                    </select>
                                                </label>
                                            ))
                                            : data.components.map((component) => {
                                                const invalid = Number.isNaN(parseMarks(draft[component.key], component.maxMarks));
                                                return (
                                                    <label key={component.key} className="block text-xs font-semibold text-gray-600">
                                                        {component.label} <span className="font-normal text-gray-500">/ {component.maxMarks}</span>
                                                        <input
                                                            type="number"
                                                            inputMode="decimal"
                                                            min={0}
                                                            max={component.maxMarks}
                                                            step="0.5"
                                                            value={draft[component.key]}
                                                            disabled={disabled}
                                                            onChange={(event) => update(subject.id, component.key, event.target.value)}
                                                            placeholder="—"
                                                            aria-invalid={invalid}
                                                            className={`${inputClass} mt-1 min-h-10 ${invalid ? "border-red-400 bg-red-50" : "border-gray-200 bg-white"}`}
                                                        />
                                                        {invalid && <span className="mt-1 block font-normal text-red-600">0–{component.maxMarks}</span>}
                                                    </label>
                                                );
                                            })}
                                    </div>
                                </div>
                            );
                        })}
                        {!isPrimary && (
                            <p className="flex justify-between bg-emerald-50/60 px-4 py-3 text-sm">
                                <span className="font-semibold text-gray-700">Grand Total</span>
                                <span className="font-bold text-emerald-800">{formatMarks(grandTotal ?? 0)} / {(data.subjectMaxMarks ?? 0) * data.subjects.length}</span>
                            </p>
                        )}
                    </div>

                    <div className="hidden md:block overflow-x-auto rounded-lg border border-gray-200">
                        <table className="ac-table w-full text-sm">
                            <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-600">
                                <tr>
                                    <th className="min-w-36 px-4 py-3 text-left font-bold">Subject</th>
                                    {isPrimary ? (
                                        data.gradeFields.map((field) => <th key={field.key} className="min-w-52 px-4 py-3 text-left font-bold">{field.label}</th>)
                                    ) : (
                                        <>
                                            {data.components.map((component) => (
                                                <th key={component.key} className="min-w-28 px-3 py-3 text-left font-bold">
                                                    {component.label}<span className="block font-normal normal-case text-gray-500">out of {component.maxMarks}</span>
                                                </th>
                                            ))}
                                            <th className="px-3 py-3 text-center font-bold">Total<span className="block font-normal normal-case text-gray-500">out of {data.subjectMaxMarks}</span></th>
                                        </>
                                    )}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {data.subjects.map((subject) => {
                                    const draft = drafts[subject.id];
                                    const disabled = readOnly || !subject.editable;
                                    const total = isPrimary ? null : subjectTotal(subject.id);
                                    return (
                                        <tr key={subject.id} className={subject.editable ? "" : "bg-gray-50/70"}>
                                            <td className="min-w-36 px-4 py-3 align-top">
                                                <span className="font-semibold text-gray-800">{subject.name}</span>
                                                {!subject.editable && <span className="mt-0.5 flex items-center gap-1 text-xs text-gray-500"><Lock size={12} className="shrink-0" />Another teacher&apos;s subject</span>}
                                            </td>
                                            {isPrimary ? (
                                                data.gradeFields.map(({ key: field, label }) => (
                                                    <td key={field} className="px-4 py-3">
                                                        <select
                                                            value={draft[field]}
                                                            disabled={disabled}
                                                            onChange={(event) => update(subject.id, field, event.target.value)}
                                                            aria-label={`${subject.name} ${label}`}
                                                            className={`${inputClass} border-gray-200 bg-white`}
                                                        >
                                                            <option value="">Not graded</option>
                                                            {data.gradeOptions.map((grade) => <option key={grade.code} value={grade.code}>{grade.code} — {grade.label}</option>)}
                                                        </select>
                                                    </td>
                                                ))
                                            ) : (
                                                <>
                                                    {data.components.map((component) => {
                                                        const invalid = Number.isNaN(parseMarks(draft[component.key], component.maxMarks));
                                                        return (
                                                            <td key={component.key} className="px-3 py-3 align-top">
                                                                <input
                                                                    type="number"
                                                                    inputMode="decimal"
                                                                    min={0}
                                                                    max={component.maxMarks}
                                                                    step="0.5"
                                                                    value={draft[component.key]}
                                                                    disabled={disabled}
                                                                    onChange={(event) => update(subject.id, component.key, event.target.value)}
                                                                    placeholder="—"
                                                                    aria-label={`${subject.name} ${component.label}`}
                                                                    aria-invalid={invalid}
                                                                    className={`${inputClass} ${invalid ? "border-red-400 bg-red-50" : "border-gray-200 bg-white"}`}
                                                                />
                                                                {invalid && <span className="mt-1 block text-xs text-red-600">0–{component.maxMarks}</span>}
                                                            </td>
                                                        );
                                                    })}
                                                    <td className="whitespace-nowrap px-3 py-3 text-center align-top font-bold text-gray-900">
                                                        <span className="inline-block pt-2">{total == null ? <span className="font-normal text-gray-500">—</span> : formatMarks(total)}</span>
                                                    </td>
                                                </>
                                            )}
                                        </tr>
                                    );
                                })}
                            </tbody>
                            {!isPrimary && (
                                <tfoot className="border-t-2 border-gray-200 bg-emerald-50/60">
                                    <tr>
                                        <td colSpan={data.components.length + 1} className="px-4 py-3 text-right font-semibold text-gray-700">Grand Total</td>
                                        <td className="whitespace-nowrap px-3 py-3 text-center font-bold text-emerald-800">
                                            {formatMarks(grandTotal ?? 0)} / {(data.subjectMaxMarks ?? 0) * data.subjects.length}
                                        </td>
                                    </tr>
                                </tfoot>
                            )}
                        </table>
                    </div>

                    {data.coScholastic && (
                        <fieldset className="rounded-lg border border-gray-200 p-4">
                            <legend className="px-1 text-sm font-semibold text-gray-700">
                                Co-scholastic Areas <span className="font-normal text-gray-500">({data.coScholastic.term} on the report card)</span>
                            </legend>
                            <div className="mt-1 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                {data.coScholastic.areas.map((area) => (
                                    <div key={area.key}>
                                        <label htmlFor={`co-${area.key}`} className="mb-1 block text-sm font-medium text-gray-600">{area.label}</label>
                                        <select
                                            id={`co-${area.key}`}
                                            value={coDraft[area.key] ?? ""}
                                            disabled={readOnly}
                                            onChange={(event) => setCoDraft((current) => ({ ...current, [area.key]: event.target.value }))}
                                            className={`${inputClass} border-gray-200 bg-white`}
                                        >
                                            <option value="">Not graded</option>
                                            {data.coScholastic!.grades.map((grade) => (
                                                <option key={grade.code} value={grade.code}>
                                                    {grade.code} ({grade.range}){grade.note ? ` — ${grade.note}` : ""}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                ))}
                            </div>
                            <p className="mt-3 text-xs text-gray-500">Graded on the 8-point scale printed on the report card: A1 is highest, E needs improvement.</p>
                        </fieldset>
                    )}

                    {data.showRemarks && (
                        <div>
                            <label htmlFor="exam-remarks" className="mb-1 flex items-center gap-2 text-sm font-semibold text-gray-700">
                                <MessageSquareText size={16} className="shrink-0 text-emerald-600" />Class Teacher&apos;s Remarks
                                <span className="font-normal text-gray-500">(visible to the class teacher only)</span>
                            </label>
                            <textarea
                                id="exam-remarks"
                                value={remarks}
                                disabled={readOnly}
                                maxLength={1000}
                                rows={3}
                                onChange={(event) => setRemarks(event.target.value)}
                                placeholder="Overall remarks on the student's performance"
                                className={`${inputClass} border-gray-200 bg-white`}
                            />
                            <p className="mt-1 text-right text-xs text-gray-500">{remarks.length}/1000</p>
                        </div>
                    )}

                    {data.isClassTeacher && !data.showRemarks && (
                        <p className="flex items-center gap-2 rounded-lg bg-gray-50 p-3 text-sm text-gray-600">
                            <MessageSquareText size={16} className="shrink-0 text-emerald-600" />
                            Class Teacher&apos;s Remarks are written with the Final exam marks. Open the Final Exam tab to add them.
                        </p>
                    )}

                    {!readOnly && <p className="text-xs text-gray-500">All fields are optional — save what you have now and complete the rest later. Clearing a field removes that mark.</p>}
                </div>

                <div className="flex shrink-0 flex-wrap items-center justify-end gap-3 border-t border-gray-200 bg-gray-50 p-4 sm:p-5">
                    <button onClick={requestClose} className="flex-1 sm:flex-none justify-center min-h-10 rounded-lg border-2 border-gray-300 px-5 py-2 font-medium text-gray-700 transition-colors hover:bg-gray-100">
                        {readOnly ? "Close" : "Cancel"}
                    </button>
                    {!readOnly && next && (
                        <button
                            onClick={() => handleSave(true)}
                            disabled={isSaving || hasInvalid}
                            className="flex-1 sm:flex-none flex justify-center min-h-10 items-center gap-2 rounded-lg border-2 border-emerald-600 px-5 py-2 font-medium text-emerald-700 transition-colors hover:bg-emerald-50 disabled:opacity-50"
                        >
                            {isDirty ? "Save & Next" : "Next Student"}
                        </button>
                    )}
                    {!readOnly && (
                        <button
                            onClick={() => handleSave(false)}
                            disabled={isSaving || hasInvalid || !isDirty}
                            className="flex-1 sm:flex-none flex justify-center min-h-10 items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2 font-medium text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
                        >
                            <Save size={18} className="shrink-0" />
                            {isSaving ? "Saving..." : "Save Marks"}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}

// ─── Small pieces ──────────────────────────────────────────────────────────────

function GradeLegend({ options, compact }: { options: ClassAssessments["gradeOptions"]; compact?: boolean }) {
    return (
        <div className={`rounded-xl border border-gray-200 bg-white ${compact ? "p-3" : "p-4 shadow-sm"}`}>
            {!compact && <p className="mb-2 text-sm font-semibold text-gray-700">Grading scale (Primary)</p>}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {options.map((grade) => (
                    <div key={grade.code} className="flex items-center overflow-hidden rounded-lg border border-gray-200 text-sm">
                        <span className="w-14 shrink-0 bg-gray-100 px-3 py-2 text-center font-bold text-gray-800">{grade.code}</span>
                        <span className="min-w-0 px-3 py-2 font-medium uppercase tracking-wide text-gray-700">{grade.label}</span>
                    </div>
                ))}
            </div>
        </div>
    );
}

function StatCard({ label, value, accent }: { label: string; value: number; accent: string }) {
    return (
        <div className={`rounded-lg border-l-4 bg-white p-4 shadow-md ${accent}`}>
            <p className="text-sm font-medium text-gray-500">{label}</p>
            <p className="text-2xl font-bold text-gray-800">{value.toLocaleString("en-IN")}</p>
        </div>
    );
}

function StatusBadge({ state }: { state: ProgressState }) {
    const styles: Record<ProgressState, [string, string]> = {
        complete: ["Completed", "bg-emerald-50 text-emerald-700"],
        partial: ["In progress", "bg-amber-50 text-amber-700"],
        empty: ["Not started", "bg-gray-100 text-gray-600"],
    };
    const [label, className] = styles[state];
    return (
        <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${className}`}>
            {state === "complete" && <CheckCircle2 size={13} className="shrink-0" />}{label}
        </span>
    );
}

function Th({ children, align = "center", sticky }: { children: ReactNode; align?: "left" | "center"; sticky?: boolean }) {
    return <th className={`px-3 py-4 min-[1360px]:px-6 ${sticky ? "sticky right-0 bg-gray-50" : ""} ${align === "left" ? "text-left" : "text-center"} text-xs font-bold uppercase tracking-wider text-gray-600`}>{children}</th>;
}

function EmptyState({ title, text }: { title: string; text: string }) {
    return (
        <div className="p-12 text-center">
            <FileSpreadsheet size={48} className="mx-auto mb-4 text-gray-300" />
            <p className="font-semibold text-gray-700">{title}</p>
            <p className="text-sm text-gray-500">{text}</p>
        </div>
    );
}
