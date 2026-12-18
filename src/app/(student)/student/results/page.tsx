"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import Link from "next/link";
import { CalendarClock, CheckCircle2, Clock, Download, FileImage, FileText, History, Loader2 } from "lucide-react";
import {
    type ReportCardExamStatus,
    type StudentReportCard,
    type StudentReportCardEntry,
    useGetReportCardForQuery,
    useGetReportCardQuery,
    useListReportCardsQuery,
    useGetExamsQuery,
    useGetProfileQuery,
    type StudentExam,
} from "@/redux/api/studentApi";
import { daysFromToday, paginate, relativeDay } from "@/components/student/helpers";
import Pagination from "@/components/student/Pagination";
import { publishedMarks } from "@/components/student/publishedMarks";
import { apiErrorMessage } from "@/lib/apiError";
import { dateTimeText } from "@/lib/dates";

const EXAMS = [
    { key: "HALF_YEARLY", label: "Half Yearly Exam" },
    { key: "FINAL", label: "Final Exam" },
] as const;

type Exams = StudentReportCard["exams"];

const entryKey = (entry: { session: string; classroomId: string }) => `${entry.session}|${entry.classroomId}`;

/** Release status in words, e.g. "Half yearly published, final not yet". */
function releaseInWords(exams: Exams) {
    const halfYearly = exams.HALF_YEARLY.released;
    const final = exams.FINAL.released;
    if (halfYearly && final) return "Half yearly and final published";
    if (halfYearly) return "Half yearly published, final not yet";
    if (final) return "Final published, half yearly not yet";
    const next = scheduledExam(exams);
    if (next) return `${next.label} results on ${dateTimeText(next.at)}`;
    return "Not published yet";
}

/** The exam whose results come out next, when the principal has set a time. */
function scheduledExam(exams: Exams | undefined) {
    return EXAMS.flatMap(({ key, label }) => {
        const status = exams?.[key];
        return status?.status === "SCHEDULED" && status.scheduledAt ? [{ label: label.replace(" Exam", ""), at: status.scheduledAt }] : [];
    }).sort((a, b) => a.at.localeCompare(b.at))[0];
}

const safeFilePart = (value: string) => value.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "");

const formatDate = (dateStr: string) =>
    new Date(dateStr).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

