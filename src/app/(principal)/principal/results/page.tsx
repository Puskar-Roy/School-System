"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle, ClipboardCheck, Loader2, Search, X } from "lucide-react";
import toast from "react-hot-toast";
import {
    useGetAllClassroomsQuery,
    useGetPrincipalProfileQuery,
    useGetResultPublicationQuery,
    usePublishResultsMutation,
    useSubmitResultReviewMutation,
    useWithdrawResultsMutation,
    type ClassroomSummary,
    type ResultExamType,
    type ResultPhase,
    type ResultPublication,
} from "@/redux/api/principalApi";
import { apiErrorMessage } from "@/lib/apiError";
import { dateTimeText, toLocalInput } from "@/lib/dates";
import ModalShell from "@/components/principal/ModalShell";
import { FilterPills, Pager, bySchoolOrder, paginate } from "@/components/principal/helpers";

const EXAMS: { value: ResultExamType; label: string }[] = [
    { value: "HALF_YEARLY", label: "Half Yearly" },
    { value: "FINAL", label: "Final" },
];

const PHASE: Record<ResultPhase, { label: string; badge: string }> = {
    DRAFT: { label: "Draft", badge: "bg-gray-100 text-gray-700" },
    IN_REVIEW: { label: "In review", badge: "bg-amber-100 text-amber-800" },
    SCHEDULED: { label: "Scheduled", badge: "bg-blue-100 text-blue-700" },
    PUBLISHED: { label: "Published", badge: "bg-green-100 text-green-700" },
};

const studentsWord = (n: number) => `${n.toLocaleString("en-IN")} ${n === 1 ? "student" : "students"}`;

