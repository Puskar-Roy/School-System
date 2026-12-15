import type { MarkEntry, StudentReportCardEntry } from "@/redux/api/studentApi";

/** The school session a date falls in (April to March), e.g. "2026-27". */
function sessionOf(date: string) {
    const d = new Date(date);
    const start = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
    return `${start}-${String(start + 1).slice(-2)}`;
}

/** Exams are named freely ("HALF_YEARLY", "Half Yearly", "Final Examination"); class tests match neither. */
function termOf(examName: string) {
    const name = examName.toUpperCase();
    return name.includes("FINAL") ? ("FINAL" as const) : name.includes("HALF") ? ("HALF_YEARLY" as const) : null;
}

export type MarksGroup = { key: string; className: string; session: string; marks: MarkEntry[] };

/**
 * The student's marks grouped by class and session, newest first, without Half Yearly and Final marks the
 * principal hasn't published. GET /student/profile still sends those, so they are left out here; `reportCards`
 * (GET /student/report-cards) says what is published. Until it has loaded, this session's exam marks stay hidden.
 */
export function publishedMarks(marksByClass: Record<string, MarkEntry[]> | undefined, reportCards: StudentReportCardEntry[] | undefined): MarksGroup[] {
    const thisSession = sessionOf(new Date().toISOString());
    const groups = new Map<string, MarksGroup>();
    for (const mark of Object.values(marksByClass ?? {}).flat()) {
        const session = sessionOf(mark.exam.examDate);
        const className = mark.exam.classroom.name;
        const term = termOf(mark.exam.name);
        if (term) {
            const card = reportCards?.find((c) => c.session === session && c.classroomName === className);
            // Earlier sessions without a report card are from before results were published this way.
            if (card ? !card.exams[term].released : session === thisSession || !reportCards) continue;
        }
        const key = `${session}|${className}`;
        const group = groups.get(key) ?? { key, className, session, marks: [] };
        group.marks.push(mark);
        groups.set(key, group);
    }
    return [...groups.values()].sort((a, b) => b.session.localeCompare(a.session));
}
