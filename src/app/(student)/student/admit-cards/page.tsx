"use client";
import { useEffect, useRef, useState } from "react";
import { CalendarClock, Download, Eye, Loader2, X } from "lucide-react";
import { useGetAdmitCardsQuery, useGetUpcomingAdmitCardsQuery, type StudentAdmitCard } from "@/redux/api/studentApi";
import { dateTimeText } from "@/lib/dates";
import { longDate } from "@/components/student/helpers";

export default function StudentAdmitCardsPage() {
    const { data: cards = [], isLoading, isError, refetch } = useGetAdmitCardsQuery(undefined, { refetchOnMountOrArgChange: true });
    // Cards that are ready but held until a time the school chose.
    const { data: upcoming = [] } = useGetUpcomingAdmitCardsQuery(undefined, { refetchOnMountOrArgChange: true });
    const [preview, setPreview] = useState<StudentAdmitCard | null>(null);
    // Most recently issued first.
    const sorted = [...cards].sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-3xl font-bold text-slate-800">My Admit Cards</h1>
                <p className="text-slate-500">Generated admit cards are available here for preview and download.</p>
            </div>
            {upcoming.length > 0 && (
                <section aria-label="Admit cards to be released" className="divide-y divide-slate-100 rounded-xl border-t-4 border-purple-500 bg-white shadow-md">
                    {upcoming.map((card) => (
                        <div key={card.id} className="flex items-center gap-4 p-5">
                            <div className="rounded-lg bg-purple-50 p-2 text-purple-600"><CalendarClock size={22} /></div>
                            <div className="min-w-0">
                                <h2 className="font-bold text-slate-800">{card.examName}</h2>
                                <p className="text-sm text-slate-600">Your admit card is ready. It releases on <strong>{dateTimeText(card.releaseAt)}</strong>.</p>
                                {card.examDate && <p className="text-sm text-slate-500">Exam starts {longDate(card.examDate)}</p>}
                            </div>
                        </div>
                    ))}
                </section>
            )}
            {isLoading ? (
                <Loader2 className="animate-spin text-purple-600" aria-label="Loading admit cards" />
            ) : isError ? (
                <div role="alert" className="rounded-xl border bg-white p-10 text-center text-slate-500">
                    <p className="text-red-500">Failed to load admit cards. It might be a temporary problem — try again in a moment.</p>
                    <button
                        onClick={() => refetch()}
                        className="min-h-10 mt-4 rounded-lg border-2 border-purple-600 bg-white px-4 py-2 text-sm font-bold text-purple-600 transition-colors hover:bg-purple-50"
                    >
                        Try again
                    </button>
                </div>
            ) : sorted.length === 0 ? upcoming.length > 0 ? null : (
                <div className="rounded-xl border bg-white p-10 text-center text-slate-500">
                    <p>No admit card has been generated yet.</p>
                    <p className="mt-1 text-sm">Admit cards are usually issued about a week before an exam. Pending fees can hold one back.</p>
                </div>
            ) : (
                <div className="grid gap-5 md:grid-cols-2">
                    {sorted.map((card) => (
                        <article key={card.id} className="overflow-hidden rounded-xl border bg-white shadow-sm">
                            {card.svgUrl && (
                                <object data={card.svgUrl} type="image/svg+xml" className="h-72 w-full bg-slate-100">
                                    Admit card preview
                                </object>
                            )}
                            <div className="p-5">
                                <h2 className="font-bold text-slate-800">{card.examName}</h2>
                                {card.examDate && <p className="mt-1 text-sm text-slate-500">Exam starts {longDate(card.examDate)}</p>}
                                <p className="mt-1 text-sm text-slate-500">Issued {new Date(card.issuedAt).toLocaleDateString("en-IN")}</p>
                                <div className="mt-4 flex flex-wrap gap-3">
                                    <a
                                        href={card.fileUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700"
                                    >
                                        <Download size={16} />
                                        Download PDF
                                    </a>
                                    {card.svgUrl && (
                                        <button
                                            type="button"
                                            onClick={() => setPreview(card)}
                                            className="inline-flex min-h-10 items-center gap-2 rounded-lg border-2 border-purple-600 bg-white px-4 py-2 text-sm font-bold text-purple-600 transition-colors hover:bg-purple-50"
                                        >
                                            <Eye size={16} />
                                            Preview
                                            <span className="sr-only"> {card.examName} admit card</span>
                                        </button>
                                    )}
                                </div>
                            </div>
                        </article>
                    ))}
                </div>
            )}

            {preview && <PreviewModal card={preview} onClose={() => setPreview(null)} />}
        </div>
    );
}

function PreviewModal({ card, onClose }: { card: StudentAdmitCard; onClose: () => void }) {
    const onCloseRef = useRef(onClose);
    useEffect(() => { onCloseRef.current = onClose; });
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onCloseRef.current(); };
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, []);

    return (
        <div role="dialog" aria-modal="true" aria-label={`Admit card for ${card.examName}`} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm" onMouseDown={onClose}>
            <div className="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl" onMouseDown={(event) => event.stopPropagation()}>
                <div className="flex shrink-0 items-start justify-between gap-4 border-b p-5">
                    <div className="min-w-0">
                        <h2 className="truncate text-lg font-bold text-slate-900">{card.examName}</h2>
                        <p className="text-sm text-slate-500">Issued {longDate(card.issuedAt)}</p>
                    </div>
                    <button onClick={onClose} aria-label="Close admit card preview" className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"><X size={20} /></button>
                </div>
                <div className="min-h-0 flex-1 overflow-auto bg-slate-100 p-4">
                    {card.svgUrl && (
                        <object data={card.svgUrl} type="image/svg+xml" aria-label={`Admit card for ${card.examName}`} className="mx-auto block aspect-[1/1.414] w-full max-w-2xl rounded-lg bg-white shadow">
                            Admit card preview
                        </object>
                    )}
                </div>
                <div className="flex shrink-0 justify-end border-t p-4">
                    <a href={card.fileUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700">
                        <Download size={16} />
                        Download PDF
                    </a>
                </div>
            </div>
        </div>
    );
}