function PhaseBadge({ phase }: { phase: ResultPhase }) {
    return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${PHASE[phase].badge}`}>{PHASE[phase].label}</span>;
}

/** Marks progress for one class: "30 of 34 students". */
function marksText(r: ResultPublication) {
    if (r.marks.totalSubjects === 0) return "No subjects yet";
    if (r.marks.totalStudents === 0) return "No students yet";
    return r.marks.isComplete ? `All ${studentsWord(r.marks.totalStudents)}` : `${r.marks.completeStudents} of ${studentsWord(r.marks.totalStudents)}`;
}

/** When students see the results, or what has to happen next. */
function nextText(r: ResultPublication) {
    if (r.phase === "PUBLISHED") return r.publishedAt ? `Since ${dateTimeText(r.publishedAt)}` : "Visible to students";
    if (r.phase === "SCHEDULED") return r.scheduledAt ? `On ${dateTimeText(r.scheduledAt)}` : "Scheduled";
    if (r.phase === "IN_REVIEW") return "Waiting for you to publish";
    return r.marks.isComplete ? "Ready for review" : "Marks not complete";
}

export default function PrincipalResultsPage() {
    const classroomsQ = useGetAllClassroomsQuery();
    const [examType, setExamType] = useState<ResultExamType>("HALF_YEARLY");
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const [openId, setOpenId] = useState<string | null>(null);

    const classrooms = [...(classroomsQ.data ?? [])].sort(bySchoolOrder);
    const q = search.trim().toLowerCase();
    const matches = classrooms.filter((c) => !q || c.name.toLowerCase().includes(q) || c.classTeacher?.fullName.toLowerCase().includes(q));
    const { pageCount, current, pageRows } = paginate(matches, page);
    const openClass = classrooms.find((c) => c.id === openId);

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-3xl font-bold text-gray-800">Results</h1>
                <p className="mt-1 text-gray-500">Students see a report card only after you publish their class&apos;s results here.</p>
            </div>

            <div className="overflow-hidden rounded-xl border-t-4 border-purple-600 bg-white shadow-md">
                <div className="flex flex-col gap-4 border-b border-gray-100 p-4 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
                    <FilterPills<ResultExamType> label="Exam" value={examType} options={EXAMS} onChange={setExamType} />
                    <div className="flex min-h-10 items-center gap-3 rounded-lg border border-gray-200 px-3 lg:w-80">
                        <Search size={18} className="shrink-0 text-gray-400" />
                        <input
                            type="search"
                            aria-label="Search classes"
                            placeholder="Search by class or class teacher..."
                            value={search}
                            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                            className="w-full min-w-0 border-none text-sm text-gray-700 placeholder-gray-400 outline-none"
                        />
                    </div>
                </div>

                {classroomsQ.isLoading ? (
                    <div className="flex justify-center py-16" role="status" aria-label="Loading classes"><Loader2 className="text-purple-600 motion-safe:animate-spin" size={32} /></div>
                ) : classroomsQ.isError ? (
                    <div className="px-4 py-16 text-center text-gray-500">
                        <p className="font-medium">Classes couldn&apos;t be loaded.</p>
                        <p className="mt-1 text-sm">It might be a temporary problem — try again in a moment.</p>
                        <button onClick={() => classroomsQ.refetch()} className="mt-4 min-h-10 rounded-lg bg-purple-600 px-4 text-sm font-semibold text-white hover:bg-purple-700">Try again</button>
                    </div>
                ) : matches.length === 0 ? (
                    <div className="px-4 py-16 text-center text-gray-500">
                        <ClipboardCheck size={40} className="mx-auto mb-3 text-gray-300" />
                        <p className="font-medium">{classrooms.length === 0 ? "No classes yet. Create one from the Home page first." : "No classes match."}</p>
                        {classrooms.length > 0 && <button onClick={() => { setSearch(""); setPage(1); }} className="mt-4 min-h-10 rounded-lg bg-gray-100 px-4 text-sm font-semibold text-gray-700 hover:bg-gray-200">Clear search</button>}
                    </div>
                ) : (
                    <>
                        {/* Phones and tablets: one entry per class */}
                        <ul className="divide-y divide-gray-100 lg:hidden">
                            {pageRows.map((c) => <ClassEntry key={`${c.id}:${examType}`} classroom={c} examType={examType} onOpen={() => setOpenId(c.id)} />)}
                        </ul>
                        <table className="hidden w-full lg:table">
                            <thead className="border-b border-gray-200 bg-gray-50">
                                <tr>
                                    {["Class", "Marks complete", "Status", "Students see it"].map((h) => <th key={h} scope="col" className="px-6 py-3 text-left text-xs font-semibold uppercase text-gray-600">{h}</th>)}
                                    <th scope="col" className="px-6 py-3 text-right text-xs font-semibold uppercase text-gray-600">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {pageRows.map((c) => <ClassRow key={`${c.id}:${examType}`} classroom={c} examType={examType} onOpen={() => setOpenId(c.id)} />)}
                            </tbody>
                        </table>
                        <Pager total={matches.length} page={current} pageCount={pageCount} onPage={setPage} noun="classes" />
                    </>
                )}
            </div>

            {openClass && <ResultDialog classroom={openClass} examType={examType} onClose={() => setOpenId(null)} />}
        </div>
    );
}

// ─── List rows: each class loads its own status ────────────────────────

type RowProps = { classroom: ClassroomSummary; examType: ResultExamType; onOpen: () => void };

const openBtn = "min-h-10 whitespace-nowrap rounded-lg border border-purple-200 px-4 text-sm font-semibold text-purple-700 transition-colors hover:bg-purple-50 disabled:opacity-40";
const openLabel = (r?: ResultPublication) => (r?.canPublish ? "Publish" : r?.canSubmitReview ? "Review" : "Open");

function ClassRow({ classroom, examType, onOpen }: RowProps) {
    const { data, isError, refetch } = useGetResultPublicationQuery({ classroomId: classroom.id, examType }, { refetchOnMountOrArgChange: 30 });
    return (
        <tr className="hover:bg-gray-50">
            <td className="px-6 py-4">
                <p className="text-sm font-semibold text-gray-800">{classroom.name}</p>
                <p className="text-xs text-gray-500">{classroom.classTeacher?.fullName ?? "No class teacher"}</p>
            </td>
            {isError ? (
                <td colSpan={3} className="px-6 py-4 text-sm text-gray-600">Status didn&apos;t load. <button onClick={() => refetch()} className="font-semibold text-purple-600 hover:underline">Try again</button></td>
            ) : !data ? (
                <td colSpan={3} className="px-6 py-4 text-sm text-gray-500">Loading…</td>
            ) : (
                <>
                    <td className="px-6 py-4 text-sm tabular-nums text-gray-700">{marksText(data)}</td>
                    <td className="px-6 py-4"><PhaseBadge phase={data.phase} /></td>
                    <td className="px-6 py-4 text-sm text-gray-600">{nextText(data)}</td>
                </>
            )}
            <td className="px-6 py-4 text-right"><button onClick={onOpen} disabled={!data} className={openBtn}>{openLabel(data)}<span className="sr-only"> results for {classroom.name}</span></button></td>
        </tr>
    );
}

function ClassEntry({ classroom, examType, onOpen }: RowProps) {
    const { data, isError, refetch } = useGetResultPublicationQuery({ classroomId: classroom.id, examType }, { refetchOnMountOrArgChange: 30 });
    return (
        <li className="flex items-center gap-3 px-4 py-4 sm:px-6">
            <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <p className="text-sm font-semibold text-gray-800">{classroom.name}</p>
                    {data && <PhaseBadge phase={data.phase} />}
                </div>
                {isError ? (
                    <p className="mt-1 text-sm text-gray-600">Status didn&apos;t load. <button onClick={() => refetch()} className="min-h-10 font-semibold text-purple-600">Try again</button></p>
                ) : !data ? (
                    <p className="mt-1 text-sm text-gray-500">Loading…</p>
                ) : (
                    <>
                        <p className="mt-1 text-sm text-gray-600">Marks complete: {marksText(data).replace(/^All/, "all")}</p>
                        <p className="text-sm text-gray-500">{nextText(data)}</p>
                    </>
                )}
            </div>
            <button onClick={onOpen} disabled={!data} className={openBtn}>{openLabel(data)}<span className="sr-only"> results for {classroom.name}</span></button>
        </li>
    );
}

// ─── One class: review, publish or schedule, withdraw ──────────────────

function ResultDialog({ classroom, examType, onClose }: { classroom: ClassroomSummary; examType: ResultExamType; onClose: () => void }) {
    const { data, isError, refetch } = useGetResultPublicationQuery({ classroomId: classroom.id, examType }, { refetchOnMountOrArgChange: true });
    const { data: profile } = useGetPrincipalProfileQuery();
    const [submitReview, submitState] = useSubmitResultReviewMutation();
    const [publish, publishState] = usePublishResultsMutation();
    const [withdraw, withdrawState] = useWithdrawResultsMutation();
    const busy = submitState.isLoading || publishState.isLoading || withdrawState.isLoading;

    const [when, setWhen] = useState<"now" | "later">("now");
    const [time, setTime] = useState("");
    const [timeIssue, setTimeIssue] = useState<string | null>(null);
    const [confirmWithdraw, setConfirmWithdraw] = useState(false);

    const exam = EXAMS.find((e) => e.value === examType)?.label ?? "";
    const args = { classroomId: classroom.id, examType };
    const entryOpen = Boolean(examType === "HALF_YEARLY" ? profile?.halfYearlyMarksEntryEnabled : profile?.finalMarksEntryEnabled);

    const handleSubmitReview = async () => {
        try {
            await submitReview(args).unwrap();
            toast.success(`${classroom.name} moved to review. Students can't see it yet.`);
        } catch (err) {
            toast.error(apiErrorMessage(err, "The results weren't moved to review. Try again in a moment."));
        }
    };

    const handlePublish = async () => {
        let scheduledAt: string | undefined;
        if (when === "later") {
            const d = new Date(time);
            if (!time || Number.isNaN(d.getTime())) return setTimeIssue("Choose a date and time.");
            if (d.getTime() <= Date.now()) return setTimeIssue("That time has passed. Choose a later one.");
            scheduledAt = d.toISOString();
        }
        try {
            await publish({ ...args, ...(scheduledAt && { scheduledAt }) }).unwrap();
            toast.success(scheduledAt ? `${classroom.name} results will be released on ${dateTimeText(scheduledAt)}.` : `${classroom.name} results published.`);
            onClose();
        } catch (err) {
            toast.error(apiErrorMessage(err, "The results weren't published. Try again in a moment."));
        }
    };

    const handleWithdraw = async () => {
        try {
            await withdraw(args).unwrap();
            toast.success(`${classroom.name} results are back in draft. Students can't see them.`);
            setConfirmWithdraw(false);
        } catch (err) {
            toast.error(apiErrorMessage(err, "The results weren't taken back to draft. Try again in a moment."));
        }
    };

    const secondary = "min-h-10 rounded-lg bg-gray-100 px-5 text-sm font-semibold text-gray-700 hover:bg-gray-200 disabled:opacity-50";
    const primary = "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-purple-600 px-5 text-sm font-semibold text-white hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-50";
    const danger = "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-red-600 px-5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50";
    const spinner = busy && <Loader2 size={16} className="motion-safe:animate-spin" />;
    const missing = data ? data.marks.totalStudents - data.marks.completeStudents : 0;

    return (
        <ModalShell label={`${exam} results for ${classroom.name}`} onClose={onClose}>
            <div className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
                <div className="flex shrink-0 items-start justify-between gap-3 border-b border-gray-200 p-4 sm:p-6">
                    <div className="min-w-0">
                        <h2 className="text-xl font-bold text-gray-800 sm:text-2xl">{classroom.name}</h2>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-gray-500">
                            <span>{exam} results{data ? `, ${data.session}` : ""}</span>
                            {data && <PhaseBadge phase={data.phase} />}
                        </div>
                    </div>
                    <button onClick={onClose} aria-label="Close" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg hover:bg-gray-100"><X size={22} className="text-gray-600" /></button>
                </div>

                <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4 sm:p-6">
                    {isError ? (
                        <div className="py-10 text-center text-gray-500">
                            <p>The status of these results didn&apos;t load. Try again in a moment.</p>
                            <button onClick={() => refetch()} className="mt-3 min-h-10 text-sm font-semibold text-purple-600 hover:underline">Try again</button>
                        </div>
                    ) : !data ? (
                        <div className="flex justify-center py-12" role="status" aria-label="Loading results"><Loader2 className="text-purple-600 motion-safe:animate-spin" /></div>
                    ) : (
                        <>
                            <p className="text-sm text-gray-700">
                                {data.phase === "PUBLISHED" ? <>Students can see these results.{data.publishedAt ? <> Published on <strong>{dateTimeText(data.publishedAt)}</strong>.</> : null} To correct something, withdraw them, fix the marks, then publish again.</>
                                    : data.phase === "SCHEDULED" ? <>Students will see these results on <strong>{data.scheduledAt ? dateTimeText(data.scheduledAt) : "the chosen date"}</strong>. To change the time, cancel the release and publish again.</>
                                        : data.phase === "IN_REVIEW" ? <>These results are with you for review. Students can&apos;t see them until you publish.</>
                                            : data.canSubmitReview ? <>Every mark is entered. Move the results to review, then publish them.</>
                                                : <>Students can&apos;t see these results. They can go to review once every mark is entered.</>}
                            </p>

                            {data.phase === "IN_REVIEW" && (
                                <fieldset>
                                    <legend className="text-sm font-semibold text-gray-800">When should students see them?</legend>
                                    <div className="mt-2 space-y-1">
                                        {([["now", "Straight away"], ["later", "At a date and time I choose"]] as const).map(([value, label]) => (
                                            <label key={value} className="flex min-h-10 cursor-pointer items-center gap-3 text-sm text-gray-700">
                                                <input type="radio" name="release" checked={when === value} onChange={() => { setWhen(value); setTimeIssue(null); }} className="h-4 w-4 accent-purple-600" />
                                                {label}
                                            </label>
                                        ))}
                                    </div>
                                    {when === "later" && (
                                        <div className="mt-1 pl-7">
                                            <input
                                                type="datetime-local"
                                                aria-label="Release date and time"
                                                aria-invalid={!!timeIssue}
                                                min={toLocalInput(new Date())}
                                                value={time}
                                                onChange={(e) => { setTime(e.target.value); setTimeIssue(null); }}
                                                className="min-h-10 w-full max-w-xs rounded-lg border border-gray-200 px-3 text-sm text-gray-700 focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500"
                                            />
                                            {timeIssue && <p role="alert" className="mt-1 text-sm text-red-600">{timeIssue}</p>}
                                        </div>
                                    )}
                                </fieldset>
                            )}

                            {entryOpen && data.phase !== "DRAFT" && (
                                <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-800">
                                    <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                                    <span>{exam} marks entry is still open, so teachers can change marks after you publish. You can close it on the Home page.</span>
                                </p>
                            )}

                            <section aria-label="Marks">
                                <h3 className="text-sm font-semibold text-gray-800">Marks</h3>
                                {data.marks.totalSubjects === 0 ? (
                                    <p className="mt-1 text-sm text-gray-600">This class has no subjects yet. Add them from the class&apos;s settings on the Home page.</p>
                                ) : data.marks.totalStudents === 0 ? (
                                    <p className="mt-1 text-sm text-gray-600">This class has no active students.</p>
                                ) : data.marks.isComplete ? (
                                    <p className="mt-1 flex items-center gap-2 text-sm text-green-700"><CheckCircle size={16} className="shrink-0" /> Complete for all {studentsWord(data.marks.totalStudents)} in {data.marks.totalSubjects} {data.marks.totalSubjects === 1 ? "subject" : "subjects"}.</p>
                                ) : (
                                    <>
                                        <p className="mt-1 text-sm text-gray-600">
                                            {studentsWord(missing)} of {data.marks.totalStudents} still {missing === 1 ? "has" : "have"} marks missing.
                                            {data.phase !== "DRAFT" && " They won't see a report card until those are entered."}
                                        </p>
                                        <ul className="mt-2 divide-y divide-gray-100 border-y border-gray-100">
                                            {data.marks.incomplete.map((s) => (
                                                <li key={s.studentId} className="py-2.5 text-sm">
                                                    <p className="font-medium text-gray-800">{s.classRoll != null && <span className="font-normal text-gray-500">Roll {s.classRoll} · </span>}{s.fullName}</p>
                                                    <p className="text-gray-500">{s.missingSubjects.length === data.marks.totalSubjects ? "No subject is complete" : `Missing: ${s.missingSubjects.join(", ")}`}</p>
                                                </li>
                                            ))}
                                        </ul>
                                        {missing > data.marks.incomplete.length && <p className="mt-2 text-sm text-gray-500">And {missing - data.marks.incomplete.length} more.</p>}
                                    </>
                                )}
                            </section>
                        </>
                    )}
                </div>

                {data && (
                    <div className="shrink-0 border-t border-gray-200 bg-gray-50 p-4 sm:px-6">
                        {confirmWithdraw ? (
                            <>
                                <p className="mb-3 text-sm text-gray-700">
                                    {data.phase === "PUBLISHED" ? "Students will lose access to these results until you publish them again." : data.phase === "SCHEDULED" ? "The release is cancelled and the results go back to draft." : "The results go back to draft. You can move them to review again later."}
                                </p>
                                <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                                    <button onClick={() => setConfirmWithdraw(false)} disabled={busy} className={secondary}>Keep as it is</button>
                                    <button onClick={handleWithdraw} disabled={busy} className={danger}>{spinner}{data.phase === "PUBLISHED" ? "Withdraw results" : data.phase === "SCHEDULED" ? "Cancel release" : "Back to draft"}</button>
                                </div>
                            </>
                        ) : (
                            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                                {data.phase === "DRAFT" ? (
                                    <>
                                        <button onClick={onClose} className={secondary}>Close</button>
                                        <button onClick={handleSubmitReview} disabled={!data.canSubmitReview || busy} className={primary}>{spinner}Move to review</button>
                                    </>
                                ) : data.phase === "IN_REVIEW" ? (
                                    <>
                                        <button onClick={() => setConfirmWithdraw(true)} disabled={busy} className={secondary}>Back to draft</button>
                                        <button onClick={handlePublish} disabled={busy} className={primary}>{spinner}{when === "later" ? "Schedule release" : "Publish now"}</button>
                                    </>
                                ) : (
                                    <>
                                        <button onClick={() => setConfirmWithdraw(true)} disabled={busy} className="min-h-10 rounded-lg border border-red-200 bg-white px-5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">{data.phase === "SCHEDULED" ? "Cancel release" : "Withdraw"}</button>
                                        <button onClick={onClose} className={secondary}>Close</button>
                                    </>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </ModalShell>
    );
}
