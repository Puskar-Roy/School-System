"use client";

import { useState } from "react";
import { BookOpen, Users, ArrowRight, Settings, X, Save, Plus, Edit2, Trash2, Search, Check } from "lucide-react";
import Link from "next/link";
import toast from 'react-hot-toast';
import {
    useGetAllClassroomsQuery,
    useGetAllStudentsQuery,
    useGetAllTeachersQuery,
    useGetSubjectsByClassroomQuery,
    useAssignClassTeacherMutation,
    useAddSubjectWithTeacherMutation,
    useUpdateSubjectMutation,
    useDeleteSubjectMutation,
    useCreateClassroomMutation,
    useDeleteClassroomMutation,
    useGetPrincipalProfileQuery,
    useUpdateMarksEntrySettingMutation,
    useGetPrincipalSchoolSettingsQuery,
    useUpdatePrincipalSchoolSettingsMutation,
    ClassroomSummary,
    SubjectSummary,
    TeacherSummary,
} from "@/redux/api/principalApi";
import { Tooltip } from "@/components/ui/tooltip";
import { apiErrorMessage } from "@/lib/apiError";
import ModalShell from "@/components/principal/ModalShell";
import { FilterPills, StatCard, bySchoolOrder, gradeRank } from "@/components/principal/helpers";
import { firstNameOf } from "@/lib/names";

