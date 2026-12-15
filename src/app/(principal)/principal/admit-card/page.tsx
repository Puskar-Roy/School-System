"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { FileText, CheckCircle, Loader2, AlertTriangle, Download, Eye, Search, X } from "lucide-react";
import toast from 'react-hot-toast';
import {
    useGetAllClassroomsQuery,
    useGetClassroomStudentsQuery,
    useGetExamScheduleQuery,
    useGetStudentAdmitCardPreviewQuery,
    useGetSubjectsByClassroomQuery,
    useCreateAdmitCardMutation,
    useGetAdmitCardReleaseQuery,
    useSetAdmitCardReleaseMutation,
    useSetExamScheduleMutation,
    useUpdateExamScheduleMutation,
    type AdmitCardPreview as AdmitCardPreviewData,
    type AdmitCardRelease,
    type ClassroomStudent,
} from "@/redux/api/principalApi";
import { apiErrorMessage } from "@/lib/apiError";
import { dateTimeText, toLocalInput } from "@/lib/dates";
import ModalShell from "@/components/principal/ModalShell";
import { FilterPills, Pager, StatCard, paginate } from "@/components/principal/helpers";

type ExamType = "HALF_YEARLY" | "FINAL";

const EXAM_TYPES: { value: ExamType; label: string }[] = [
    { value: "HALF_YEARLY", label: "Half Yearly Examination" },
    { value: "FINAL", label: "Final Examination" },
];

const toDateInputValue = (value: string | null | undefined) => value ? value.slice(0, 10) : '';

// Orders grades the way the school talks about them: Nursery, KG/LKG, UKG, then 1 to 12.
function gradeNumber(grade: string) {
    const g = grade.trim().toLowerCase();
    if (g === "nursery") return -2;
    if (g === "kg" || g === "lkg") return -1;
    if (g === "ukg") return 0;
    const n = parseInt(g, 10);
    return Number.isNaN(n) ? 99 : n;
}

const LEVELS = ["Pre-Primary", "Primary", "Middle School", "High School", "Senior Secondary", "Other"] as const;

function levelOf(grade: string): (typeof LEVELS)[number] {
    const n = gradeNumber(grade);
    if (n <= 0) return "Pre-Primary";
    if (n <= 5) return "Primary";
    if (n <= 8) return "Middle School";
    if (n <= 10) return "High School";
    if (n <= 12) return "Senior Secondary";
    return "Other";
}

type Eligibility = "all" | "eligible" | "ineligible";
const STUDENTS_PER_PAGE = 12;

function byRoll(a: ClassroomStudent, b: ClassroomStudent) {
    const ra = a.classRoll ?? Number.POSITIVE_INFINITY;
    const rb = b.classRoll ?? Number.POSITIVE_INFINITY;
    return ra - rb || a.fullName.localeCompare(b.fullName);
}

function saveBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const pdfName = (student: ClassroomStudent, exam: ExamType) => `AdmitCard_${student.fullName.replace(/[^\w-]+/g, '_').slice(0, 40)}_${exam}.pdf`;

