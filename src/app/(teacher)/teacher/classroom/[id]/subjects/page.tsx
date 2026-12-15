"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BookOpen, Loader2, Pencil, Plus, X } from "lucide-react";
import toast from "react-hot-toast";
import {
    useAddClassSubjectMutation,
    useGetClassDetailsQuery,
    useGetClassSubjectAssignmentsQuery,
    useUpdateClassSubjectMutation,
    type ClassSubjectAssignments,
    type SubjectTeacher,
} from "@/redux/api/teacherApi";
import { apiErrorMessage } from "@/lib/apiError";
import { OldSearch } from "@/components/teacher/OldControls";

type Subject = ClassSubjectAssignments["subjects"][number];

export default function ClassSubjectsPage({ params }: { params: Promise<{ id: string }> }) {
    const { id: classroomId } = use(params);
    const { data: details } = useGetClassDetailsQuery(classroomId);
    const { data, isLoading, isError, error, refetch } = useGetClassSubjectAssignmentsQuery(classroomId);
    // "new", or the subject being edited.
    const [open, setOpen] = useState<Subject | "new" | null>(null);
    // Only the class teacher may open this; anyone else who follows a link gets told so.
    const notAllowed = (error as { status?: unknown } | undefined)?.status === 403;

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-gray-800">Subjects &amp; Teachers</h1>
                    {details && <p className="mt-1 text-gray-500">{details.className}, Section {details.section}</p>}
                </div>
                {data && (
                    <button onClick={() => setOpen("new")} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 font-semibold text-white shadow-md transition-colors hover:bg-emerald-700">
                        <Plus size={20} />
                        Add Subject
                    </button>
                )}
            </div>

            <div className="overflow-hidden rounded-xl border-t-4 border-emerald-500 bg-white shadow-md">
                {isLoading ? (
                    <div className="flex justify-center py-16" role="status" aria-label="Loading subjects"><Loader2 className="h-8 w-8 animate-spin text-emerald-500" /></div>
                ) : isError || !data ? (
                    <div className="px-4 py-16 text-center text-gray-500">
                        {notAllowed ? (
                            <>
                                <p className="font-medium">Only the class teacher can manage the subjects of this class.</p>
                                <Link href={`/teacher/classroom/${classroomId}`} className="mt-4 inline-flex min-h-10 items-center rounded-lg border border-gray-300 px-4 text-sm font-medium text-gray-700 hover:bg-gray-50">Back to the class</Link>
                            </>
                        ) : (
                            <>
                                <p className="font-medium">Subjects couldn&apos;t be loaded.</p>
                                <p className="mt-1 text-sm">It might be a temporary problem — try again in a moment.</p>
                                <button onClick={() => refetch()} className="mt-4 min-h-10 rounded-lg border border-gray-300 px-4 text-sm font-medium text-gray-700 hover:bg-gray-50">Try again</button>
                            </>
                        )}
                    </div>
                ) : data.subjects.length === 0 ? (
                    <div className="px-4 py-16 text-center text-gray-500">
                        <BookOpen size={40} className="mx-auto mb-3 text-gray-300" />
                        <p className="font-medium">No subjects yet. Add the first one and choose who teaches it.</p>
                    </div>
                ) : (
                    <>
                        <div className="hidden grid-cols-[1fr_2fr_auto] gap-4 border-b border-gray-200 bg-gray-50 px-6 py-3 text-xs font-semibold uppercase text-gray-600 md:grid">
                            <span>Subject</span>
                            <span>Teachers</span>
                            <span className="w-20 text-right">Action</span>
                        </div>
                        <ul className="divide-y divide-gray-100">
                            {data.subjects.map((s) => (
                                <li key={s.id} className="flex items-center gap-3 px-4 py-3 sm:px-6 md:grid md:grid-cols-[1fr_2fr_auto] md:gap-4">
                                    <div className="min-w-0 flex-1 md:contents">
                                        <p className="break-words text-sm font-semibold text-gray-800">{s.name}</p>
                                        <p className={`break-words text-sm ${s.teachers.length ? "text-gray-600" : "text-red-600"}`}>{s.teachers.length ? s.teachers.map((t) => t.fullName).join(", ") : "No teacher yet"}</p>
                                    </div>
                                    <button onClick={() => setOpen(s)} className="inline-flex min-h-10 w-20 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-emerald-200 text-sm font-semibold text-emerald-700 transition-colors hover:bg-emerald-50">
                                        <Pencil size={14} />
                                        Edit<span className="sr-only"> {s.name}</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                        <p className="border-t border-gray-100 px-4 py-3 text-sm text-gray-500 sm:px-6">To remove a subject, ask the principal.</p>
                    </>
                )}
            </div>

            {open && data && (
                <SubjectDialog
                    classroomId={classroomId}
                    subject={open === "new" ? null : open}
                    others={data.subjects.filter((s) => open === "new" || s.id !== open.id)}
                    available={data.availableTeachers}
                    onClose={() => setOpen(null)}
                />
            )}
        </div>
    );
}

// ─── Add or edit one subject ───────────────────────────────────────────

function SubjectDialog({ classroomId, subject, others, available, onClose }: {
    classroomId: string;
    subject: Subject | null;
    others: Subject[];
    available: SubjectTeacher[];
    onClose: () => void;
}) {
    const [addSubject, { isLoading: adding }] = useAddClassSubjectMutation();
    const [updateSubject, { isLoading: updating }] = useUpdateClassSubjectMutation();
    const saving = adding || updating;
    const [name, setName] = useState(subject?.name ?? "");
    const [picked, setPicked] = useState<string[]>(() => subject?.teachers.map((t) => t.id) ?? []);
    const [search, setSearch] = useState("");

    const closeRef = useRef(onClose);
    useEffect(() => { closeRef.current = saving ? () => {} : onClose; });
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeRef.current(); };
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, []);

    // Teachers on the subject whose account is now off stay listed, so they can be unticked.
    const inactive = (subject?.teachers ?? []).filter((t) => !available.some((a) => a.id === t.id));
    // Those already teaching the subject come first; the order doesn't move while ticking.
    const before = subject?.teachers.map((t) => t.id) ?? [];
    const teachers = [...inactive, ...available].sort((a, b) => Number(before.includes(b.id)) - Number(before.includes(a.id)) || a.fullName.localeCompare(b.fullName, "en-IN"));
    const q = search.trim().toLowerCase();
    const visible = teachers.filter((t) => !q || `${t.fullName} ${t.employeeId ?? ""}`.toLowerCase().includes(q));

    const trimmed = name.trim();
    const duplicate = others.find((s) => s.name.trim().toLowerCase() === trimmed.toLowerCase());
    const teachersChanged = picked.length !== before.length || picked.some((id) => !before.includes(id));
    const changed = !subject || trimmed !== subject.name || teachersChanged;
    const canSave = !!trimmed && !duplicate && picked.length > 0 && changed && !saving;

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!canSave) return;
        try {
            if (subject) {
                await updateSubject({ classroomId, subjectId: subject.id, ...(trimmed !== subject.name && { name: trimmed }), ...(teachersChanged && { teacherIds: picked }) }).unwrap();
                toast.success(`${trimmed} updated.`);
            } else {
                await addSubject({ classroomId, subjectName: trimmed, teacherIds: picked }).unwrap();
                toast.success(`${trimmed} added.`);
            }
            onClose();
        } catch (err) {
            toast.error(apiErrorMessage(err, `${trimmed} wasn't saved. Check your connection and try again.`));
        }
    };

    return (
        <div className="fixed inset-0 z-50 m-0 flex items-center justify-center bg-black/50 p-4">
            <form onSubmit={save} role="dialog" aria-modal="true" aria-label={subject ? `Edit ${subject.name}` : "Add subject"} className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
                <div className="flex shrink-0 items-center justify-between gap-3 border-b border-gray-100 p-4 sm:p-6">
                    <h2 className="text-xl font-bold text-gray-800">{subject ? "Edit Subject" : "Add Subject"}</h2>
                    <button type="button" onClick={onClose} disabled={saving} aria-label="Close" className="flex h-10 w-10 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-700"><X size={22} /></button>
                </div>
                <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
                    <label className="block text-sm font-semibold text-gray-700">
                        Subject name
                        <input
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            maxLength={60}
                            placeholder="e.g. Computer Science"
                            aria-invalid={!!duplicate}
                            className="mt-1 min-h-10 w-full rounded-lg border border-gray-200 px-3 font-normal text-gray-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        {duplicate && <span role="alert" className="mt-1 block font-normal text-red-600">This class already has {duplicate.name}.</span>}
                    </label>
                    <fieldset>
                        <legend className="text-sm font-semibold text-gray-700">Teachers</legend>
                        <p className="mb-2 text-sm text-gray-500" aria-live="polite">{picked.length === 0 ? "Tick at least one." : `${picked.length} selected`}</p>
                        <OldSearch label="Find a teacher" value={search} onChange={setSearch} placeholder="Search by name or employee ID..." />
                        <ul className="mt-2 divide-y divide-gray-100">
                            {visible.length === 0 && <li className="py-6 text-center text-sm text-gray-500">{teachers.length === 0 ? "There are no active teachers to choose from." : `No teachers match “${search.trim()}”.`}</li>}
                            {visible.map((t) => (
                                <li key={t.id}>
                                    <label className="flex min-h-11 cursor-pointer items-center gap-3 px-1 py-2 text-sm hover:bg-gray-50">
                                        <input
                                            type="checkbox"
                                            checked={picked.includes(t.id)}
                                            onChange={(e) => setPicked((prev) => (e.target.checked ? [...prev, t.id] : prev.filter((id) => id !== t.id)))}
                                            className="h-4 w-4 shrink-0 accent-emerald-600"
                                        />
                                        <span className="min-w-0 flex-1 break-words font-medium text-gray-800">{t.fullName}</span>
                                        <span className="shrink-0 text-xs text-gray-500">{inactive.includes(t) ? "Account off" : t.employeeId}</span>
                                    </label>
                                </li>
                            ))}
                        </ul>
                    </fieldset>
                </div>
                <div className="shrink-0 border-t border-gray-100 bg-gray-50 p-4 sm:p-6">
                    {!subject && <p className="mb-3 text-sm text-gray-600">Marks for this subject will also be needed before the class&apos;s results can be published.</p>}
                    <div className="flex justify-end gap-3">
                        <button type="button" onClick={onClose} disabled={saving} className="min-h-10 rounded-lg border border-gray-200 bg-white px-5 font-medium text-gray-600 hover:bg-gray-100">Cancel</button>
                        <button type="submit" disabled={!canSave} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-emerald-600 px-6 font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50">
                            {saving && <Loader2 size={16} className="animate-spin" />}
                            {saving ? "Saving..." : subject ? "Save changes" : "Add subject"}
                        </button>
                    </div>
                </div>
            </form>
        </div>
    );
}