// The school's known grades. The create form offers exactly these, so a typo
// can't invent a grade that falls outside the level groups below.
const GRADES = ["Nursery", "LKG", "UKG", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"] as const;

const LEVELS = ["Pre-Primary", "Primary", "Middle School", "High School", "Senior Secondary", "Other"] as const;

function getLevel(grade: string): (typeof LEVELS)[number] {
    const g = grade.trim().toLowerCase();
    if (/^(nursery|pre|kg|lkg|ukg)/.test(g)) return "Pre-Primary";
    const num = parseInt(g.match(/\d+/)?.[0] ?? "", 10);
    if (Number.isNaN(num)) return "Other";
    if (num <= 5) return "Primary";
    if (num <= 8) return "Middle School";
    if (num <= 10) return "High School";
    return "Senior Secondary";
}

function getCapacityColor(current: number, capacity: number) {
    const pct = capacity > 0 ? (current / capacity) * 100 : 0;
    if (pct >= 95) return "bg-red-100 text-red-700 border-red-200";
    if (pct >= 80) return "bg-yellow-100 text-yellow-700 border-yellow-200";
    return "bg-green-100 text-green-700 border-green-200";
}

const gradeKey = (grade: string) => grade.trim().toUpperCase().replace(/^(GRADE|CLASS)\s*/, "").replace(/^KG$/, "LKG");
const gradeTitle = (grade: string) => (/^\d+$/.test(grade.trim()) ? `Class ${grade.trim()}` : grade.trim());

/** Primary covers pre-primary to Class 5; the API still stores a class type, so it follows the grade. */
const classTypeFor = (grade: string): "PRIMARY" | "SECONDARY" => (gradeRank(grade) <= 5 ? "PRIMARY" : "SECONDARY");

type Level = (typeof LEVELS)[number];
type LevelFilter = "all" | Level;


/** Seats meter: colour only changes for real warnings, and a word always goes with it. */
function seatStatus(enrolled: number, capacity: number) {
    const pct = capacity > 0 ? (enrolled / capacity) * 100 : 0;
    if (pct >= 100) return { word: "Full", bar: "bg-red-500", text: "text-red-700" };
    if (pct >= 95) return { word: "Almost full", bar: "bg-red-500", text: "text-red-700" };
    if (pct >= 80) return { word: "Filling up", bar: "bg-yellow-500", text: "text-yellow-700" };
    return null;
}

const teacherLabel = (t: { fullName: string; employeeId?: string | null }) => (t.employeeId ? `${t.fullName} (${t.employeeId})` : t.fullName);

const MARKS_EXAMS = [
    { examType: "HALF_YEARLY", label: "Half Yearly Examination", short: "Half-yearly", key: "halfYearlyMarksEntryEnabled" },
    { examType: "FINAL", label: "Final Examination", short: "Final", key: "finalMarksEntryEnabled" },
] as const;

export default function PrincipalHomePage() {
    const { data: classrooms = [], isLoading, isError, refetch } = useGetAllClassroomsQuery();
    const { data: students } = useGetAllStudentsQuery();
    const { data: allTeachers = [], isLoading: loadingTeachers } = useGetAllTeachersQuery();
    const { data: principalProfile, isLoading: loadingProfile } = useGetPrincipalProfileQuery();
    const [updateMarksEntrySetting, { isLoading: updatingMarksSetting }] = useUpdateMarksEntrySettingMutation();
    const [createClassroom] = useCreateClassroomMutation();
    const [deleteClassroom] = useDeleteClassroomMutation();

    const [settingsClassroomId, setSettingsClassroomId] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [classroomToDelete, setClassroomToDelete] = useState<ClassroomSummary | null>(null);
    const [level, setLevel] = useState<LevelFilter>("all");
    const [query, setQuery] = useState("");
    const [onlyUnassigned, setOnlyUnassigned] = useState(false);
    const [newClassroom, setNewClassroom] = useState({ grade: '', section: '', description: '', capacity: '40' });

    // Derive actual student count per classroom. Until the students list arrives, fall back to the classroom's own total.
    const studentCountMap: Record<string, number> = {};
    for (const s of students ?? []) {
        studentCountMap[s.classroomId] = (studentCountMap[s.classroomId] ?? 0) + 1;
    }
    const enrolledIn = (c: ClassroomSummary) => (students ? studentCountMap[c.id] ?? 0 : c.total ?? 0);

    const totalStudents = students ? students.length : classrooms.reduce((sum, c) => sum + (c.total ?? 0), 0);
    const totalSeats = classrooms.reduce((sum, c) => sum + (c.capacity ?? 0), 0);
    const activeTeachers = allTeachers.filter((t) => t.isActive).length;
    const unassigned = classrooms.filter((c) => !c.classTeacher);

    // Search, "No class teacher" and level filters, then grouping by level.
    const q = query.trim().toLowerCase();
    const matches = classrooms
        .filter((c) => !onlyUnassigned || !c.classTeacher)
        .filter((c) => !q || c.name.toLowerCase().includes(q) || c.classTeacher?.fullName.toLowerCase().includes(q))
        .sort(bySchoolOrder);
    const levelCounts = new Map<Level, number>();
    for (const c of matches) levelCounts.set(getLevel(c.grade), (levelCounts.get(getLevel(c.grade)) ?? 0) + 1);
    const levelOptions: { value: LevelFilter; label: string; count?: number }[] = [
        { value: "all", label: "All levels", count: matches.length },
        ...LEVELS.filter((l) => levelCounts.has(l) || l === level).map((l) => ({ value: l as LevelFilter, label: l, count: levelCounts.get(l) ?? 0 })),
    ];
    const changeFilter = (fn: () => void) => {
        fn();
    };
    const shown = level === "all" ? matches : matches.filter((c) => getLevel(c.grade) === level);
    // Grouped by grade, in school order, so Class 1 sections always come before Class 2 and later grades.
    const gradeGroups: { key: string; title: string; rows: ClassroomSummary[] }[] = [];
    for (const c of shown) {
        const key = gradeKey(c.grade);
        const last = gradeGroups[gradeGroups.length - 1];
        if (last?.key === key) last.rows.push(c);
        else gradeGroups.push({ key, title: gradeTitle(c.grade), rows: [c] });
    }
    const firstName = firstNameOf(principalProfile?.fullName);

    const settingsClassroom = classrooms.find((c) => c.id === settingsClassroomId) ?? null;

    const handleToggleMarksEntry = async (exam: (typeof MARKS_EXAMS)[number], enabled: boolean) => {
        try {
            await updateMarksEntrySetting({ examType: exam.examType, enabled }).unwrap();
            toast.success(`${exam.short} marks entry ${enabled ? "opened" : "closed"}.`);
        } catch (err) {
            toast.error(apiErrorMessage(err, `${exam.short} marks entry wasn't changed. Check your connection and try again.`));
        }
    };

    const confirmDeleteClassroom = async () => {
        if (!classroomToDelete) return;
        setSaving(true);
        try { await deleteClassroom(classroomToDelete.id).unwrap(); toast.success('Classroom deleted successfully'); setClassroomToDelete(null); }
        catch (err) { toast.error(apiErrorMessage(err, "Classroom not deleted. Move its students to another class first, then try again.")); }
        finally { setSaving(false); }
    };

    // The name is built from grade and section ("Class 7 - Section E"), with an optional description in brackets.
    const newSection = newClassroom.section.trim().toUpperCase();
    const newDescription = newClassroom.description.trim();
    const generatedName = newClassroom.grade && newSection ? `${gradeTitle(newClassroom.grade)} - Section ${newSection}${newDescription ? ` (${newDescription})` : ""}` : "";
    const duplicate = newClassroom.grade && newSection
        ? classrooms.find((c) => gradeKey(c.grade) === gradeKey(newClassroom.grade) && c.section.trim().toUpperCase() === newSection)
        : undefined;
    const sectionIssue = newSection && !/^[A-Z0-9]{1,3}$/.test(newSection) ? "Use a section of 1 to 3 letters or numbers, like A or E." : null;

    const closeCreate = () => {
        setShowCreateModal(false);
        setNewClassroom({ grade: '', section: '', description: '', capacity: '40' });
    };

    const handleCreateClassroom = async (e: React.FormEvent) => {
        e.preventDefault();
        const capacity = Number(newClassroom.capacity);
        if (!generatedName || duplicate || sectionIssue) return;
        if (!Number.isInteger(capacity) || capacity < 1) {
            toast.error("Capacity has to be a whole number above 0.");
            return;
        }
        setSaving(true);
        try {
            await createClassroom({ name: generatedName, grade: newClassroom.grade, section: newSection, capacity, classType: classTypeFor(newClassroom.grade) }).unwrap();
            toast.success(`${generatedName} created.`);
            closeCreate();
        }
        catch (err) { toast.error(apiErrorMessage(err, "Classroom not created. Check your connection and try again.")); }
        finally { setSaving(false); }
    };

    return (
        <div className="space-y-8">
            <div className="flex flex-wrap justify-between items-center gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-gray-800">All Classrooms</h1>
                    <p className="text-gray-500 mt-1">{firstName ? `Welcome back, ${firstName}. ` : ""}Overview of all classes and sections</p>
                </div>
                <div className="flex items-center gap-3"><button onClick={() => setShowCreateModal(true)} className="inline-flex items-center gap-2 rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-purple-700"><Plus size={17} /> Create Classroom</button><div className="hidden sm:block bg-white px-4 py-2 rounded-lg shadow-sm border border-gray-200 text-sm text-gray-600 font-medium">
                    {new Date().toLocaleDateString("en-US", {
                        weekday: "long",
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                    })}
                </div></div>
            </div>

            <section className="rounded-2xl border border-indigo-100 bg-indigo-50/70 p-5"><h2 className="font-bold text-slate-900">Exam marks entry permissions</h2><p className="mt-1 text-sm text-slate-600">Choose which examination teachers are allowed to enter marks for.</p><div className="mt-4 grid gap-3 sm:grid-cols-2">{MARKS_EXAMS.map((exam) => { const enabled = Boolean(principalProfile?.[exam.key]); return <div key={exam.examType} className="flex items-center justify-between gap-3 rounded-xl bg-white p-4 ring-1 ring-indigo-100"><span className="font-semibold text-slate-800">{exam.label}</span><button type="button" role="switch" aria-checked={enabled} disabled={loadingProfile || updatingMarksSetting} onClick={() => handleToggleMarksEntry(exam, !enabled)} className={`relative h-8 w-14 shrink-0 rounded-full transition ${enabled ? 'bg-indigo-600' : 'bg-slate-300'} disabled:opacity-50`} aria-label={`Toggle ${exam.label}`}><span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition ${enabled ? 'left-7' : 'left-1'}`} /></button></div> })}</div>
            </section>

            <AttendanceWindowSetting />

            {/* ─── School at a glance ─────────────────────────────────────────── */}
            <section aria-label="School at a glance" className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-6">
                <StatCard label="Classrooms" value={isLoading ? "…" : classrooms.length.toLocaleString("en-IN")} note="Sections across the school" />
                <StatCard
                    label="Students enrolled"
                    value={isLoading ? "…" : totalStudents.toLocaleString("en-IN")}
                    note={totalSeats > 0 ? `of ${totalSeats.toLocaleString("en-IN")} seats` : undefined}
                />
                <StatCard label="Active teachers" value={loadingTeachers ? "…" : activeTeachers.toLocaleString("en-IN")} note="Currently teaching" />
                <StatCard
                    label="Without a class teacher"
                    value={isLoading ? "…" : unassigned.length === 0 ? "None" : unassigned.length.toLocaleString("en-IN")}
                    tone={unassigned.length === 0 ? "text-green-600" : "text-red-600"}
                    note={unassigned.length === 0 ? "Every class has one" : "Classes still to assign"}
                    action={unassigned.length > 0 ? <button type="button" onClick={() => changeFilter(() => setOnlyUnassigned(true))} className="text-xs font-semibold text-purple-600 hover:underline">Show them</button> : undefined}
                />
            </section>

            {/* ─── Search and filters ─────────────────────────────────────────── */}
            <div className="bg-white rounded-xl shadow-sm border">
                <div className="p-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-1 items-center space-x-3">
                        <Search size={20} className="shrink-0 text-gray-400" />
                        <input
                            type="text"
                            aria-label="Search classrooms"
                            placeholder="Search by class or class teacher..."
                            value={query}
                            onChange={(e) => changeFilter(() => setQuery(e.target.value))}
                            className="border-none outline-none text-gray-700 placeholder-gray-400 w-full min-w-0 sm:max-w-md"
                        />
                    </div>
                    <div className="flex items-center space-x-2">
                        {(q || onlyUnassigned || level !== "all") && (
                            <button
                                onClick={() => changeFilter(() => { setQuery(""); setLevel("all"); setOnlyUnassigned(false); })}
                                className="text-sm text-gray-600 hover:text-purple-600 font-medium flex items-center space-x-1"
                            >
                                <X size={16} />
                                <span>Clear Filters</span>
                            </button>
                        )}
                        <button
                            type="button"
                            aria-pressed={onlyUnassigned}
                            onClick={() => changeFilter(() => setOnlyUnassigned(!onlyUnassigned))}
                            className={`flex items-center space-x-2 px-3 py-2 rounded-lg font-medium transition ${onlyUnassigned ? 'bg-purple-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                        >
                            {onlyUnassigned && <Check size={16} />}
                            <span>No class teacher</span>
                            <span className={`text-xs ${onlyUnassigned ? 'text-purple-100' : 'text-gray-500'}`}>{unassigned.length}</span>
                        </button>
                    </div>
                </div>
                <div className="p-4">
                    <FilterPills label="Filter by level" value={level} options={levelOptions} onChange={(v) => changeFilter(() => setLevel(v))} />
                </div>
            </div>

            {isLoading ? (
                <div className="flex justify-center py-20">
                    <div className="w-10 h-10 border-4 border-purple-500 border-t-transparent rounded-full motion-safe:animate-spin" />
                </div>
            ) : isError ? (
                <div className="text-center py-20 text-gray-500">
                    <BookOpen size={48} className="mx-auto mb-3 text-gray-300" />
                    <p className="font-medium">Classrooms couldn&apos;t be loaded.</p>
                    <p className="mt-1 text-sm">It might be a temporary problem — try again in a moment.</p>
                    <button onClick={() => refetch()} className="mt-4 rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700 transition-colors">Try again</button>
                </div>
            ) : classrooms.length === 0 ? (
                <div className="text-center py-20 text-gray-500">
                    <BookOpen size={48} className="mx-auto mb-3 text-gray-300" />
                    <p className="font-medium">No classrooms yet. Create the first classroom to get started.</p>
                    <button onClick={() => setShowCreateModal(true)} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700 transition-colors"><Plus size={17} /> Create Classroom</button>
                </div>
            ) : shown.length === 0 ? (
                <div className="text-center py-20 text-gray-500">
                    <Search size={48} className="mx-auto mb-3 text-gray-300" />
                    <p className="font-medium">No classrooms match.</p>
                    <p className="mt-1 text-sm">Try another search or level, or clear the filters.</p>
                    <button onClick={() => changeFilter(() => { setQuery(""); setLevel("all"); setOnlyUnassigned(false); })} className="mt-4 min-h-10 rounded-lg bg-gray-100 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-200 transition-colors">Clear filters</button>
                </div>
            ) : (
                <div className="space-y-8">
                    {gradeGroups.length > 1 && (
                        <nav aria-label="Jump to a grade" className="flex flex-wrap items-center gap-2 text-sm">
                            <span className="text-gray-500">Jump to:</span>
                            {gradeGroups.map((g) => (
                                <a key={g.key} href={`#grade-${g.key}`} className="inline-flex min-h-10 items-center rounded-lg bg-white px-3 font-medium text-purple-600 shadow-sm border border-gray-200 hover:bg-purple-50 sm:min-h-0 sm:py-1.5">
                                    {g.title.replace(/^Class /, "")}
                                </a>
                            ))}
                        </nav>
                    )}
                    {/* One continuous list in school order: Nursery, LKG, UKG, then Class 1 to 12, sections A, B, C… */}
                    <ClassroomGrid
                        rows={shown}
                        anchors={new Map(gradeGroups.map((g) => [g.rows[0].id, `grade-${g.key}`]))}
                        enrolledIn={enrolledIn}
                        onSettings={(c) => setSettingsClassroomId(c.id)}
                        onDelete={setClassroomToDelete}
                    />
                </div>
            )}

            {/* ─── Settings Modal ─────────────────────────────────────────── */}
            {settingsClassroom && (
                <ClassroomSettingsModal
                    key={settingsClassroom.id}
                    classroom={settingsClassroom}
                    teachers={allTeachers}
                    onClose={() => setSettingsClassroomId(null)}
                />
            )}

            {showCreateModal && (
                <ModalShell label="Create classroom" onClose={closeCreate} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
                    <form onSubmit={handleCreateClassroom} className="flex w-full max-w-md max-h-[90dvh] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
                        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 p-6 pb-4">
                            <div>
                                <h3 className="text-xl font-bold text-slate-900">Create classroom</h3>
                                <p className="text-sm text-slate-500">Add a new class section.</p>
                            </div>
                            <button type="button" aria-label="Close" onClick={closeCreate} className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-slate-100"><X className="text-slate-400" /></button>
                        </div>
                        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-6">
                            <div className="grid grid-cols-2 gap-3">
                                <label className="block text-sm font-semibold text-slate-700">Grade
                                    <select required value={newClassroom.grade} onChange={e => setNewClassroom(v => ({ ...v, grade: e.target.value }))} className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 px-3 py-2 font-normal text-slate-900 outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-100">
                                        <option value="">Choose a grade</option>
                                        {GRADES.map(g => <option key={g} value={g}>{gradeTitle(g)}</option>)}
                                    </select>
                                </label>
                                <label className="block text-sm font-semibold text-slate-700">Section
                                    <input required type="text" value={newClassroom.section} onChange={e => setNewClassroom(v => ({ ...v, section: e.target.value }))} placeholder="e.g. E" maxLength={3} aria-invalid={!!(duplicate || sectionIssue)} aria-describedby="create-classroom-name" className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 px-3 py-2 font-normal uppercase placeholder:normal-case outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-100" />
                                </label>
                            </div>
                            <label className="block text-sm font-semibold text-slate-700">Description <span className="font-normal text-slate-500">(optional)</span>
                                <input type="text" value={newClassroom.description} onChange={e => setNewClassroom(v => ({ ...v, description: e.target.value }))} placeholder="e.g. Science Section" maxLength={40} className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 px-3 py-2 font-normal outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-100" />
                            </label>
                            <div id="create-classroom-name" aria-live="polite" className={`rounded-lg px-3 py-2 text-sm ${duplicate || sectionIssue ? "bg-red-50 text-red-700" : "bg-slate-50 text-slate-600"}`}>
                                {duplicate
                                    ? <>{duplicate.name} already exists. Choose another section.</>
                                    : sectionIssue
                                        ? sectionIssue
                                        : generatedName
                                            ? <>Classroom name: <strong className="text-slate-900">{generatedName}</strong></>
                                            : "The name is made from the grade and section, for example Class 7 - Section E."}
                            </div>
                            <label className="block text-sm font-semibold text-slate-700">Capacity
                                <input required type="number" inputMode="numeric" min={1} step={1} value={newClassroom.capacity} onChange={e => setNewClassroom(v => ({ ...v, capacity: e.target.value }))} placeholder="40" className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 px-3 py-2 font-normal outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-100" />
                            </label>
                        </div>
                        <div className="shrink-0 border-t border-slate-100 p-6 pt-4">
                            <button disabled={saving || !generatedName || !!duplicate || !!sectionIssue} className="min-h-10 w-full rounded-lg bg-purple-600 py-2.5 font-semibold text-white hover:bg-purple-700 disabled:opacity-50">{saving ? 'Creating...' : 'Create Classroom'}</button>
                        </div>
                    </form>
                </ModalShell>
            )}

            {classroomToDelete && <ModalShell role="alertdialog" label="Delete classroom" onClose={() => setClassroomToDelete(null)} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"><div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"><div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-100"><Trash2 className="text-red-600" /></div><h3 className="text-center text-xl font-bold text-slate-900">Delete classroom?</h3><p className="mt-2 text-center text-slate-600">Are you sure you want to delete <strong>{classroomToDelete.name}</strong>? Its subjects and exam schedules are removed too. This action cannot be undone.</p>{enrolledIn(classroomToDelete) > 0 && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-center text-sm text-amber-800">{enrolledIn(classroomToDelete)} {enrolledIn(classroomToDelete) === 1 ? "student is" : "students are"} still in this class. Promote or move them first.</p>}<div className="mt-6 flex gap-3"><button onClick={() => setClassroomToDelete(null)} className="flex-1 rounded-lg bg-slate-100 py-2.5 font-semibold text-slate-700 hover:bg-slate-200">Cancel</button><button onClick={confirmDeleteClassroom} disabled={saving} className="flex-1 rounded-lg bg-red-600 py-2.5 font-semibold text-white hover:bg-red-700 disabled:opacity-50">{saving ? 'Deleting...' : 'Yes, delete'}</button></div></div></ModalShell>}

        </div>
    );
}

// ─── How long a class teacher can correct a saved register ─────────────────

const WINDOW_CHOICES = [0.5, 1, 2, 4, 8, 24];
const windowLabel = (h: number) => (h < 1 ? `${Math.round(h * 60)} minutes` : `${h} ${h === 1 ? "hour" : "hours"}`);

function AttendanceWindowSetting() {
    const { data, isError, refetch } = useGetPrincipalSchoolSettingsQuery();
    const [updateSettings, { isLoading: saving }] = useUpdatePrincipalSchoolSettingsMutation();
    const hours = data?.attendanceEditWindowHours;
    const choices = hours === undefined || WINDOW_CHOICES.includes(hours) ? WINDOW_CHOICES : [...WINDOW_CHOICES, hours].sort((a, b) => a - b);

    const change = async (value: number) => {
        try {
            await updateSettings({ attendanceEditWindowHours: value }).unwrap();
            toast.success(`Class teachers can now correct attendance for ${windowLabel(value)} after marking it.`);
        } catch (err) {
            toast.error(apiErrorMessage(err, "The time limit wasn't changed. Check your connection and try again."));
        }
    };

    return (
        <section className="flex flex-col gap-4 rounded-2xl border border-indigo-100 bg-indigo-50/70 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
                <h2 className="font-bold text-slate-900">Attendance corrections</h2>
                <p className="mt-1 text-sm text-slate-600">How long a class teacher can change a register after marking it.</p>
            </div>
            {isError ? (
                <p className="text-sm text-slate-600">This setting didn&apos;t load. <button onClick={() => refetch()} className="min-h-10 font-semibold text-indigo-700 hover:underline">Try again</button></p>
            ) : (
                <select
                    aria-label="Time allowed for attendance corrections"
                    value={hours ?? ""}
                    disabled={hours === undefined || saving}
                    onChange={(e) => change(Number(e.target.value))}
                    className="min-h-10 w-full rounded-lg border border-indigo-100 bg-white px-3 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-400 disabled:opacity-60 sm:w-40"
                >
                    {hours === undefined && <option value="">Loading…</option>}
                    {choices.map((h) => <option key={h} value={h}>{windowLabel(h)}</option>)}
                </select>
            )}
        </section>
    );
}

// ─── Classroom cards ───────────────────────────────────────────────────────

function ClassroomGrid({ rows, anchors, enrolledIn, onSettings, onDelete }: { rows: ClassroomSummary[]; anchors?: Map<string, string>; enrolledIn: (c: ClassroomSummary) => number; onSettings: (c: ClassroomSummary) => void; onDelete: (c: ClassroomSummary) => void }) {
    return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {rows.map((cls) => {
                const enrolled = enrolledIn(cls);
                const seats = seatStatus(enrolled, cls.capacity);
                const pct = cls.capacity > 0 ? Math.min(100, (enrolled / cls.capacity) * 100) : 0;
                return (
                    <div key={cls.id} id={anchors?.get(cls.id)} className="block group scroll-mt-4">
                        <div className="bg-white rounded-xl shadow-md overflow-hidden border-t-4 border-purple-600 transition-all duration-300 hover:shadow-xl hover:-translate-y-1 h-full flex flex-col">
                            <div className="p-5 flex-1">
                                <div className="flex justify-between items-start mb-4">
                                    <Link href={`/principal/classroom/${cls.id}`} aria-label={`Open ${cls.name}`} className="flex-1">
                                        <div className="p-3 rounded-lg bg-purple-50 text-purple-600 group-hover:bg-purple-600 group-hover:text-white transition-colors duration-300 inline-flex">
                                            <BookOpen size={24} />
                                        </div>
                                    </Link>
                                    <div className="flex items-center space-x-2">
                                        <Tooltip className="z-50" content="Classroom Settings" side="top">
                                        <button
                                            onClick={() => onSettings(cls)}
                                            aria-label={`Settings for ${cls.name}`}
                                            className="flex h-10 w-10 items-center justify-center rounded-lg bg-gray-100 text-gray-600 hover:bg-purple-100 hover:text-purple-600 transition-colors"
                                        >
                                            <Settings size={16} />
                                        </button>
                                        </Tooltip>
                                        <Tooltip className="z-50" content="Delete Classroom" side="top"><button onClick={() => onDelete(cls)} aria-label={`Delete ${cls.name}`} className="flex h-10 w-10 items-center justify-center rounded-lg bg-red-50 text-red-600 hover:bg-red-100 transition-colors"><Trash2 size={16} /></button></Tooltip>
                                    </div>
                                </div>

                                <Link href={`/principal/classroom/${cls.id}`} className="block flex-1">
                                    <h3 className="text-xl font-bold text-gray-800 mb-1">{cls.name}</h3>
                                    <p className="text-purple-600 font-medium text-sm mb-4">{getLevel(cls.grade)}</p>

                                    <div className="space-y-3 pt-4 border-t border-gray-100">
                                        <div>
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center text-gray-600 text-sm">
                                                    <Users size={16} className="mr-2 text-gray-400" />
                                                    <span>{enrolled} Students</span>
                                                </div>
                                                <span className={`px-2 py-0.5 rounded-full text-xs font-semibold border ${getCapacityColor(enrolled, cls.capacity)}`}>
                                                    {enrolled}/{cls.capacity}
                                                </span>
                                            </div>
                                            <div
                                                role="meter"
                                                aria-label="Seats filled"
                                                aria-valuemin={0}
                                                aria-valuemax={cls.capacity}
                                                aria-valuenow={Math.min(enrolled, cls.capacity)}
                                                aria-valuetext={`${enrolled} of ${cls.capacity} seats filled`}
                                                className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-100"
                                            >
                                                <div className={`h-full rounded-full ${seats?.bar ?? "bg-green-500"}`} style={{ width: `${pct}%` }} />
                                            </div>
                                            {seats && <p className={`mt-1 text-xs font-semibold ${seats.text}`}>{seats.word}</p>}
                                        </div>
                                        <div className="text-gray-600 text-sm">
                                            <span className="font-semibold">Class Teacher:</span>
                                            <br />
                                            <span className="text-gray-500">
                                                {cls.classTeacher?.fullName ?? "—"}
                                            </span>
                                        </div>
                                    </div>
                                </Link>
                            </div>

                            <Link href={`/principal/classroom/${cls.id}`} className="bg-gray-50 px-5 py-2.5 min-h-10 border-t border-gray-100 flex justify-end items-center">
                                <span className="text-purple-600 text-sm font-semibold flex items-center group-hover:translate-x-1 transition-transform">
                                    View Details <ArrowRight size={16} className="ml-1" />
                                </span>
                            </Link>
                        </div>
                    </div>
                );
            })}
        </div>
    );
}

// ─── Classroom settings: class teacher and subjects ────────────────────────

function ClassroomSettingsModal({ classroom, teachers, onClose }: { classroom: ClassroomSummary; teachers: TeacherSummary[]; onClose: () => void }) {
    const { data: classroomSubjects = [], isError: subjectsError, refetch: refetchSubjects } = useGetSubjectsByClassroomQuery(classroom.id);
    const [assignClassTeacher] = useAssignClassTeacherMutation();
    const [addSubjectWithTeacher] = useAddSubjectWithTeacherMutation();
    const [updateSubject] = useUpdateSubjectMutation();
    const [deleteSubject] = useDeleteSubjectMutation();

    const [editedClassTeacherId, setEditedClassTeacherId] = useState<string>(classroom.classTeacher?.id ?? "");
    const [newSubjectName, setNewSubjectName] = useState("");
    const [newSubjectTeacherId, setNewSubjectTeacherId] = useState<string>("");
    const [saving, setSaving] = useState(false);
    const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
    const [editingSubjectName, setEditingSubjectName] = useState<string>("");
    const [editingSubjectTeacherId, setEditingSubjectTeacherId] = useState<string>("");
    const [subjectToDelete, setSubjectToDelete] = useState<{ id: string; name: string } | null>(null);

    // One teacher can teach several subjects in a class (a primary class teacher often teaches most of them),
    // so every active teacher is offered. A deactivated teacher stays selectable only on the subject they already teach.
    const availableTeachers = teachers.filter((t) => t.isActive).sort((a, b) => a.fullName.localeCompare(b.fullName, "en-IN"));
    const teachersForEdit = (subject: SubjectSummary) => availableTeachers.concat(teachers.filter((t) => !t.isActive && subject.teachers.some((st) => st.id === t.id)));

    const unchangedTeacher = editedClassTeacherId === (classroom.classTeacher?.id ?? "");

    const handleSaveClassTeacher = async () => {
        if (!editedClassTeacherId) return;
        setSaving(true);
        try {
            await assignClassTeacher({
                teacherId: editedClassTeacherId,
                classroomId: classroom.id,
            }).unwrap();
            const name = availableTeachers.find((t) => t.id === editedClassTeacherId)?.fullName;
            toast.success(name ? `${name} assigned as class teacher.` : "Class teacher assigned.");
            // Refetch is handled automatically by invalidatesTags
        } catch (err) {
            toast.error(apiErrorMessage(err, "Class teacher not assigned. Check your connection and try again."));
        } finally {
            setSaving(false);
        }
    };

    const handleAddSubject = async () => {
        if (!newSubjectName.trim() || !newSubjectTeacherId) return;
        setSaving(true);
        try {
            await addSubjectWithTeacher({
                subjectName: newSubjectName.trim(),
                classroomId: classroom.id,
                teacherId: newSubjectTeacherId,
            }).unwrap();
            toast.success(`${newSubjectName.trim()} added.`);
            setNewSubjectName("");
            setNewSubjectTeacherId("");
            // Refetch is handled automatically by invalidatesTags
        } catch (err) {
            toast.error(apiErrorMessage(err, "Subject not added. Check your connection and try again."));
        } finally {
            setSaving(false);
        }
    };

    const handleEditSubject = (subject: SubjectSummary) => {
        setEditingSubjectId(subject.id);
        setEditingSubjectName(subject.name);
        setEditingSubjectTeacherId(subject.teachers[0]?.id || "");
    };

    const handleSaveSubjectEdit = async () => {
        if (!editingSubjectId || !editingSubjectName.trim()) return;
        setSaving(true);
        try {
            await updateSubject({
                subjectId: editingSubjectId,
                name: editingSubjectName.trim(),
                ...(editingSubjectTeacherId ? { teacherId: editingSubjectTeacherId } : {}),
            }).unwrap();
            toast.success(`${editingSubjectName.trim()} updated.`);
            setEditingSubjectId(null);
            setEditingSubjectName("");
            setEditingSubjectTeacherId("");
            // Refetch is handled automatically by invalidatesTags
        } catch (err) {
            toast.error(apiErrorMessage(err, "Subject not updated. Check your connection and try again."));
        } finally {
            setSaving(false);
        }
    };

    const confirmDeleteSubject = async () => {
        if (!subjectToDelete) return;
        setSaving(true);
        try {
            await deleteSubject(subjectToDelete.id).unwrap();
            toast.success(`${subjectToDelete.name} deleted.`);
            setSubjectToDelete(null);
            // Refetch is handled automatically by invalidatesTags
        } catch (err) {
            toast.error(apiErrorMessage(err, "Subject not deleted. Check your connection and try again."));
        } finally {
            setSaving(false);
        }
    };

    return (
        <>
            <ModalShell label="Classroom settings" onClose={onClose}>
                <div className="bg-white rounded-xl shadow-2xl max-w-3xl w-full max-h-[90dvh] flex flex-col overflow-hidden">
                    {/* Header */}
                    <div className="shrink-0 bg-white border-b border-gray-200 p-4 sm:p-6 flex items-center justify-between gap-3">
                        <div>
                            <h2 className="text-2xl font-bold text-gray-800">Classroom Settings</h2>
                            <p className="text-sm text-gray-500 mt-1">{classroom.name}</p>
                        </div>
                        <button onClick={onClose} aria-label="Close" className="flex h-10 w-10 shrink-0 items-center justify-center hover:bg-gray-100 rounded-lg transition-colors">
                            <X size={24} className="text-gray-600" />
                        </button>
                    </div>

                    <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6 space-y-8">
                        {/* ── Class Teacher ── */}
                        <div>
                            <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-purple-500" />
                                Class Teacher
                            </h3>

                            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                                <div className="flex-1">
                                    <label htmlFor="class-teacher-select" className="block text-sm font-semibold text-gray-700 mb-2">
                                        Select Teacher <span className="text-red-500">*</span>
                                    </label>
                                    <select
                                        id="class-teacher-select"
                                        value={editedClassTeacherId}
                                        onChange={(e) => setEditedClassTeacherId(e.target.value)}
                                        className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 focus:outline-none text-gray-900"
                                    >
                                        <option value="">— Choose a teacher —</option>
                                        {availableTeachers.map((t) => (
                                            <option key={t.id} value={t.id}>
                                                {teacherLabel(t)}
                                                {t.classTeacherOf && t.id !== classroom.classTeacher?.id ? `, class teacher of ${t.classTeacherOf.name}` : ""}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <button
                                    onClick={handleSaveClassTeacher}
                                    disabled={saving || !editedClassTeacherId || unchangedTeacher}
                                    className="px-5 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 transition-colors font-medium shadow-md flex items-center justify-center gap-2"
                                >
                                    <Save size={16} />
                                    {saving ? "Saving..." : "Save"}
                                </button>
                            </div>
                        </div>

                        {/* ── Subjects ── */}
                        <div>
                            <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-purple-500" />
                                Subjects & Teachers
                            </h3>
                            <p className="-mt-2 mb-4 text-sm text-gray-500">One teacher can teach more than one subject in this class.</p>

                            {/* Existing subjects */}
                            <div className="space-y-2 mb-4">
                                {subjectsError ? (
                                    <div className="text-center py-6 bg-gray-50 rounded-lg border-2 border-dashed border-gray-200">
                                        <p className="text-sm text-gray-500">Subjects couldn&apos;t be loaded.</p>
                                        <button onClick={() => refetchSubjects()} className="mt-2 text-sm font-semibold text-purple-600 hover:underline">Try again</button>
                                    </div>
                                ) : classroomSubjects.length === 0 ? (
                                    <div className="text-center py-6 bg-gray-50 rounded-lg border-2 border-dashed border-gray-200">
                                        <BookOpen className="mx-auto text-gray-400 mb-2" size={28} />
                                        <p className="text-sm text-gray-500">No subjects added yet</p>
                                    </div>
                                ) : (
                                    classroomSubjects.map((subj) => (
                                        <div key={subj.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-200">
                                            <div className="flex-1 min-w-0">
                                                {editingSubjectId === subj.id ? (
                                                    <div className="space-y-2">
                                                        <input
                                                            type="text"
                                                            aria-label="Subject name"
                                                            value={editingSubjectName}
                                                            onChange={(e) => setEditingSubjectName(e.target.value)}
                                                            placeholder="Subject name"
                                                            className="w-full min-h-10 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none"
                                                            autoFocus
                                                        />
                                                        <select
                                                            aria-label="Subject teacher"
                                                            value={editingSubjectTeacherId}
                                                            onChange={(e) => setEditingSubjectTeacherId(e.target.value)}
                                                            className="w-full min-h-10 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none"
                                                        >
                                                            <option value="">Keep current teacher</option>
                                                            {teachersForEdit(subj).map((t) => (
                                                                <option key={t.id} value={t.id}>
                                                                    {teacherLabel(t)}
                                                                </option>
                                                            ))}
                                                        </select>
                                                        <div className="flex items-center gap-2">
                                                            <Tooltip content="Save" side="top">
                                                            <button
                                                                onClick={handleSaveSubjectEdit}
                                                                disabled={saving || !editingSubjectName.trim()}
                                                                className="flex h-10 w-10 items-center justify-center bg-green-100 text-green-600 rounded-lg hover:bg-green-200 transition-colors disabled:opacity-50"
                                                            >
                                                                <Save size={14} />
                                                            </button>
                                                            </Tooltip>
                                                            <Tooltip content="Cancel" side="top">
                                                            <button
                                                                onClick={() => { setEditingSubjectId(null); setEditingSubjectName(""); setEditingSubjectTeacherId(""); }}
                                                                className="flex h-10 w-10 items-center justify-center bg-gray-100 text-gray-600 rounded-lg hover:bg-gray-200 transition-colors"
                                                            >
                                                                <X size={14} />
                                                            </button>
                                                            </Tooltip>
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <>
                                                        <p className="font-medium text-gray-800">{subj.name}</p>
                                                        <p className="text-xs text-gray-500">
                                                            {subj.teachers.length > 0
                                                                ? subj.teachers.map(teacherLabel).join(", ")
                                                                : "No teacher assigned"}
                                                        </p>
                                                    </>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-1 ml-2 sm:ml-4">
                                                {editingSubjectId !== subj.id && (
                                                    <>
                                                        <Tooltip content="Edit Subject" side="top">
                                                        <button
                                                            onClick={() => handleEditSubject(subj)}
                                                            className="flex h-10 w-10 items-center justify-center text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                                        >
                                                            <Edit2 size={14} />
                                                        </button>
                                                        </Tooltip>
                                                        <Tooltip content="Delete Subject" side="top">
                                                        <button
                                                            onClick={() => setSubjectToDelete({ id: subj.id, name: subj.name })}
                                                            className="flex h-10 w-10 items-center justify-center text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                                        >
                                                            <Trash2 size={14} />
                                                        </button>
                                                        </Tooltip>
                                                        <span className="hidden sm:inline px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-100">
                                                            {subj.teachers.length} teacher{subj.teachers.length !== 1 ? "s" : ""}
                                                        </span>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>

                            {/* Add new subject */}
                            <div className="p-4 bg-gray-50 rounded-lg border border-gray-200 space-y-3">
                                <p className="text-sm font-semibold text-gray-700">Add New Subject</p>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                    <div className="md:col-span-1">
                                        <label htmlFor="new-subject-name" className="block text-xs font-semibold text-gray-600 mb-1">Subject Name</label>
                                        <input
                                            id="new-subject-name"
                                            type="text"
                                            value={newSubjectName}
                                            onChange={(e) => setNewSubjectName(e.target.value)}
                                            placeholder="e.g. Mathematics"
                                            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-purple-500 focus:border-purple-500 focus:outline-none text-gray-900"
                                        />
                                    </div>
                                    <div className="md:col-span-1">
                                        <label htmlFor="new-subject-teacher" className="block text-xs font-semibold text-gray-600 mb-1">Assign Teacher</label>
                                        <select
                                            id="new-subject-teacher"
                                            value={newSubjectTeacherId}
                                            onChange={(e) => setNewSubjectTeacherId(e.target.value)}
                                            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-purple-500 focus:border-purple-500 focus:outline-none text-gray-900"
                                        >
                                            <option value="">Select teacher</option>
                                            {availableTeachers.map((t) => (
                                                <option key={t.id} value={t.id}>
                                                    {teacherLabel(t)}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="flex items-end">
                                        <button
                                            onClick={handleAddSubject}
                                            disabled={!newSubjectName.trim() || !newSubjectTeacherId || saving}
                                            className="flex items-center gap-2 w-full px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 transition-colors font-medium text-sm justify-center"
                                        >
                                            <Plus size={16} />
                                            {saving ? "Adding..." : "Add Subject"}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Footer */}
                    <div className="shrink-0 bg-gray-50 border-t border-gray-200 p-4 sm:p-6 flex justify-end">
                        <button
                            onClick={onClose}
                            className="px-6 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors font-medium"
                        >
                            Close
                        </button>
                    </div>
                </div>
            </ModalShell>

            {/* ─── Delete Subject Confirmation Modal ─────────────────────────────────────────── */}
            {subjectToDelete && (
                <ModalShell role="alertdialog" label="Delete subject" onClose={() => setSubjectToDelete(null)}>
                    <div className="bg-white rounded-xl shadow-2xl max-w-md w-full">
                        <div className="p-6">
                            <div className="flex items-center justify-center mb-4">
                                <div className="p-3 rounded-full bg-red-100">
                                    <Trash2 size={24} className="text-red-600" />
                                </div>
                            </div>
                            <h3 className="text-xl font-bold text-gray-800 text-center mb-2">Delete Subject</h3>
                            <p className="text-gray-600 text-center mb-6">
                                Are you sure you want to delete the subject <strong>&quot;{subjectToDelete.name}&quot;</strong>?
                                Its teacher assignments go with it, and this can&apos;t be undone.
                            </p>
                            <div className="flex gap-3">
                                <button
                                    onClick={() => setSubjectToDelete(null)}
                                    className="flex-1 px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors font-medium"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={confirmDeleteSubject}
                                    disabled={saving}
                                    className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors font-medium"
                                >
                                    {saving ? "Deleting..." : "Delete"}
                                </button>
                            </div>
                        </div>
                    </div>
                </ModalShell>
            )}
        </>
    );
}
