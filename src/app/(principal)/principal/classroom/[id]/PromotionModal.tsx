"use client";

import { useMemo, useState } from "react";
import { X, UserCheck, AlertTriangle, Search, ArrowRight } from "lucide-react";
import toast from 'react-hot-toast';
import { usePromoteStudentsMutation, useGetNextClassroomsQuery, type ClassroomStudent, type ClassroomSummary } from "@/redux/api/principalApi";
import { apiErrorMessage } from "@/lib/apiError";
import ModalShell from "@/components/principal/ModalShell";

/** Orders grades: Nursery, LKG/KG, UKG, then 1 to 12. Unknown names sort last. */
function gradeRank(grade: string) {
    const g = grade.trim().toUpperCase().replace(/^(GRADE|CLASS)\s*/, "");
    const named: Record<string, number> = { NURSERY: -3, LKG: -2, KG: -2, UKG: -1 };
    if (g in named) return named[g];
    const n = Number.parseInt(g, 10);
    return Number.isFinite(n) ? n : 99;
}

export default function PromotionModal({
    classroom,
    students,
    onClose,
    onSuccess,
}: {
    classroom: ClassroomSummary;
    students: ClassroomStudent[];
    onClose: () => void;
    onSuccess: () => void;
}) {
    const [selectedStudents, setSelectedStudents] = useState<string[]>([]);
    const [targetClassroomId, setTargetClassroomId] = useState<string>("");
    const [search, setSearch] = useState("");
    const [step, setStep] = useState<"choose" | "confirm">("choose");

    const { data: allClassrooms = [], isLoading: loadingClassrooms, isError: classroomsError } = useGetNextClassroomsQuery(classroom.id);
    const [promoteStudents, { isLoading: isPromoting }] = usePromoteStudentsMutation();

    // Group classrooms by grade for display
    const classroomsByGrade = allClassrooms.reduce<Record<string, typeof allClassrooms>>((acc, cls) => {
        if (!acc[cls.grade]) acc[cls.grade] = [];
        acc[cls.grade].push(cls);
        return acc;
    }, {});

    const selectedClassroom = allClassrooms.find((c) => c.id === targetClassroomId);

    // Students who have left the school (deactivated) are not promoted.
    const promotable = useMemo(
        () => students.filter((s) => s.isActive !== false).sort((a, b) => (a.classRoll ?? Infinity) - (b.classRoll ?? Infinity) || a.fullName.localeCompare(b.fullName)),
        [students]
    );
    const visible = useMemo(() => {
        const q = search.trim().toLowerCase();
        return q ? promotable.filter((s) => s.fullName.toLowerCase().includes(q) || s.admissionNo.toLowerCase().includes(q)) : promotable;
    }, [promotable, search]);

    // Promotion normally goes up a grade. Same grade is a section change; a lower grade is almost always a slip.
    const direction = selectedClassroom ? Math.sign(gradeRank(selectedClassroom.grade) - gradeRank(classroom.grade ?? "")) : 1;
    const gradeWarning = !selectedClassroom || direction > 0
        ? null
        : direction === 0
            ? `${selectedClassroom.name} is the same grade as ${classroom.name}, so this moves students to another section rather than promoting them.`
            : `${selectedClassroom.name} is a lower grade than ${classroom.name}. Check that this is the class you meant.`;
    const seatsLeft = selectedClassroom ? selectedClassroom.capacity - selectedClassroom.total : 0;
    const capacityWarning = selectedClassroom && selectedStudents.length > seatsLeft
        ? `${selectedClassroom.name} has ${seatsLeft} ${seatsLeft === 1 ? "seat" : "seats"} left, so it will go over capacity.`
        : null;

    const toggleStudent = (studentId: string) => {
        setSelectedStudents((prev) =>
            prev.includes(studentId) ? prev.filter((id) => id !== studentId) : [...prev, studentId],
        );
    };

    const selectAll = () => {
        setSelectedStudents((prev) => Array.from(new Set([...prev, ...visible.map((s) => s.id)])));
    };

    const deselectAll = () => {
        setSelectedStudents([]);
    };

    const handlePromote = async () => {
        if (selectedStudents.length === 0) {
            toast.error("Please select at least one student to promote");
            return;
        }
        if (!targetClassroomId) {
            toast.error("Please select a target classroom");
            return;
        }

        try {
            await promoteStudents({ studentIds: selectedStudents, targetClassroomId }).unwrap();
            toast.success(`${selectedStudents.length} ${selectedStudents.length === 1 ? "student" : "students"} promoted to ${selectedClassroom?.name ?? "the new class"}.`);
            onSuccess();
            onClose();
        } catch (err) {
            toast.error(apiErrorMessage(err, "Couldn't promote the students. Nothing was changed, so you can try again."));
        }
    };

    return (
        <ModalShell label="Promote students" onClose={() => { if (!isPromoting) onClose(); }}>
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-5xl max-h-[90dvh] overflow-hidden flex flex-col">
                {/* Header */}
                <div className="p-4 sm:p-6 bg-green-600 text-white shrink-0">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-3">
                            <UserCheck size={32} />
                            <div>
                                <h2 className="text-2xl font-bold">{step === "choose" ? "Promote Students" : "Confirm Promotion"}</h2>
                                <p className="text-sm opacity-90 mt-1">
                                    From {classroom.name}
                                    {selectedClassroom ? ` → ${selectedClassroom.name}` : ' — select a target classroom below'}
                                </p>
                            </div>
                        </div>
                        <button onClick={onClose} aria-label="Close" className="flex h-10 w-10 shrink-0 items-center justify-center text-white hover:bg-white/20 rounded-lg transition">
                            <X size={24} />
                        </button>
                    </div>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto">
                {step === "choose" ? (
                <>
                {/* Summary Cards */}
                <div className="p-4 sm:p-6 bg-gray-50 border-b grid grid-cols-3 gap-2 sm:gap-4">
                    <div className="bg-white rounded-lg p-3 sm:p-4 border border-gray-200">
                        <p className="text-gray-600 text-sm font-medium">Total Students</p>
                        <p className="text-3xl font-bold text-gray-900 mt-1">{promotable.length}</p>
                    </div>
                    <div className="bg-green-50 rounded-lg p-3 sm:p-4 border border-green-200">
                        <p className="text-green-600 text-sm font-medium">Selected</p>
                        <p className="text-3xl font-bold text-green-700 mt-1">{selectedStudents.length}</p>
                    </div>
                    <div className="bg-white rounded-lg p-3 sm:p-4 border border-gray-200 min-w-0">
                        <p className="text-gray-600 text-sm font-medium">Target Classroom</p>
                        <p className="text-base sm:text-xl font-bold text-gray-900 mt-1 truncate">
                            {selectedClassroom ? selectedClassroom.name : 'Not selected'}
                        </p>
                    </div>
                </div>

                {/* Target Classroom Selection — Dropdown */}
                <div className="px-4 sm:px-6 py-4 bg-gray-50 border-b">
                    <label htmlFor="promote-target" className="block text-sm font-semibold text-gray-700 mb-2">
                        Select Target Classroom <span className="text-red-500">*</span>
                    </label>
                    {loadingClassrooms ? (
                        <p className="text-sm text-gray-500">Loading classrooms...</p>
                    ) : classroomsError ? (
                        <p className="text-sm text-red-700">The list of classes couldn&apos;t be loaded. Close this and try again.</p>
                    ) : allClassrooms.length === 0 ? (
                        <p className="text-sm text-gray-500 italic">There&apos;s no class to promote into yet. Create the next class from Classrooms first.</p>
                    ) : (
                        <select
                            id="promote-target"
                            value={targetClassroomId}
                            onChange={(e) => setTargetClassroomId(e.target.value)}
                            className="w-full border border-gray-300 rounded-lg px-4 py-3 text-gray-800 bg-white focus:outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100 transition"
                        >
                            <option value="">— Choose a classroom —</option>
                            {Object.entries(classroomsByGrade)
                                .sort(([a], [b]) => gradeRank(a) - gradeRank(b) || a.localeCompare(b))
                                .map(([grade, classrooms]) => (
                                    <optgroup key={grade} label={`Grade ${grade}`}>
                                        {classrooms.map((cls) => {
                                            const left = cls.capacity - cls.total;
                                            const isFull = left <= 0;
                                            return (
                                                <option key={cls.id} value={cls.id} disabled={isFull}>
                                                    {cls.name} ({cls.total}/{cls.capacity})
                                                    {isFull ? ' — FULL' : ` · ${left} seats left`}
                                                </option>
                                            );
                                        })}
                                    </optgroup>
                                ))}
                        </select>
                    )}
                    {selectedClassroom && (
                        <p className="mt-2 text-sm text-green-700 font-medium">
                            Selected: {selectedClassroom.name} &mdash; {selectedClassroom.total}/{selectedClassroom.capacity} enrolled
                        </p>
                    )}
                    {(gradeWarning || capacityWarning) && (
                        <div role="status" className="mt-3 space-y-2">
                            {[gradeWarning, capacityWarning].filter(Boolean).map((text) => (
                                <p key={text} className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 border border-amber-200">
                                    <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                                    {text}
                                </p>
                            ))}
                        </div>
                    )}
                </div>

                {/* Select All / Deselect All */}
                <div className="px-4 sm:px-6 py-3 border-b flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                        <button
                            onClick={selectAll}
                            disabled={visible.length === 0}
                            className="min-h-10 px-3 py-2 bg-green-100 text-green-700 rounded-lg hover:bg-green-200 transition text-sm font-medium disabled:opacity-50"
                        >
                            Select All ({visible.length})
                        </button>
                        <button
                            onClick={deselectAll}
                            className="min-h-10 px-3 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition text-sm font-medium"
                        >
                            Deselect All
                        </button>
                        <div className="relative">
                            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                            <input
                                type="search"
                                aria-label="Search students to promote"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search students"
                                className="w-44 min-h-10 rounded-lg border border-gray-300 py-2 pl-9 pr-3 text-sm text-gray-800 focus:outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
                            />
                        </div>
                    </div>
                    <div className="text-sm text-gray-600" aria-live="polite">
                        <span className="font-semibold text-gray-900">{selectedStudents.length}</span> selected
                    </div>
                </div>

                {/* Student List */}
                <div className="p-4 sm:p-6">
                    {promotable.length === 0 ? (
                        <div className="text-center py-12 text-gray-500">
                            <UserCheck size={48} className="mx-auto text-gray-300 mb-3" />
                            <p className="font-medium">No students in this classroom</p>
                        </div>
                    ) : visible.length === 0 ? (
                        <div className="text-center py-12 text-gray-500">
                            <p className="font-medium">No students match that search.</p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                            {visible.map((student) => (
                                <label
                                    key={student.id}
                                    className={`flex items-center space-x-3 p-3 rounded-lg border-2 cursor-pointer transition ${
                                        selectedStudents.includes(student.id)
                                            ? 'border-green-500 bg-green-50'
                                            : 'border-gray-200 bg-white hover:border-green-300'
                                    }`}
                                >
                                    <input
                                        type="checkbox"
                                        checked={selectedStudents.includes(student.id)}
                                        onChange={() => toggleStudent(student.id)}
                                        className="w-5 h-5 text-green-600 rounded focus:ring-green-500 shrink-0"
                                    />
                                    <div className="flex-1 min-w-0">
                                        <p className="font-semibold text-gray-900 truncate">{student.fullName}</p>
                                        <p className="text-sm text-gray-600 font-mono">
                                            {student.classRoll != null ? `Roll ${student.classRoll}, ` : ""}
                                            {student.admissionNo}
                                        </p>
                                    </div>
                                    {student.averageMarks !== undefined && (
                                        <span className="text-xs font-medium text-gray-500 shrink-0">
                                            Avg: {student.averageMarks}
                                        </span>
                                    )}
                                </label>
                            ))}
                        </div>
                    )}
                </div>
                </>
                ) : (
                    <div className="p-4 sm:p-6 space-y-4">
                        <div className="flex items-center gap-3 rounded-lg border border-gray-200 bg-gray-50 p-4">
                            <div className="min-w-0 flex-1">
                                <p className="text-sm text-gray-500">From</p>
                                <p className="font-bold text-gray-900 truncate">{classroom.name}</p>
                            </div>
                            <ArrowRight size={20} className="shrink-0 text-gray-400" />
                            <div className="min-w-0 flex-1">
                                <p className="text-sm text-gray-500">To</p>
                                <p className="font-bold text-gray-900 truncate">{selectedClassroom?.name}</p>
                            </div>
                        </div>
                        <p className="text-gray-600">
                            <span className="font-bold text-gray-900">{selectedStudents.length} {selectedStudents.length === 1 ? "student" : "students"}</span> will leave {classroom.name} and join {selectedClassroom?.name}. They&apos;ll show up in the new class list straight away.
                        </p>
                        {(gradeWarning || capacityWarning) && (
                            <div role="status" className="space-y-2">
                                {[gradeWarning, capacityWarning].filter(Boolean).map((text) => (
                                    <p key={text} className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 border border-amber-200">
                                        <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                                        {text}
                                    </p>
                                ))}
                            </div>
                        )}
                        <ul aria-label="Students to promote" className="divide-y divide-gray-100 rounded-lg border border-gray-200">
                            {promotable
                                .filter((s) => selectedStudents.includes(s.id))
                                .map((s) => (
                                    <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                                        <span className="truncate font-medium text-gray-900">{s.fullName}</span>
                                        <span className="shrink-0 font-mono text-gray-600">{s.admissionNo}</span>
                                    </li>
                                ))}
                        </ul>
                    </div>
                )}
                </div>

                {/* Footer */}
                <div className="p-4 sm:p-6 bg-gray-50 border-t flex items-center justify-between gap-3 shrink-0">
                    {step === "choose" ? (
                        <>
                            <button
                                onClick={onClose}
                                className="min-h-10 px-6 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 transition font-medium"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={() => setStep("confirm")}
                                disabled={selectedStudents.length === 0 || !targetClassroomId}
                                className={`min-h-10 px-6 py-2 rounded-lg font-medium transition flex items-center space-x-2 ${
                                    selectedStudents.length === 0 || !targetClassroomId
                                        ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                                        : 'bg-green-600 text-white hover:bg-green-700 shadow-md hover:shadow-lg'
                                }`}
                            >
                                <span>Review</span>
                                <ArrowRight size={18} />
                            </button>
                        </>
                    ) : (
                        <>
                            <button
                                onClick={() => setStep("choose")}
                                disabled={isPromoting}
                                className="min-h-10 px-6 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 transition font-medium disabled:opacity-50"
                            >
                                Back
                            </button>
                            <button
                                onClick={handlePromote}
                                disabled={isPromoting}
                                className={`min-h-10 px-6 py-2 rounded-lg font-medium transition flex items-center space-x-2 ${
                                    isPromoting
                                        ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                                        : 'bg-green-600 text-white hover:bg-green-700 shadow-md hover:shadow-lg'
                                }`}
                            >
                                {isPromoting ? (
                                    <>
                                        <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full motion-safe:animate-spin" />
                                        <span>Promoting...</span>
                                    </>
                                ) : (
                                    <>
                                        <UserCheck size={20} />
                                        <span>
                                            Promote {selectedStudents.length} Student{selectedStudents.length !== 1 ? 's' : ''}
                                        </span>
                                    </>
                                )}
                            </button>
                        </>
                    )}
                </div>
            </div>
        </ModalShell>
    );
}
