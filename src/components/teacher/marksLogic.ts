// Marks-entry rules for the Teacher portal, kept apart from the markup.
// Marks are stored per subject and component (SubjectAssessment). Primary classes get grades
// (Half Yearly: terms 1 and 2, Final: term 3); secondary classes get four components out of 100.
import type {
    ClassAssessmentStudent,
    ClassAssessments,
    CoScholasticGrades,
    ExamTerm,
    PrimaryGradeCode,
    PrimaryGradeField,
    SecondaryComponentKey,
    SubjectAssessmentEntry,
} from "@/redux/api/teacherApi";

export const EXAM_TERMS: { value: ExamTerm; label: string }[] = [
    { value: "HALF_YEARLY", label: "Half Yearly" },
    { value: "FINAL", label: "Final" },
];

export type Progress = "complete" | "partial" | "empty";

/** A subject is complete when every grade or component for the exam is filled. */
export function subjectProgress(entry: SubjectAssessmentEntry | undefined, data: ClassAssessments): Progress {
    if (!entry) return "empty";
    const values = data.classType === "PRIMARY" ? data.gradeFields.map((f) => entry[f.key]) : data.components.map((c) => entry[c.key]);
    const filled = values.filter((v) => v != null).length;
    if (filled === 0) return "empty";
    return filled === values.length ? "complete" : "partial";
}

export function studentSummary(student: ClassAssessmentStudent, data: ClassAssessments) {
    const byId = new Map(student.assessments.map((e) => [e.subjectId, e]));
    const states = data.subjects.map((s) => subjectProgress(byId.get(s.id), data));
    const completed = states.filter((s) => s === "complete").length;
    const started = states.some((s) => s !== "empty");
    const totals = student.assessments.map((e) => e.total).filter((t): t is number => t != null);
    const state: Progress = data.subjects.length > 0 && completed === data.subjects.length ? "complete" : started ? "partial" : "empty";
    return { completed, state, obtained: totals.reduce((a, b) => a + b, 0), hasTotals: totals.length > 0 };
}

/** How many co-scholastic areas have a grade. */
export const coScholasticCount = (g: CoScholasticGrades | undefined) => (g ? Object.values(g).filter(Boolean).length : 0);

export const formatMarks = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/\.?0+$/, ""));

/** Roll order: class roll first, then the roll number as text, then name. */
export function byRoll(a: ClassAssessmentStudent, b: ClassAssessmentStudent) {
    const ra = a.classRoll ?? Number.MAX_SAFE_INTEGER;
    const rb = b.classRoll ?? Number.MAX_SAFE_INTEGER;
    if (ra !== rb) return ra - rb;
    return (a.rollNumber ?? "").localeCompare(b.rollNumber ?? "", "en-IN", { numeric: true }) || a.fullName.localeCompare(b.fullName);
}

// ─── Entry form ────────────────────────────────────────────────────

export type DraftRow = Record<PrimaryGradeField, PrimaryGradeCode | ""> & Record<SecondaryComponentKey, string>;

export function toDraft(entry: SubjectAssessmentEntry | undefined): DraftRow {
    const text = (v: number | null | undefined) => (v == null ? "" : String(v));
    return {
        term1Grade: entry?.term1Grade ?? "",
        term2Grade: entry?.term2Grade ?? "",
        term3Grade: entry?.term3Grade ?? "",
        periodicTest: text(entry?.periodicTest),
        multipleAssessment: text(entry?.multipleAssessment),
        subjectEnrichment: text(entry?.subjectEnrichment),
        examMarks: text(entry?.examMarks),
    };
}

/** null for empty, NaN for out of range, otherwise the number. */
export function parseMarks(value: string, max: number): number | null {
    if (value.trim() === "") return null;
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 && n <= max ? n : NaN;
}

/** The subjects the signed-in teacher may save, as the API expects them (empty field = clear that mark). */
export function subjectsPayload(data: ClassAssessments, drafts: Record<string, DraftRow>) {
    return data.subjects
        .filter((s) => s.editable)
        .map((s) => {
            const d = drafts[s.id];
            return data.classType === "PRIMARY"
                ? { subjectId: s.id, ...Object.fromEntries(data.gradeFields.map((f) => [f.key, d[f.key] || null])) }
                : { subjectId: s.id, ...Object.fromEntries(data.components.map((c) => [c.key, parseMarks(d[c.key], c.maxMarks)])) };
        });
}