export default function AdmitCardPage() {
    const [selectedClassroomId, setSelectedClassroomId] = useState("");
    const [selectedExamType, setSelectedExamType] = useState<ExamType | "">("");
    const scheduleKey = `${selectedClassroomId}:${selectedExamType}`;

    // Dates being edited for the current class and exam. Null means "show what the server has".
    const [draft, setDraft] = useState<{ key: string; dates: Record<string, string> } | null>(null);
    // Dates just saved, shown until the refetch catches up.
    const [justSaved, setJustSaved] = useState<{ key: string; dates: Record<string, string> } | null>(null);
    const [selection, setSelection] = useState<{ classroomId: string; ids: string[] }>({ classroomId: "", ids: [] });
    const [generating, setGenerating] = useState(false);
    const [search, setSearch] = useState("");
    const [eligibility, setEligibility] = useState<Eligibility>("all");
    const [page, setPage] = useState(1);
    const [previewStudent, setPreviewStudent] = useState<ClassroomStudent | null>(null);
    const [downloadingId, setDownloadingId] = useState<string | null>(null);
    const [bulk, setBulk] = useState<{ done: number; total: number } | null>(null);

    const classroomsQ = useGetAllClassroomsQuery();
    const { isLoading: loadingClassrooms } = classroomsQ;
    const classrooms = useMemo(
        () => [...(classroomsQ.data ?? [])].sort((a, b) => gradeNumber(a.grade) - gradeNumber(b.grade) || a.section.localeCompare(b.section) || a.name.localeCompare(b.name, "en-IN", { numeric: true })),
        [classroomsQ.data]
    );
    const studentsQ = useGetClassroomStudentsQuery(selectedClassroomId, { skip: !selectedClassroomId });
    const { isLoading: loadingStudents } = studentsQ;
    const subjectsQ = useGetSubjectsByClassroomQuery(selectedClassroomId, { skip: !selectedClassroomId });
    const { isLoading: loadingSubjects } = subjectsQ;
    const scheduleQ = useGetExamScheduleQuery(
        { classroomId: selectedClassroomId, examType: selectedExamType },
        { skip: !selectedClassroomId || !selectedExamType },
    );
    const [setExamSchedule, { isLoading: savingSchedule }] = useSetExamScheduleMutation();
    const [updateExamSchedule, { isLoading: updatingSchedule }] = useUpdateExamScheduleMutation();
    const isSavingSchedule = savingSchedule || updatingSchedule;
    const [createAdmitCard] = useCreateAdmitCardMutation();

    // ─── Release to students ─────────────────────────────────────
    // The server sets a release time only on cards that already exist, and a new card is visible at once.
    // So a time chosen before any card exists is kept here and applied as the cards are generated.
    const [planned, setPlanned] = useState<{ key: string; releaseAt: string } | null>(null);
    const releaseQ = useGetAdmitCardReleaseQuery(
        { classroomId: selectedClassroomId, examType: selectedExamType || "HALF_YEARLY" },
        { skip: !selectedClassroomId || !selectedExamType, refetchOnMountOrArgChange: true },
    );
    const release = releaseQ.currentData;
    const [setAdmitCardRelease, { isLoading: savingRelease }] = useSetAdmitCardReleaseMutation();
    const plannedReleaseAt = planned?.key === scheduleKey ? planned.releaseAt : null;

    const saveRelease = async (releaseAt: string | null) => {
        if (!selectedClassroomId || !selectedExamType || !release) return;
        if (release.cardsIssued === 0) {
            setPlanned(releaseAt ? { key: scheduleKey, releaseAt } : null);
            return;
        }
        try {
            const { updated } = await setAdmitCardRelease({ classroomId: selectedClassroomId, examType: selectedExamType, releaseAt }).unwrap();
            const cards = `${updated} admit card${updated === 1 ? "" : "s"}`;
            toast.success(releaseAt ? `Students will see ${cards} on ${dateTimeText(releaseAt)}.` : `Students can now see ${cards}.`);
        } catch (err) {
            toast.error(apiErrorMessage(err, "The release time wasn't saved. Try again in a moment."));
        }
    };

    /** Puts cards just generated under the class's release time, if one is still to come. False when that failed. */
    const holdNewCards = async () => {
        const releaseAt = plannedReleaseAt ?? release?.releaseAt ?? null;
        if (!selectedExamType || !releaseAt || new Date(releaseAt).getTime() <= Date.now()) return true;
        try {
            await setAdmitCardRelease({ classroomId: selectedClassroomId, examType: selectedExamType, releaseAt }).unwrap();
            return true;
        } catch {
            return false;
        }
    };
    const HOLD_FAILED = "The release time wasn't applied, so students may already see the new cards. Set it again under Release to Students.";

    const subjects = useMemo(() => (selectedClassroomId ? subjectsQ.data ?? [] : []), [selectedClassroomId, subjectsQ.data]);
    // Students who have left the school (deactivated) don't sit exams.
    const students = useMemo(
        () => (selectedClassroomId ? [...(studentsQ.data ?? [])].filter((s) => s.isActive !== false).sort(byRoll) : []),
        [selectedClassroomId, studentsQ.data]
    );

    // ─── Exam dates ──────────────────────────────────────────────
    const serverDates = useMemo(() => {
        const entries = selectedExamType && selectedClassroomId ? scheduleQ.data ?? [] : [];
        return Object.fromEntries(subjects.map((s) => [s.id, toDateInputValue(entries.find((e) => e.subjectId === s.id)?.examDate)]));
    }, [selectedClassroomId, selectedExamType, scheduleQ.data, subjects]);
    const savedDates = justSaved?.key === scheduleKey && scheduleQ.isFetching ? justSaved.dates : serverDates;
    const hasPersistedSchedule = subjects.length > 0 && subjects.every((s) => Boolean(savedDates[s.id]));
    const isEditingSchedule = draft?.key === scheduleKey;
    const examScheduleDates = isEditingSchedule ? draft.dates : savedDates;
    const scheduleComplete = subjects.length > 0 && subjects.every((s) => Boolean(examScheduleDates[s.id]));
    const scheduleSaved = hasPersistedSchedule && !isEditingSchedule;
    const datesLocked = scheduleSaved;
    const scheduleLoading = loadingSubjects || (scheduleQ.isFetching && !scheduleQ.data);

    // Listed in exam-date order (as saved), undated subjects last, so the schedule reads like the timetable.
    const orderedSubjects = [...subjects].sort((a, b) => {
        const da = savedDates[a.id] || "9999";
        const db = savedDates[b.id] || "9999";
        return da.localeCompare(db) || a.name.localeCompare(b.name);
    });

    const setDate = (subjectId: string, value: string) => setDraft({ key: scheduleKey, dates: { ...examScheduleDates, [subjectId]: value } });

    // ─── Students ────────────────────────────────────────────────
    const eligibleStudents = students.filter((s) => s.examEligibility === true);
    const selectedStudentIds = selection.classroomId === selectedClassroomId ? selection.ids : [];
    const selectAll = eligibleStudents.length > 0 && eligibleStudents.every((s) => selectedStudentIds.includes(s.id));
    const selectedStudentId = selectedStudentIds[0] ?? '';
    const ineligibleCount = students.length - eligibleStudents.length;
    const datesSet = subjects.filter((s) => Boolean(examScheduleDates[s.id])).length;
    const q = search.trim().toLowerCase();
    const filteredStudents = students.filter((s) => {
        if (eligibility === "eligible" && s.examEligibility !== true) return false;
        if (eligibility === "ineligible" && s.examEligibility === true) return false;
        if (!q) return true;
        return [s.fullName, s.admissionNo, s.rollNumber ?? "", s.classRoll != null ? String(s.classRoll) : ""].some((v) => v.toLowerCase().includes(q));
    });
    const { pageCount, current, pageRows } = paginate(filteredStudents, page, STUDENTS_PER_PAGE);
    const busy = generating || bulk !== null;
    const classLevels = LEVELS.map((level) => ({ level, items: classrooms.filter((c) => levelOf(c.grade) === level) })).filter((g) => g.items.length > 0);

    const { data: admitCardPreview, isFetching: loadingPreview, isError: previewError } = useGetStudentAdmitCardPreviewQuery(
        { studentId: selectedStudentId, examType: selectedExamType },
        { skip: !selectedStudentId || !selectedExamType },
    );

    const chooseClassroom = (id: string) => {
        setSelectedClassroomId(id);
        setDraft(null);
        setSearch("");
        setEligibility("all");
        setPage(1);
    };
    const chooseExamType = (value: ExamType | "") => {
        setSelectedExamType(value);
        setDraft(null);
    };

    const handleSelectAll = () => {
        setSelection({ classroomId: selectedClassroomId, ids: selectAll ? [] : eligibleStudents.map((s) => s.id) });
    };

    const handleStudentToggle = (studentId: string) => {
        const student = students.find((s) => s.id === studentId);
        // Prevent selecting students who are not exam eligible
        if (!selectedStudentIds.includes(studentId) && student && student.examEligibility !== true) {
            toast.error(`${student.fullName} is not eligible for exam.`);
            return;
        }

        setSelection({
            classroomId: selectedClassroomId,
            ids: selectedStudentIds.includes(studentId) ? selectedStudentIds.filter((id) => id !== studentId) : [...selectedStudentIds, studentId],
        });
    };

    const canGenerate = Boolean(selectedClassroomId && selectedExamType && selectedStudentIds.length > 0 && scheduleSaved);
    const canAct = Boolean(selectedExamType) && scheduleSaved;
    const blockedReason = !selectedExamType ? "Choose an exam to preview or download admit cards." : !scheduleSaved ? "Save the exam dates above before you preview or download admit cards." : null;

    const downloadOne = async (student: ClassroomStudent) => {
        if (!selectedExamType || !canAct) return;
        setDownloadingId(student.id);
        try {
            const blob = await createAdmitCard({ studentId: student.id, examType: selectedExamType }).unwrap();
            saveBlob(blob, pdfName(student, selectedExamType));
            toast.success(`Admit card for ${student.fullName} downloaded.`);
            if (!(await holdNewCards())) toast.error(HOLD_FAILED, { duration: 8000 });
            releaseQ.refetch();
        } catch (err) {
            toast.error(apiErrorMessage(err, `The admit card for ${student.fullName} wasn't downloaded. Try again in a moment.`));
        } finally {
            setDownloadingId(null);
        }
    };

    const handleSaveExamSchedule = async () => {
        if (!selectedClassroomId || !selectedExamType || !scheduleComplete) return;

        try {
            const payload = {
                classroomId: selectedClassroomId,
                examType: selectedExamType,
                schedule: subjects.map((subject) => ({
                    subjectId: subject.id,
                    examDate: examScheduleDates[subject.id],
                })),
            };
            if (hasPersistedSchedule) await updateExamSchedule(payload).unwrap();
            else await setExamSchedule(payload).unwrap();
            setJustSaved({ key: scheduleKey, dates: { ...examScheduleDates } });
            setDraft(null);
            toast.success('Exam dates saved. You can now generate admit cards.');
        } catch (err) {
            toast.error(apiErrorMessage(err, "Exam dates weren't saved. Check every date and try again."));
        }
    };

    const handleGenerateAdmitCards = async () => {
        if (!canGenerate || !selectedExamType) return;

        // Only students with examEligibility === true can get an admit card.
        const ineligibleStudents = students.filter(s =>
            selectedStudentIds.includes(s.id) && s.examEligibility !== true
        );

        if (ineligibleStudents.length > 0) {
            const names = ineligibleStudents.map(s => s.fullName).join(', ');
            toast.error(`Cannot generate admit cards: ${names} ${ineligibleStudents.length === 1 ? 'is' : 'are'} not eligible for exam. Please deselect ${ineligibleStudents.length === 1 ? 'them' : 'them'} and try again.`);
            return;
        }

        const chosen = students.filter((s) => selectedStudentIds.includes(s.id));
        setGenerating(true);
        setBulk({ done: 0, total: chosen.length });
        const failed: ClassroomStudent[] = [];
        let held = true;
        for (const [i, student] of chosen.entries()) {
            try {
                const blob = await createAdmitCard({
                    studentId: student.id,
                    examType: selectedExamType,
                }).unwrap();
                // Trigger a browser download for this PDF
                saveBlob(blob, pdfName(student, selectedExamType));
                // After every card, so none stays visible while the rest are still being made.
                held = await holdNewCards();
            } catch {
                failed.push(student);
            }
            setBulk({ done: i + 1, total: chosen.length });
        }
        setGenerating(false);
        setBulk(null);
        if (!held) toast.error(HOLD_FAILED, { duration: 8000 });
        releaseQ.refetch();

        const successCount = chosen.length - failed.length;
        if (failed.length === 0) {
            toast.success(`Generated & downloaded ${successCount} admit card${successCount === 1 ? '' : 's'}.`);
            setSelection({ classroomId: selectedClassroomId, ids: [] });
        } else {
            // Keep only the failures selected so "Generate" retries just those.
            setSelection({ classroomId: selectedClassroomId, ids: failed.map((s) => s.id) });
            const names = failed.slice(0, 3).map((s) => s.fullName).join(', ');
            if (successCount > 0) toast.success(`Generated & downloaded ${successCount} admit card${successCount === 1 ? '' : 's'}.`);
            toast.error(
                `${failed.length} admit card${failed.length === 1 ? " wasn't" : "s weren't"} downloaded (${names}${failed.length > 3 ? ' and others' : ''}). ${failed.length === 1 ? "It's" : "They're"} still selected, so try again.`,
                { duration: 7000 },
            );
        }
    };

    const selectedClassroom = classrooms.find(c => c.id === selectedClassroomId);
    const scheduleStatus = scheduleSaved ? 'Saved' : scheduleComplete ? 'Ready to save' : 'Incomplete';

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center space-x-3 sm:space-x-4">

                    <div className="h-6 w-px bg-gray-300"></div>
                    <h1 className="text-3xl font-bold text-gray-800">Create Admit Card</h1>
                </div>
            </div>

            {/* Summary */}
            {selectedClassroomId && (
                <section aria-label="Summary" className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <StatCard
                        label="Class"
                        value={<span className="block truncate text-2xl">{selectedClassroom?.name ?? "…"}</span>}
                        note={selectedClassroom?.classTeacher ? `Class teacher ${selectedClassroom.classTeacher.fullName}` : "No class teacher assigned"}
                    />
                    <StatCard
                        label="Exam dates"
                        value={!selectedExamType ? "No exam chosen" : scheduleLoading ? "…" : subjects.length === 0 ? "No subjects" : `${datesSet} of ${subjects.length} set`}
                        tone={scheduleSaved ? "text-green-600" : "text-gray-800"}
                        note={!selectedExamType ? "Choose an examination type above." : `${EXAM_TYPES.find((e) => e.value === selectedExamType)?.label}, ${scheduleSaved ? "dates saved" : "dates not saved yet"}`}
                    />
                    <StatCard
                        label="Eligible students"
                        value={loadingStudents ? "…" : <>{eligibleStudents.length.toLocaleString("en-IN")}<span className="text-base font-normal text-gray-500"> of {students.length.toLocaleString("en-IN")}</span></>}
                        note={ineligibleCount > 0 ? `${ineligibleCount} not eligible for exams` : "Everyone is eligible"}
                    />
                </section>
            )}

            {/* Main Card */}
            <div className="bg-white rounded-xl shadow-md border-t-4 border-purple-600">
                <div className="p-6 border-b border-gray-100 flex items-center space-x-3">
                    <div className="bg-purple-50 p-2 rounded-lg text-purple-600">
                        <FileText size={24} />
                    </div>
                    <h2 className="text-xl font-bold text-gray-800">Admit Card Generator</h2>
                </div>

                <div className="p-6 space-y-6">
                    {/* Selection Form */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {/* Classroom Selection */}
                        <div>
                            <label htmlFor="admit-class" className="block text-sm font-semibold text-gray-700 mb-2">
                                Select Class <span className="text-red-500">*</span>
                            </label>
                            {loadingClassrooms ? (
                                <div className="flex items-center space-x-2 text-gray-500">
                                    <Loader2 size={16} className="motion-safe:animate-spin" />
                                    <span className="text-sm">Loading classrooms...</span>
                                </div>
                            ) : classroomsQ.isError ? (
                                <p className="text-sm text-red-700">
                                    Classes didn&apos;t load.{" "}
                                    <button onClick={() => classroomsQ.refetch()} className="font-semibold text-purple-600 hover:underline">Try again</button>
                                </p>
                            ) : (
                                <select
                                    id="admit-class"
                                    value={selectedClassroomId}
                                    onChange={(e) => chooseClassroom(e.target.value)}
                                    disabled={generating}
                                    className="w-full px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm text-gray-700 focus:ring-2 focus:ring-purple-500 focus:border-purple-500 focus:outline-none transition-all hover:border-purple-300 shadow-sm"
                                >
                                    <option value="">Choose class...</option>
                                    {classLevels.map((g) => (
                                        <optgroup key={g.level} label={g.level}>
                                            {g.items.map((cls) => (
                                                <option key={cls.id} value={cls.id}>
                                                    {cls.name} ({cls.total} students)
                                                </option>
                                            ))}
                                        </optgroup>
                                    ))}
                                </select>
                            )}
                        </div>

                        {/* Exam Type Selection */}
                        <div>
                            <label htmlFor="admit-exam" className="block text-sm font-semibold text-gray-700 mb-2">
                                Examination Type <span className="text-red-500">*</span>
                            </label>
                            <select
                                id="admit-exam"
                                value={selectedExamType}
                                onChange={(e) => chooseExamType(e.target.value as ExamType | "")}
                                disabled={generating}
                                className="w-full px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm text-gray-700 focus:ring-2 focus:ring-purple-500 focus:border-purple-500 focus:outline-none transition-all hover:border-purple-300 shadow-sm"
                            >
                                <option value="">Choose exam type...</option>
                                {EXAM_TYPES.map((exam) => (
                                    <option key={exam.value} value={exam.value}>{exam.label}</option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {/* Exam Schedule */}
                    {selectedClassroomId && selectedExamType && (
                        <div className="border border-gray-200 rounded-lg p-4">
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between mb-4">
                                <div>
                                    <h3 className="text-lg font-semibold text-gray-800">Exam Schedule</h3>
                                    <p className="text-sm text-gray-500">Set the date for each subject before generating admit cards.</p>
                                </div>
                                <div className="flex items-center justify-between gap-3 sm:justify-end">
                                    <div className="text-left sm:text-right">
                                        <p className="text-sm font-medium text-slate-700">Schedule status</p>
                                        <p className={`text-sm ${scheduleSaved ? 'text-emerald-600' : scheduleComplete ? 'text-amber-600' : 'text-slate-500'}`}>
                                            {scheduleStatus}
                                        </p>
                                    </div>
                                    {scheduleSaved && (
                                        <button
                                            onClick={() => setDraft({ key: scheduleKey, dates: { ...savedDates } })}
                                            disabled={generating}
                                            className="px-3 py-1.5 text-sm font-medium text-purple-600 border border-purple-300 rounded-lg hover:bg-purple-50 transition-colors"
                                        >
                                            Edit
                                        </button>
                                    )}
                                </div>
                            </div>

                            {scheduleLoading ? (
                                <div className="flex items-center space-x-2 text-gray-500">
                                    <Loader2 size={16} className="motion-safe:animate-spin" />
                                    <span className="text-sm">Loading subjects...</span>
                                </div>
                            ) : subjectsQ.isError || scheduleQ.isError ? (
                                <div className="text-center py-8 text-gray-500">
                                    <p>Exam dates didn&apos;t load. It might be a temporary problem — try again in a moment.</p>
                                    <button onClick={() => (subjectsQ.isError ? subjectsQ.refetch() : scheduleQ.refetch())} className="mt-3 text-sm font-semibold text-purple-600 hover:underline">Try again</button>
                                </div>
                            ) : subjects.length === 0 ? (
                                <div className="text-center py-8 text-gray-500">
                                    No subjects found for this classroom. Add subjects from the class&apos;s settings on the Home page, then set exam dates.
                                </div>
                            ) : (
                                <>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        {orderedSubjects.map((subject) => (
                                            <div key={subject.id} className="flex flex-col gap-2 p-3 border border-gray-200 rounded-lg">
                                                <label htmlFor={`date-${subject.id}`} className="text-sm font-medium text-gray-800">
                                                    {subject.name}
                                                    {subject.teachers[0] && <span className="block text-xs font-normal text-gray-500">{subject.teachers.map((t) => t.fullName).join(", ")}</span>}
                                                </label>
                                                <input
                                                    id={`date-${subject.id}`}
                                                    type="date"
                                                    value={examScheduleDates[subject.id] ?? ''}
                                                    onChange={(e) => setDate(subject.id, e.target.value)}
                                                    disabled={datesLocked}
                                                    className={`w-full px-3 py-2 border border-gray-200 rounded-lg text-sm text-gray-700 focus:ring-2 focus:ring-purple-500 focus:border-purple-500 ${
                                                        datesLocked ? 'bg-gray-100 cursor-not-allowed' : ''
                                                    }`}
                                                />
                                            </div>
                                        ))}
                                    </div>

                                    <div className="mt-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                                        {!datesLocked ? (
                                            <>
                                                <button
                                                    onClick={handleSaveExamSchedule}
                                                    disabled={!scheduleComplete || isSavingSchedule}
                                                    className={`inline-flex items-center space-x-2 px-5 py-2.5 rounded-lg font-medium transition-all ${
                                                        scheduleComplete && !isSavingSchedule
                                                            ? 'bg-purple-600 text-white hover:bg-purple-700 shadow-md'
                                                            : 'bg-gray-200 text-gray-400 cursor-not-allowed'
                                                    }`}
                                                >
                                                    {isSavingSchedule ? <Loader2 size={18} className="motion-safe:animate-spin" /> : <CheckCircle size={18} />}
                                                    <span>{isSavingSchedule ? 'Saving Schedule...' : hasPersistedSchedule ? 'Update Exam Dates' : 'Save Exam Dates'}</span>
                                                </button>
                                                {isEditingSchedule && hasPersistedSchedule && (
                                                    <button
                                                        onClick={() => setDraft(null)}
                                                        disabled={isSavingSchedule}
                                                        className="px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                                                    >
                                                        Cancel
                                                    </button>
                                                )}
                                            </>
                                        ) : (
                                            <div className="flex items-center space-x-2 text-emerald-600">
                                                <CheckCircle size={16} />
                                                <span className="text-sm">Exam schedule saved</span>
                                            </div>
                                        )}
                                        <p className="text-sm text-gray-500" aria-live="polite">
                                            {datesLocked
                                                ? 'Click Edit to modify exam dates.'
                                                : scheduleComplete
                                                    ? 'All subjects have a date.'
                                                    : `${subjects.length - datesSet} subject${subjects.length - datesSet === 1 ? '' : 's'} still need${subjects.length - datesSet === 1 ? 's' : ''} a date. Every subject needs one before you can generate admit cards.`}
                                        </p>
                                    </div>
                                </>
                            )}
                        </div>
                    )}

                    {/* Release to students */}
                    {selectedClassroomId && selectedExamType && (
                        <ReleaseBox
                            key={scheduleKey}
                            release={release}
                            isError={releaseQ.isError}
                            onRetry={() => releaseQ.refetch()}
                            plannedReleaseAt={plannedReleaseAt}
                            saving={savingRelease}
                            disabled={busy}
                            onSave={saveRelease}
                        />
                    )}

                    {/* Student Selection */}
                    {selectedClassroomId && (
                        <div className="border border-gray-200 rounded-lg p-4">
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
                                <h3 className="text-lg font-semibold text-gray-800">
                                    Select Students
                                    {loadingStudents && <Loader2 size={16} className="inline ml-2 motion-safe:animate-spin" />}
                                </h3>
                                <button
                                    onClick={handleSelectAll}
                                    disabled={eligibleStudents.length === 0 || busy}
                                    className="text-sm font-medium text-purple-600 hover:text-purple-700 transition-colors disabled:opacity-50 self-start"
                                >
                                    {selectAll ? "Deselect All" : `Select All (Eligible Only, ${eligibleStudents.length})`}
                                </button>
                            </div>

                            {students.length > 0 && (
                                <div className="mb-4 space-y-3">
                                    <div className="flex items-center gap-3 rounded-lg border border-gray-200 px-3 py-2">
                                        <Search size={18} className="shrink-0 text-gray-400" />
                                        <input
                                            type="search"
                                            aria-label="Search students"
                                            placeholder="Search by name, admission or roll number..."
                                            value={search}
                                            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                                            className="border-none outline-none text-sm text-gray-700 placeholder-gray-400 w-full min-w-0"
                                        />
                                    </div>
                                    <FilterPills<Eligibility>
                                        label="Filter by exam eligibility"
                                        value={eligibility}
                                        onChange={(v) => { setEligibility(v); setPage(1); }}
                                        options={[
                                            { value: "all", label: "All", count: students.length },
                                            { value: "eligible", label: "Eligible", count: eligibleStudents.length },
                                            { value: "ineligible", label: "Not eligible", count: ineligibleCount },
                                        ]}
                                    />
                                </div>
                            )}

                            {blockedReason && students.length > 0 && (
                                <p className="mb-4 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2.5 text-sm text-amber-800 border border-amber-200">
                                    <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                                    {blockedReason}
                                </p>
                            )}

                            {studentsQ.isError ? (
                                <div className="text-center py-8 text-gray-500">
                                    <p>Students didn&apos;t load. It might be a temporary problem — try again in a moment.</p>
                                    <button onClick={() => studentsQ.refetch()} className="mt-3 text-sm font-semibold text-purple-600 hover:underline">Try again</button>
                                </div>
                            ) : students.length === 0 && !loadingStudents ? (
                                <div className="text-center py-8 text-gray-500">
                                    No students found in this class. Admit students from the class&apos;s page on the Home tab.
                                </div>
                            ) : filteredStudents.length === 0 && !loadingStudents ? (
                                <div className="text-center py-8 text-gray-500">
                                    <p>No students match.</p>
                                    <button onClick={() => { setSearch(""); setEligibility("all"); setPage(1); }} className="mt-3 text-sm font-semibold text-purple-600 hover:underline">Show all students</button>
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-3">
                                    {pageRows.map((student) => {
                                        const eligible = student.examEligibility === true;
                                        return (
                                        <div
                                            key={student.id}
                                            className={`p-3 border rounded-lg transition-all ${
                                                selectedStudentIds.includes(student.id)
                                                    ? 'border-purple-500 bg-purple-50'
                                                    : !eligible
                                                        ? 'border-red-200 bg-red-50 opacity-70'
                                                        : 'border-gray-200 hover:bg-purple-50 hover:border-purple-300'
                                            }`}
                                        >
                                            <label className="flex items-center space-x-3 cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    checked={selectedStudentIds.includes(student.id)}
                                                    onChange={() => handleStudentToggle(student.id)}
                                                    disabled={busy}
                                                    className="w-4 h-4 text-purple-600 border-gray-300 rounded focus:ring-purple-500"
                                                />
                                                <div className="flex-1 min-w-0">
                                                    <div className="flex items-center gap-2">
                                                        <p className="text-sm font-medium text-gray-800 truncate">{student.fullName}</p>
                                                        {!eligible && (
                                                            <span title="Not eligible for exam" className="shrink-0">
                                                                <AlertTriangle size={14} className="text-red-500" />
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="text-xs text-gray-500">{student.classRoll != null ? `Roll ${student.classRoll}, ` : ''}Adm: {student.admissionNo}</p>
                                                    {!eligible && (
                                                        <p className="text-xs text-red-500 mt-1">Not eligible</p>
                                                    )}
                                                </div>
                                            </label>
                                            {eligible ? (
                                            <div className="mt-2 flex flex-wrap gap-2 pl-7">
                                                <button
                                                    type="button"
                                                    onClick={() => setPreviewStudent(student)}
                                                    disabled={!canAct || busy}
                                                    aria-label={`Preview admit card for ${student.fullName}`}
                                                    className="inline-flex min-h-10 items-center gap-1 px-3 text-sm font-medium text-purple-600 border border-purple-300 rounded-lg hover:bg-purple-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                                >
                                                    <Eye size={14} />
                                                    Preview
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => downloadOne(student)}
                                                    disabled={!canAct || busy || downloadingId === student.id}
                                                    aria-label={`Download admit card for ${student.fullName}`}
                                                    className="inline-flex min-h-10 items-center gap-1 px-3 text-sm font-medium text-purple-600 border border-purple-300 rounded-lg hover:bg-purple-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                                >
                                                    {downloadingId === student.id ? <Loader2 size={14} className="motion-safe:animate-spin" /> : <Download size={14} />}
                                                    PDF
                                                </button>
                                            </div>
                                            ) : (
                                            <div className="mt-2 pl-7">
                                                <Link
                                                    href={`/principal/classroom/${selectedClassroomId}?student=${student.id}&tab=academic`}
                                                    className="inline-flex min-h-10 items-center rounded-lg border border-red-300 bg-white px-3 text-sm font-medium text-red-700 hover:bg-red-50 transition-colors"
                                                >
                                                    Review eligibility
                                                </Link>
                                            </div>
                                            )}
                                        </div>
                                        );
                                    })}
                                </div>
                            )}

                            <Pager total={filteredStudents.length} page={current} pageCount={pageCount} size={STUDENTS_PER_PAGE} onPage={setPage} noun="students" />

                            {selectedStudentIds.length > 0 && (
                                <div className="mt-4 flex items-center space-x-2 text-sm text-purple-600 bg-purple-50 p-3 rounded-lg" aria-live="polite">
                                    <CheckCircle size={16} />
                                    <span className="font-medium">
                                        {bulk ? `Downloading ${Math.min(bulk.done + 1, bulk.total)} of ${bulk.total}…` : `${selectedStudentIds.length} eligible student(s) selected`}
                                    </span>
                                </div>
                            )}

                            {ineligibleCount > 0 && (
                                <p className="mt-4 text-xs text-gray-500">
                                    Students who aren&apos;t eligible can&apos;t get an admit card. Use <strong>Review eligibility</strong> on a student to see their fee position and make them eligible once the payment conditions are met (the Accountant can do this too).
                                </p>
                            )}
                        </div>
                    )}

                    {/* Admit Card Preview (the same populated card the PDF is made from) */}
                    {canGenerate && selectedExamType && (
                        <div className="border border-purple-200 bg-purple-50 rounded-lg p-6">
                            <h3 className="text-lg font-semibold text-gray-800 mb-4">Admit Card Preview</h3>
                            <AdmitCardPreview
                                preview={admitCardPreview ?? null}
                                loading={loadingPreview}
                                error={previewError}
                            />
                            <p className="text-xs text-gray-500 text-center mt-3">
                                {selectedClassroom?.name} — {EXAM_TYPES.find(e => e.value === selectedExamType)?.label}
                            </p>
                        </div>
                    )}

                    {/* Action Buttons */}
                    <div className="flex items-center justify-end space-x-4 pt-4 border-t border-gray-200">
                        <button
                            disabled={!canGenerate || generating}
                            onClick={handleGenerateAdmitCards}
                            className={`flex items-center space-x-2 px-6 py-2.5 rounded-lg font-medium transition-all ${
                                canGenerate && !generating
                                    ? "bg-purple-600 text-white hover:bg-purple-700 shadow-md hover:shadow-lg"
                                    : "bg-gray-200 text-gray-400 cursor-not-allowed"
                            }`}
                        >
                            {generating ? <Loader2 size={18} className="motion-safe:animate-spin" /> : <FileText size={18} />}
                            <span>{bulk ? `Generating ${Math.min(bulk.done + 1, bulk.total)} of ${bulk.total}…` : generating ? "Generating..." : "Generate Admit Cards"}</span>
                        </button>
                    </div>
                </div>
            </div>

            {previewStudent && selectedExamType && (
                <PreviewDialog
                    student={previewStudent}
                    examType={selectedExamType}
                    classroomName={selectedClassroom?.name ?? ""}
                    downloading={downloadingId === previewStudent.id}
                    onDownload={() => downloadOne(previewStudent)}
                    onClose={() => setPreviewStudent(null)}
                />
            )}
        </div>
    );
}

// ─── Release to students ──────────────────────────────────────────────

function ReleaseBox({ release, isError, onRetry, plannedReleaseAt, saving, disabled, onSave }: {
    release: AdmitCardRelease | undefined;
    isError: boolean;
    onRetry: () => void;
    plannedReleaseAt: string | null;
    saving: boolean;
    disabled: boolean;
    onSave: (releaseAt: string | null) => void;
}) {
    const [time, setTime] = useState("");
    const [issue, setIssue] = useState<string | null>(null);

    const save = () => {
        const d = new Date(time);
        if (!time || Number.isNaN(d.getTime())) { setIssue("Choose a date and time first."); return; }
        if (d.getTime() <= Date.now()) { setIssue("That time has passed. Choose a later one, or release the cards now."); return; }
        onSave(d.toISOString());
        setTime("");
    };

    const n = release?.cardsIssued ?? 0;
    const cards = `${n} admit card${n === 1 ? "" : "s"}`;
    const waiting = release ? n - release.releasedCards : 0;
    const status = !release ? "" : n === 0
        ? plannedReleaseAt
            ? <>Cards you generate now will be released on <strong className="text-gray-800">{dateTimeText(plannedReleaseAt)}</strong>.</>
            : "No admit cards generated yet. Students see a card as soon as it is generated, unless you set a release time first."
        : waiting === 0
            ? <>{cards} generated. Students can see {n === 1 ? "it" : "all of them"}. Set a later time to hide {n === 1 ? "it" : "them"} until then.</>
            : release.mixed
                ? <>{cards} generated. Students can see {release.releasedCards}; the other {waiting} {waiting === 1 ? "is" : "are"} waiting for a later time. Set one time here to use it for every card.</>
                : <>{cards} generated. Students will see {n === 1 ? "it" : "them"} on <strong className="text-gray-800">{release.releaseAt ? dateTimeText(release.releaseAt) : "the chosen date"}</strong>. Cards you add before then are held until the same time.</>;

    return (
        <div className="border border-gray-200 rounded-lg p-4">
            <h3 className="text-lg font-semibold text-gray-800">Release to Students</h3>
            {isError ? (
                <p className="mt-1 text-sm text-gray-600">The release time didn&apos;t load. <button onClick={onRetry} className="min-h-10 font-semibold text-purple-600 hover:underline">Try again</button></p>
            ) : !release ? (
                <div className="mt-2 flex items-center space-x-2 text-gray-500"><Loader2 size={16} className="motion-safe:animate-spin" /><span className="text-sm">Loading release time...</span></div>
            ) : (
                <>
                    <p className="mt-1 text-sm text-gray-600" aria-live="polite">{status}</p>
                    <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
                        <label className="block text-sm font-medium text-gray-700">
                            {waiting > 0 || plannedReleaseAt ? "New release date and time" : "Release date and time"}
                            <input
                                type="datetime-local"
                                min={toLocalInput(new Date())}
                                value={time}
                                onChange={(e) => { setTime(e.target.value); setIssue(null); }}
                                disabled={saving || disabled}
                                aria-invalid={!!issue}
                                className="mt-1 block min-h-10 w-full rounded-lg border border-gray-200 px-3 text-sm text-gray-700 focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500 sm:w-64"
                            />
                        </label>
                        <button
                            onClick={save}
                            disabled={saving || disabled || !time}
                            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-purple-600 px-5 text-sm font-medium text-white transition-colors hover:bg-purple-700 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-500"
                        >
                            {saving && <Loader2 size={16} className="motion-safe:animate-spin" />}
                            Set release time
                        </button>
                        {(waiting > 0 || plannedReleaseAt) && (
                            <button
                                onClick={() => onSave(null)}
                                disabled={saving || disabled}
                                className="min-h-10 rounded-lg border border-purple-300 px-5 text-sm font-medium text-purple-600 transition-colors hover:bg-purple-50 disabled:opacity-50"
                            >
                                {n === 0 ? "Clear release time" : "Release now"}
                            </button>
                        )}
                    </div>
                    {issue && <p role="alert" className="mt-2 text-sm text-red-600">{issue}</p>}
                </>
            )}
        </div>
    );
}

// ─── Per-student preview ───────────────────────────────────────────────

function PreviewDialog({
    student,
    examType,
    classroomName,
    downloading,
    onDownload,
    onClose,
}: {
    student: ClassroomStudent;
    examType: ExamType;
    classroomName: string;
    downloading: boolean;
    onDownload: () => void;
    onClose: () => void;
}) {
    const previewQ = useGetStudentAdmitCardPreviewQuery({ studentId: student.id, examType });
    return (
        <ModalShell label={`Admit card for ${student.fullName}`} onClose={onClose}>
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-3xl max-h-[90dvh] overflow-hidden flex flex-col">
                <div className="bg-purple-600 text-white p-4 sm:p-6 flex items-center justify-between gap-3 shrink-0">
                    <div className="min-w-0">
                        <h2 className="text-2xl font-bold truncate">Admit card for {student.fullName}</h2>
                        <p className="text-purple-100 text-sm mt-1">{EXAM_TYPES.find((e) => e.value === examType)?.label} — {classroomName}</p>
                    </div>
                    <button onClick={onClose} aria-label="Close" className="text-white hover:bg-white/20 p-2 rounded-lg transition">
                        <X size={24} />
                    </button>
                </div>
                <div className="flex-1 min-h-0 overflow-y-auto bg-gray-50 p-6">
                    <AdmitCardPreview preview={previewQ.data ?? null} loading={previewQ.isFetching} error={previewQ.isError} />
                </div>
                <div className="border-t border-gray-200 p-6 bg-gray-50 flex justify-end gap-3 shrink-0">
                    <button onClick={onClose} className="px-6 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors font-medium">
                        Close
                    </button>
                    <button
                        onClick={onDownload}
                        disabled={downloading}
                        className="inline-flex items-center space-x-2 px-6 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 transition-colors font-medium shadow-md"
                    >
                        {downloading ? <Loader2 size={18} className="motion-safe:animate-spin" /> : <Download size={18} />}
                        <span>Download PDF</span>
                    </button>
                </div>
            </div>
        </ModalShell>
    );
}

// ─── Admit Card Preview ────────────────────────────────────────────────
// The principal portal renders only the populated reference SVG the server
// sends for the first selected student.
function AdmitCardPreview({
    preview,
    loading,
    error,
}: {
    preview: AdmitCardPreviewData | null;
    loading: boolean;
    error: boolean;
}) {
    if (loading) return <div className="py-16 text-center text-slate-500">Generating SVG preview…</div>;
    if (error) return <div className="py-16 text-center text-slate-500">The preview didn&apos;t load. Check that the exam dates are saved, then select the student again.</div>;
    if (!preview?.svg) return <div className="py-16 text-center text-slate-500">No preview is available for this student. You can still download the PDF.</div>;
    return <div role="img" aria-label={`Admit card preview for ${preview.studentName}`} className="mx-auto max-w-2xl overflow-auto rounded-lg bg-white p-3 shadow-lg [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: preview.svg }} />;
}