export default function StudentResultsPage() {
    // Everything is refetched on every visit, so a result released since the last visit shows up.
    const list = useListReportCardsQuery(undefined, { refetchOnMountOrArgChange: true });
    const entries = list.data ?? [];
    const [pickedKey, setPickedKey] = useState<string | null>(null);
    const picked = entries.find((entry) => entryKey(entry) === pickedKey) ?? entries.find((entry) => entry.isCurrent) ?? entries[0];

    // The current card comes from the original endpoint, so it loads alongside the list (and still
    // works if the list can't be loaded). Earlier cards come from the session-and-class endpoint.
    const showingCurrent = !picked || picked.isCurrent;
    const currentCard = useGetReportCardQuery(undefined, { refetchOnMountOrArgChange: true, skip: !showingCurrent });
    const pastCard = useGetReportCardForQuery(
        { session: picked?.session ?? "", classroomId: picked?.classroomId ?? "" },
        { refetchOnMountOrArgChange: true, skip: showingCurrent },
    );
    const card = showingCurrent ? currentCard : pastCard;
    const data = card.currentData;
    const isLoading = !data && (card.isFetching || card.isLoading);
    const isError = card.isError && !card.isFetching;

    const [downloading, setDownloading] = useState(false);
    const fileBase = data ? `Report-Card-${safeFilePart(data.studentName)}-${safeFilePart(data.classroomName)}-${data.session}` : "Report-Card";

    const downloadPdf = async () => {
        const path = showingCurrent
            ? "/student/report-card/pdf"
            : `/student/report-cards/${encodeURIComponent(picked.session)}/${encodeURIComponent(picked.classroomId)}/pdf`;
        setDownloading(true);
        try {
            const response = await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}${path}`, {
                headers: { Authorization: `Bearer ${localStorage.getItem("accessToken") ?? ""}` },
            });
            if (!response.ok) {
                const body = await response.json().catch(() => null);
                throw { data: body };
            }
            saveBlob(await response.blob(), `${fileBase}.pdf`);
            toast.success("Report card downloaded as a PDF.");
        } catch (error) {
            toast.error(apiErrorMessage(error, "The PDF couldn't be prepared. Try again in a moment, or download the image instead."));
        } finally {
            setDownloading(false);
        }
    };

    const downloadImage = () => {
        if (!data?.svg) return;
        saveBlob(new Blob([data.svg], { type: "image/svg+xml;charset=utf-8" }), `${fileBase}.svg`);
        toast.success("Report card downloaded as an image.");
    };

    const shown = data ?? picked;
    const subtitle = shown ? `${shown.classroomName} · Session ${shown.session}` : "Your report card for the current session";
    // While a card loads, the list already knows its release status.
    const exams = data?.exams ?? picked?.exams;
    const next = scheduledExam(exams);

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-3xl font-bold text-slate-800">My Results</h1>
                <p className="text-slate-500">{subtitle}</p>
            </div>

            <UpcomingExams />

            {entries.length > 0 && <ReportCardPicker entries={entries} selectedKey={picked ? entryKey(picked) : null} onSelect={setPickedKey} />}

            {isError ? (
                <div role="alert" className="rounded-xl border bg-white p-10 text-center">
                    <p className="text-red-500 text-sm">Failed to load this report card. It might be a temporary problem — try again in a moment.</p>
                    <button
                        onClick={() => card.refetch()}
                        className="min-h-10 mt-4 inline-flex items-center space-x-2 bg-white border-2 border-purple-600 text-purple-600 px-4 py-2 rounded-lg hover:bg-purple-50 transition-colors text-sm font-bold"
                    >
                        Try again
                    </button>
                </div>
            ) : (
                <>
                    {/* Release status for each exam */}
                    <div className="grid gap-4 sm:grid-cols-2">
                        {EXAMS.map((exam) => (
                            <ExamStatusCard key={exam.key} label={exam.label} status={exams?.[exam.key]} loading={!exams} />
                        ))}
                    </div>

                    {isLoading ? (
                        <div className="flex justify-center rounded-xl border bg-white p-12">
                            <Loader2 className="animate-spin text-purple-600" aria-label="Loading report card" />
                        </div>
                    ) : data?.available && data.svg ? (
                        <section className="overflow-hidden rounded-xl border-t-4 border-purple-500 bg-white shadow-lg">
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 p-6">
                                <div>
                                    <h2 className="text-xl font-bold text-slate-800">Report Card</h2>
                                    {data.issuedOn && <p className="text-sm text-slate-500">Last updated {formatDate(data.issuedOn)}</p>}
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    <button
                                        onClick={downloadPdf}
                                        disabled={downloading}
                                        className="inline-flex min-h-10 items-center space-x-2 bg-purple-600 text-white px-4 py-2 rounded-lg hover:bg-purple-700 transition-all shadow-md hover:shadow-lg text-sm font-medium disabled:opacity-60"
                                    >
                                        {downloading ? <Loader2 size={16} className="shrink-0 animate-spin" /> : <Download size={16} className="shrink-0" />}
                                        <span>{downloading ? "Preparing PDF..." : "Download PDF"}</span>
                                    </button>
                                    <button
                                        onClick={downloadImage}
                                        className="inline-flex min-h-10 items-center space-x-2 bg-white border-2 border-purple-600 text-purple-600 px-4 py-2 rounded-lg hover:bg-purple-50 transition-colors text-sm font-bold"
                                    >
                                        <FileImage size={16} className="shrink-0" />
                                        <span>Download Image</span>
                                    </button>
                                </div>
                            </div>
                            <div className="overflow-x-auto bg-slate-100 p-3 sm:p-5">
                                <div
                                    role="img"
                                    aria-label={`Report card for ${data.studentName}, ${data.classroomName}, ${data.session}`}
                                    className="mx-auto min-w-[640px] max-w-5xl bg-white shadow-md [&>svg]:block [&>svg]:h-auto [&>svg]:w-full"
                                    dangerouslySetInnerHTML={{ __html: data.svg }}
                                />
                            </div>
                        </section>
                    ) : (
                        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
                            <Clock size={40} className="mx-auto mb-3 text-slate-300" />
                            <p className="font-semibold text-slate-700">
                                {showingCurrent ? "No result has been published yet" : `No result was published for ${picked.classroomName} in ${picked.session}`}
                            </p>
                            <p className="mt-1 text-sm text-slate-500">
                                {next
                                    ? `Your ${next.label} report card will be here on ${dateTimeText(next.at)}.`
                                    : "A report card appears once every mark is entered and the principal has published the results."}
                            </p>
                        </div>
                    )}
                </>
            )}

            <PublishedExamResults />
            <MarksByClass />
        </div>
    );
}

/** Every report card the student has, across classes and sessions. Picking one shows it below. */
function ReportCardPicker({ entries, selectedKey, onSelect }: { entries: StudentReportCardEntry[]; selectedKey: string | null; onSelect: (key: string) => void }) {
    return (
        <section aria-labelledby="report-cards-heading" className="rounded-xl border-t-4 border-purple-500 bg-white shadow-md">
            <div className="flex items-center space-x-3 border-b border-gray-100 p-6">
                <div className="bg-purple-50 p-2 rounded-lg text-purple-600">
                    <History size={22} />
                </div>
                <div>
                    <h2 id="report-cards-heading" className="text-xl font-bold text-slate-800">Your Report Cards</h2>
                    <p className="text-sm text-slate-500">Every class and session you have results in. Choose one to view it.</p>
                </div>
            </div>
            <ul className="divide-y divide-gray-100">
                {entries.map((entry) => {
                    const key = entryKey(entry);
                    const active = key === selectedKey;
                    const anyReleased = entry.exams.HALF_YEARLY.released || entry.exams.FINAL.released;
                    return (
                        <li key={key}>
                            <button
                                type="button"
                                onClick={() => onSelect(key)}
                                aria-pressed={active}
                                className={`flex min-h-14 w-full flex-wrap items-center justify-between gap-x-4 gap-y-1 px-6 py-3 text-left transition-colors ${active ? "bg-purple-50" : "hover:bg-slate-50"}`}
                            >
                                <span className="min-w-0">
                                    <span className="flex flex-wrap items-center gap-2">
                                        <span className={`font-semibold ${active ? "text-purple-800" : "text-slate-800"}`}>{entry.session} · {entry.classroomName}</span>
                                        {entry.isCurrent && <span className="rounded-full bg-purple-100 px-2 py-0.5 text-xs font-semibold text-purple-700">Current</span>}
                                    </span>
                                    <span className="mt-0.5 flex items-center gap-1.5 text-sm text-slate-500">
                                        {anyReleased ? <CheckCircle2 size={14} className="shrink-0 text-emerald-600" /> : <Clock size={14} className="shrink-0 text-slate-400" />}
                                        {releaseInWords(entry.exams)}
                                    </span>
                                </span>
                                <span className={`text-sm font-semibold ${active ? "text-purple-700" : "text-slate-500"}`}>{active ? "Showing" : "View"}</span>
                            </button>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}

const formatExamDate = (dateStr: string) => new Date(dateStr).toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" });

/** Upcoming exams with eligibility and admit cards. Shown only when something is scheduled. */
function UpcomingExams() {
    const { data: exams = [] } = useGetExamsQuery();
    const [page, setPage] = useState(1);
    const upcoming = exams.filter((e) => daysFromToday(e.examDate) >= 0).sort((a, b) => a.examDate.localeCompare(b.examDate));
    const { pageCount, current, pageRows } = paginate(upcoming, page);
    if (upcoming.length === 0) return null;
    const next = upcoming[0];
    return (
        <section aria-labelledby="upcoming-heading" className="rounded-xl border-t-4 border-purple-500 bg-white shadow-md">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 p-6">
                <div className="flex items-center space-x-3">
                    <div className="bg-purple-50 p-2 rounded-lg text-purple-600">
                        <CalendarClock size={22} />
                    </div>
                    <div>
                        <h2 id="upcoming-heading" className="text-xl font-bold text-slate-800">Upcoming Exams</h2>
                        <p className="text-sm text-slate-500">
                            Next: <span className="font-semibold text-slate-700">{next.name}</span>, {next.subject}, {formatExamDate(next.examDate)} <span className="font-semibold text-purple-700">({relativeDay(next.examDate)})</span>
                        </p>
                    </div>
                </div>
                <Link href="/student/admit-cards" className="inline-flex min-h-10 items-center text-sm font-medium text-purple-600 hover:text-purple-800">Admit Cards</Link>
            </div>
            <ExamList exams={pageRows} mode="upcoming" />
            <Pagination total={upcoming.length} page={current} pageCount={pageCount} onPage={setPage} accent="purple" />
        </section>
    );
}

/** Per-exam result sheets the school has published, newest first. Shown only when there are any. */
function PublishedExamResults() {
    const { data: exams = [] } = useGetExamsQuery();
    const [page, setPage] = useState(1);
    const published = exams.filter((e) => e.result).sort((a, b) => b.examDate.localeCompare(a.examDate));
    const { pageCount, current, pageRows } = paginate(published, page);
    if (published.length === 0) return null;
    return (
        <section aria-labelledby="exam-results-heading" className="rounded-xl border-t-4 border-purple-500 bg-white shadow-md">
            <div className="flex items-center space-x-3 border-b border-gray-100 p-6">
                <div className="bg-purple-50 p-2 rounded-lg text-purple-600">
                    <FileText size={22} />
                </div>
                <div>
                    <h2 id="exam-results-heading" className="text-xl font-bold text-slate-800">Exam Results</h2>
                    <p className="text-sm text-slate-500">Result sheets published for individual exams</p>
                </div>
            </div>
            <ExamList exams={pageRows} mode="results" />
            <Pagination total={published.length} page={current} pageCount={pageCount} onPage={setPage} accent="purple" />
        </section>
    );
}

function Eligibility({ exam }: { exam: StudentExam }) {
    return exam.submissionOpen ? (
        <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 uppercase tracking-wide">Eligible</span>
    ) : (
        <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-red-100 text-red-800 uppercase tracking-wide">Ineligible</span>
    );
}

function ExamAction({ exam, mode }: { exam: StudentExam; mode: "upcoming" | "results" }) {
    if (mode === "results" && exam.result) {
        return (
            <a href={exam.result.fileUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center justify-center space-x-2 bg-white border-2 border-purple-600 text-purple-600 px-4 py-2 rounded-lg hover:bg-purple-50 transition-colors text-sm font-bold">
                <FileText size={16} />
                <span>View Result</span>
            </a>
        );
    }
    if (mode === "upcoming" && exam.admitCard) {
        return (
            <a href={exam.admitCard.fileUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center justify-center space-x-2 bg-purple-600 text-white px-4 py-2 rounded-lg hover:bg-purple-700 transition-colors text-sm font-medium">
                <Download size={16} />
                <span>Admit Card</span>
            </a>
        );
    }
    return <span className="text-slate-500 text-sm italic">{mode === "upcoming" ? "Admit card not available yet" : "Not Published"}</span>;
}

/** Stacked rows on phones and tablets, a table from lg up (the sidebar takes room from md). */
function ExamList({ exams, mode }: { exams: StudentExam[]; mode: "upcoming" | "results" }) {
    return (
        <>
            <ul className="divide-y divide-gray-100 lg:hidden">
                {exams.map((exam) => (
                    <li key={exam.id} className="space-y-2 px-6 py-4">
                        <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                                <p className="font-semibold text-slate-800">{exam.name}</p>
                                <p className="text-sm text-slate-500">{exam.subject}</p>
                            </div>
                            {mode === "upcoming" && <Eligibility exam={exam} />}
                        </div>
                        <p className="text-sm text-slate-600">{formatExamDate(exam.examDate)}</p>
                        <div className="[&>a]:w-full"><ExamAction exam={exam} mode={mode} /></div>
                    </li>
                ))}
            </ul>
            <table className="hidden w-full lg:table">
                <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                        <th className="px-6 py-3 text-left text-sm font-bold text-slate-700 uppercase tracking-wider">Exam Name</th>
                        <th className="px-6 py-3 text-left text-sm font-bold text-slate-700 uppercase tracking-wider">Subject</th>
                        <th className="px-6 py-3 text-left text-sm font-bold text-slate-700 uppercase tracking-wider">Exam Date</th>
                        {mode === "upcoming" && <th className="px-6 py-3 text-center text-sm font-bold text-slate-700 uppercase tracking-wider">Eligibility</th>}
                        <th className="px-6 py-3 text-center text-sm font-bold text-slate-700 uppercase tracking-wider">{mode === "upcoming" ? "Admit Card" : "Result"}</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                    {exams.map((exam) => (
                        <tr key={exam.id} className="hover:bg-purple-50/30 transition-colors">
                            <td className="px-6 py-3 font-semibold text-slate-800">{exam.name}</td>
                            <td className="px-6 py-3 text-sm text-slate-600">{exam.subject}</td>
                            <td className="px-6 py-3 text-sm text-slate-600">{formatExamDate(exam.examDate)}</td>
                            {mode === "upcoming" && <td className="px-6 py-3 text-center"><Eligibility exam={exam} /></td>}
                            <td className="px-6 py-3 text-center"><ExamAction exam={exam} mode={mode} /></td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </>
    );
}

/** Marks by class and session, for the current and every earlier class. Unpublished exam marks are left out. */
function MarksByClass() {
    const { data: profile } = useGetProfileQuery();
    const { data: reportCards } = useListReportCardsQuery();
    const history = publishedMarks(profile?.marksByClass, reportCards);
    if (history.length === 0) return null;
    return (
        <section aria-labelledby="marks-heading" className="rounded-xl border-t-4 border-emerald-500 bg-white shadow-md">
            <div className="flex items-center space-x-3 border-b border-gray-100 p-6">
                <div className="bg-emerald-50 p-2 rounded-lg text-emerald-600">
                    <History size={22} />
                </div>
                <div>
                    <h2 id="marks-heading" className="text-xl font-bold text-slate-800">Marks by Class</h2>
                    <p className="text-sm text-slate-500">Published scores, for this and earlier classes</p>
                </div>
            </div>
            <ul className="divide-y divide-gray-100">
                {history.map((h) => (
                    <li key={h.key} className="px-6 py-4">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                            <p className="font-semibold text-slate-800">{h.className}</p>
                            <p className="text-sm text-slate-500">Session {h.session}</p>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-2">
                            {h.marks.map((m) => (
                                <span key={m.id} title={`${m.exam.subject.name}, ${m.exam.name}`} className="rounded bg-slate-100 px-2 py-1 text-xs text-slate-700">
                                    {m.exam.subject.name} ({m.exam.name}): <span className="font-semibold">{m.score}</span>
                                </span>
                            ))}
                        </div>
                    </li>
                ))}
            </ul>
        </section>
    );
}

/** What a student should know about one exam's results. */
function statusText(status: ReportCardExamStatus) {
    if (status.released) return "Result published";
    if (status.status === "SCHEDULED" && status.scheduledAt) return `Releases on ${dateTimeText(status.scheduledAt)}`;
    if (status.status === "IN_REVIEW") return "The school is reviewing the results";
    if (status.status === "PUBLISHED") return "Published for your class. Some of your marks are still to be entered.";
    return "Result not published yet";
}

/** One exam's release status: published, when it comes out, or how many subjects are ready. */
function ExamStatusCard({ label, status, loading }: { label: string; status?: ReportCardExamStatus; loading: boolean }) {
    const released = !!status?.released;
    const scheduled = status?.status === "SCHEDULED";
    const ready = status && status.totalSubjects > 0 ? Math.round((status.completedSubjects / status.totalSubjects) * 100) : 0;
    return (
        <div className={`flex items-center gap-4 rounded-xl border-t-4 bg-white p-5 shadow-md ${released ? "border-emerald-500" : scheduled ? "border-purple-500" : "border-slate-300"}`}>
            <div className={`rounded-full p-2.5 ${released ? "bg-emerald-50 text-emerald-600" : scheduled ? "bg-purple-50 text-purple-600" : "bg-slate-100 text-slate-500"}`}>
                {released ? <CheckCircle2 size={22} /> : scheduled ? <CalendarClock size={22} /> : <Clock size={22} />}
            </div>
            <div className="min-w-0 flex-1">
                <p className="font-bold text-slate-800">{label}</p>
                {loading || !status ? (
                    <span aria-hidden="true" className="mt-1 block h-4 w-32 rounded bg-slate-100 animate-pulse" />
                ) : (
                    <>
                        <p className={`text-sm ${released ? "text-emerald-700" : scheduled ? "font-medium text-purple-700" : "text-slate-500"}`}>{statusText(status)}</p>
                        {!status.complete && status.totalSubjects > 0 && (
                            <>
                                <span
                                    role="meter"
                                    aria-label={`${label}: subjects with marks entered`}
                                    aria-valuemin={0}
                                    aria-valuemax={status.totalSubjects}
                                    aria-valuenow={status.completedSubjects}
                                    className="mt-2 block h-2 w-full max-w-xs overflow-hidden rounded-full bg-slate-100"
                                >
                                    <span className="block h-full rounded-full bg-purple-500" style={{ width: `${ready}%` }} />
                                </span>
                                <p className="mt-1 text-xs text-slate-500">
                                    Marks entered for {status.completedSubjects} of {status.totalSubjects} subjects
                                </p>
                            </>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}

function saveBlob(blob: Blob, fileName: string) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
