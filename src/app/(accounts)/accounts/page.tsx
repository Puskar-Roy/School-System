"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BookOpen, Users, Settings, Search, Loader2, ChevronRight, X, School, CalendarClock, AlertTriangle, Check } from "lucide-react";
import {
    useGetClassroomsWithFeesQuery,
    useSearchStudentsFeesQuery,
    type ClassroomWithFees,
    type StudentFeeRecord,
} from "@/redux/api/accountsApi";
import { Tooltip } from "@/components/ui/tooltip";
import { todayLocal } from "@/lib/dates";
import { Pill, PillRow, SearchField } from "@/components/accounts/controls";
import { dateOnly } from "@/components/accounts/helpers";
import { FeeSettingsDialog } from "./feeForms";

// ─── Levels ────────────────────────────────────────────────────────

const LEVELS = ['Pre-Primary', 'Primary', 'Middle School', 'High School', 'Senior Secondary', 'Other'] as const;
type Level = (typeof LEVELS)[number];
type LevelFilter = "all" | Level;

// The level a grade belongs to. Pre-primary covers Nursery, LKG, UKG and KG.
function levelOf(grade: string): Level {
    const g = grade.trim().toLowerCase();
    if (/^(nursery|pre|kg|lkg|ukg)/.test(g)) return 'Pre-Primary';
    const num = parseInt(g.match(/\d+/)?.[0] ?? "", 10);
    if (Number.isNaN(num)) return 'Other';
    if (num <= 5) return 'Primary';
    if (num <= 8) return 'Middle School';
    if (num <= 10) return 'High School';
    return 'Senior Secondary';
}

const feesNotSet = (c: ClassroomWithFees) => !(c.tuitionFees > 0);
const shortDate = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });


export default function AccountantHomePage() {
    const { data: classrooms = [], isLoading, isError, refetch } = useGetClassroomsWithFeesQuery();
    const [settingsFor, setSettingsFor] = useState<ClassroomWithFees | null>(null);

    const [level, setLevel] = useState<LevelFilter>("all");
    const [query, setQuery] = useState("");
    const [onlyNotSet, setOnlyNotSet] = useState(false);

    const totalStudents = classrooms.reduce((sum, c) => sum + (c.totalStudents ?? 0), 0);
    const notSet = classrooms.filter(feesNotSet);

    // The soonest annual-fee end date from today on, and how many classes share it.
    const today = todayLocal();
    const upcoming = classrooms.map((c) => dateOnly(c.annualFeeExpiryDate)).filter((d) => d && d >= today).sort();
    const nextExpiry = upcoming[0];
    const nextExpiryCount = upcoming.filter((d) => d === nextExpiry).length;

    // The server lists classes in school order (pre-primary first, then Class 1 to 12); filtering keeps that order.
    const q = query.trim().toLowerCase();
    const matches = classrooms
        .filter((c) => !onlyNotSet || feesNotSet(c))
        .filter((c) => !q || c.className.toLowerCase().includes(q) || `${c.grade}${c.section}`.toLowerCase().includes(q.replace(/\s+/g, "")));
    const levelCounts = new Map<Level, number>();
    for (const c of matches) levelCounts.set(levelOf(c.grade), (levelCounts.get(levelOf(c.grade)) ?? 0) + 1);

    const changeFilter = (fn: () => void) => fn();

    // One grid of class cards in school order, as before; the level pills, search and toggle narrow it.
    const shown = level === "all" ? matches : matches.filter((c) => levelOf(c.grade) === level);

    const clearFilters = () => changeFilter(() => { setQuery(""); setLevel("all"); setOnlyNotSet(false); });

    return (
        <div className="space-y-8">
            {/* Title on the left; the student search sits beside it, at the same height */}
            <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
                <div>
                    <h1 className="text-3xl font-bold text-gray-800">Fee Management</h1>
                    <p className="text-gray-500 mt-1">Manage fees for all classrooms</p>
                    <p className="mt-1 text-sm font-medium text-gray-500">
                        {new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                    </p>
                </div>
                <div className="w-full lg:max-w-md">
                    <StudentFinder />
                </div>
            </div>

            {/* Fees at a glance: one panel, four figures */}
            <section aria-label="Fees at a glance" className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-gray-100 bg-gray-100 shadow-sm xl:grid-cols-4">
                <GlanceCard icon={<School size={20} />} tone="amber" label="Classes" loading={isLoading}>
                    {classrooms.length.toLocaleString("en-IN")}
                </GlanceCard>
                <GlanceCard icon={<Users size={20} />} tone="blue" label="Students" loading={isLoading}>
                    {totalStudents.toLocaleString("en-IN")}
                </GlanceCard>
                <GlanceCard icon={<AlertTriangle size={20} />} tone={notSet.length === 0 ? "green" : "red"} label="Classes without a tuition fee" loading={isLoading}>
                    {notSet.length === 0 ? (
                        <span className="text-green-600">None</span>
                    ) : (
                        <>
                            <span className="text-red-600">{notSet.length.toLocaleString("en-IN")}</span>
                            <button
                                type="button"
                                onClick={() => changeFilter(() => { setOnlyNotSet(true); setLevel("all"); })}
                                className="ml-3 align-middle text-sm font-semibold text-amber-700 hover:underline"
                            >
                                Show them
                            </button>
                        </>
                    )}
                </GlanceCard>
                <GlanceCard icon={<CalendarClock size={20} />} tone="purple" label="Next annual fee end date" loading={isLoading}>
                    {nextExpiry ? (
                        <>
                            <span className="text-2xl">{shortDate(nextExpiry)}</span>
                            <span className="mt-0.5 block text-sm font-normal text-gray-500">for {nextExpiryCount} {nextExpiryCount === 1 ? "class" : "classes"}</span>
                        </>
                    ) : (
                        <span className="text-2xl text-gray-500">None set</span>
                    )}
                </GlanceCard>
            </section>

            {/* Filters */}
            {!isLoading && !isError && classrooms.length > 0 && (
                <div className="bg-white rounded-xl shadow-sm p-4 border border-gray-100 space-y-3">
                    <div className="flex flex-wrap items-center gap-3">
                        <SearchField id="fee-class-search" label="Search classes" value={query} onChange={(v) => changeFilter(() => setQuery(v))} placeholder="Search by class, for example 7B" className="flex-1 min-w-[200px] max-w-md" />
                        <button
                            type="button"
                            aria-pressed={onlyNotSet}
                            onClick={() => changeFilter(() => setOnlyNotSet(!onlyNotSet))}
                            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg border text-sm font-semibold transition-colors ${onlyNotSet ? "bg-orange-100 border-orange-300 text-orange-800" : "bg-white border-gray-200 text-gray-700 hover:bg-gray-50"}`}
                        >
                            {onlyNotSet && <Check size={15} aria-hidden="true" />}
                            Fees not set
                            <span className={`text-xs font-bold ${onlyNotSet ? "text-orange-700" : "text-gray-500"}`}>{notSet.length}</span>
                        </button>
                    </div>
                    <PillRow label="Filter by level">
                        <Pill active={level === "all"} onClick={() => changeFilter(() => setLevel("all"))} count={matches.length}>All levels</Pill>
                        {LEVELS.filter((l) => levelCounts.has(l) || l === level).map((l) => (
                            <Pill key={l} active={level === l} onClick={() => changeFilter(() => setLevel(l))} count={levelCounts.get(l) ?? 0}>{l}</Pill>
                        ))}
                    </PillRow>
                </div>
            )}

            {/* Classroom Grid */}
            {isLoading ? (
                <div className="text-center py-20 text-gray-500">Loading classrooms...</div>
            ) : isError ? (
                <div className="text-center py-20 text-gray-500">
                    <p className="font-medium text-gray-700">Classes couldn&apos;t be loaded.</p>
                    <p className="text-sm mt-1">It might be a temporary problem — try again in a moment.</p>
                    <button type="button" onClick={() => refetch()} className="mt-4 px-5 py-2 bg-amber-500 text-white rounded-lg hover:bg-amber-600 transition-colors font-medium shadow-md">
                        Try again
                    </button>
                </div>
            ) : classrooms.length === 0 ? (
                <div className="text-center py-20 text-gray-500">
                    <p className="font-medium text-gray-700">No classes yet.</p>
                    <p className="text-sm mt-1">The principal creates classes. Once they exist, you can set their fees here.</p>
                </div>
            ) : shown.length === 0 ? (
                <div className="text-center py-16 text-gray-500">
                    <p className="font-medium text-gray-700">No classes match.</p>
                    <p className="text-sm mt-1">Try another search or level, or clear the filters.</p>
                    <button type="button" onClick={clearFilters} className="mt-4 px-5 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 transition-colors font-medium">
                        Clear filters
                    </button>
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                    {shown.map((classroom) => (
                        <ClassCard key={classroom.classroomId} classroom={classroom} onSettings={() => setSettingsFor(classroom)} />
                    ))}
                </div>
            )}

            <FeeSettingsDialog classroom={settingsFor} onClose={() => setSettingsFor(null)} onSaved={() => refetch()} />
        </div>
    );
}

// ─── Pieces ────────────────────────────────────────────────────────

const GLANCE_TONES = {
    amber: { bar: "border-amber-500", icon: "bg-amber-50 text-amber-600" },
    blue: { bar: "border-blue-500", icon: "bg-blue-50 text-blue-600" },
    green: { bar: "border-green-500", icon: "bg-green-50 text-green-600" },
    red: { bar: "border-red-500", icon: "bg-red-50 text-red-600" },
    purple: { bar: "border-purple-500", icon: "bg-purple-50 text-purple-600" },
} as const;

function GlanceCard({ icon, tone, label, loading, children }: { icon: React.ReactNode; tone: keyof typeof GLANCE_TONES; label: string; loading: boolean; children: React.ReactNode }) {
    const t = GLANCE_TONES[tone];
    return (
        <div className="bg-white p-4 sm:p-5">
            <div className="flex items-start gap-2.5">
                <div aria-hidden="true" className={`shrink-0 p-2 rounded-lg ${t.icon}`}>{icon}</div>
                <p className="text-sm font-medium text-gray-600">{label}</p>
            </div>
            <div className="mt-2 text-2xl sm:text-3xl font-bold text-gray-800">{loading ? <span aria-hidden="true" className="inline-block h-8 w-16 rounded bg-gray-100 animate-pulse align-middle" /> : children}</div>
        </div>
    );
}

function ClassCard({ classroom, onSettings }: { classroom: ClassroomWithFees; onSettings: () => void }) {
    const level = levelOf(classroom.grade);
    const notSet = feesNotSet(classroom);
    return (
        <div className="block group">
            <div className="bg-white rounded-xl shadow-md overflow-hidden border-t-4 border-amber-500 transition-all duration-300 hover:shadow-xl hover:-translate-y-1 relative h-full">
                <div className="p-6">
                    <div className="flex justify-between items-start mb-4">
                        <div className="p-3 rounded-lg bg-gray-50 text-amber-700 group-hover:bg-amber-500 group-hover:text-white transition-colors duration-300">
                            <BookOpen size={24} />
                        </div>
                        <Tooltip content="Fee Settings" side="left">
                        <button
                            type="button"
                            onClick={onSettings}
                            aria-label={`Fee settings for ${classroom.className}`}
                            className="relative z-10 p-1.5 rounded-lg bg-gray-100 text-gray-600 hover:bg-amber-100 hover:text-amber-700 transition-colors"
                        >
                            <Settings size={16} />
                        </button>
                        </Tooltip>
                    </div>

                    <h3 className="text-xl font-bold text-gray-800 mb-1">
                        {/* The link stretches over the whole card; the settings button sits above it. */}
                        <Link href={`/accounts/student/${classroom.classroomId}`} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-amber-500 after:rounded-xl">
                            {classroom.className}
                        </Link>
                    </h3>
                    <div className="mb-4 flex flex-wrap items-center gap-2">
                        <p className="text-amber-700 font-medium text-sm">{level === "Other" ? classroom.grade : level}</p>
                        {notSet && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-orange-100 text-orange-700 text-[11px] font-bold">
                                <AlertTriangle size={11} aria-hidden="true" /> Fees not set
                            </span>
                        )}
                    </div>

                    <div className="space-y-3 pt-4 border-t border-gray-100">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center text-gray-600 text-sm">
                                <Users size={16} className="mr-2 text-gray-500" />
                                <span>{classroom.totalStudents} {classroom.totalStudents === 1 ? "Student" : "Students"}</span>
                            </div>
                        </div>
                        <div className="bg-gray-50 rounded-lg p-3 space-y-2">
                            <div className="flex justify-between items-center text-sm">
                                <span className="text-gray-600">Tuition Fees</span>
                                {classroom.tuitionFees > 0
                                    ? <span className="font-bold text-amber-600">₹{classroom.tuitionFees}</span>
                                    : <span className="font-semibold text-orange-600">Not set</span>}
                            </div>
                            <div className="flex justify-between items-center text-sm">
                                <span className="text-gray-600">Late Fees</span>
                                <span className="font-bold text-red-600">₹{classroom.lateFees}</span>
                            </div>
                            <div className="flex justify-between items-center text-sm">
                                <span className="text-gray-600">Annual Charges</span>
                                <span className="font-bold text-purple-600">₹{classroom.annualCharges}</span>
                            </div>
                            <div className="flex justify-between items-center text-sm">
                                <span className="text-gray-600">Annual Until</span>
                                {classroom.annualFeeExpiryDate
                                    ? <span className="font-semibold text-slate-600 whitespace-nowrap">{shortDate(classroom.annualFeeExpiryDate)}</span>
                                    : <span className="font-semibold text-slate-500">Not set</span>}
                            </div>
                            <div className="flex justify-between items-center text-sm">
                                <span className="text-gray-600">Other Fees</span>
                                <span className="font-semibold text-slate-500">Apply by month</span>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="bg-gray-50 px-6 py-3 border-t border-gray-100 flex justify-center items-center">
                    <span className="text-amber-700 text-sm font-semibold">
                        Click to view students
                    </span>
                </div>
            </div>
        </div>
    );
}

// ─── Find a student ────────────────────────────────────────────────

const FINDER_LIMIT = 8;

/** Search every class at once and jump straight to a student's fee page. */
function StudentFinder() {
    const [text, setText] = useState("");
    const [query, setQuery] = useState("");
    const [open, setOpen] = useState(false);
    const boxRef = useRef<HTMLDivElement>(null);
    // Wait for a pause in typing before searching.
    useEffect(() => {
        const t = setTimeout(() => setQuery(text.trim()), 300);
        return () => clearTimeout(t);
    }, [text]);
    // A click or tap outside the search closes its results.
    useEffect(() => {
        if (!open) return;
        const onDown = (e: MouseEvent | TouchEvent) => {
            if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
        };
        document.addEventListener("mousedown", onDown);
        document.addEventListener("touchstart", onDown);
        return () => {
            document.removeEventListener("mousedown", onDown);
            document.removeEventListener("touchstart", onDown);
        };
    }, [open]);

    const ready = query.length >= 2;
    const { data: results = [], isFetching, isError, refetch } = useSearchStudentsFeesQuery({ query }, { skip: !ready });
    const shown = results.slice(0, FINDER_LIMIT);
    const waiting = text.trim().length >= 2 && (text.trim() !== query || isFetching);
    const showPanel = open && text.trim().length > 0;

    const note = "px-4 py-3 text-sm text-gray-500";

    return (
        <div ref={boxRef} className="relative">
            <label htmlFor="find-student-search" className="mb-1.5 block text-sm font-semibold text-gray-700">Find a student</label>
            <div className="relative">
                <Search size={18} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                <input
                    id="find-student-search"
                    type="text"
                    role="combobox"
                    aria-expanded={showPanel}
                    aria-controls="find-student-results"
                    autoComplete="off"
                    placeholder="Name or admission no., across all classes"
                    value={text}
                    onFocus={() => setOpen(true)}
                    onChange={(e) => { setText(e.target.value); setOpen(true); }}
                    onKeyDown={(e) => { if (e.key === "Escape") { setText(""); setOpen(false); } }}
                    className="h-11 w-full rounded-lg border border-gray-200 bg-white pl-10 pr-10 text-sm text-gray-900 shadow-sm outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500"
                />
                {text && (
                    <button type="button" onClick={() => { setText(""); setOpen(false); }} aria-label="Clear search" className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100">
                        <X size={16} aria-hidden="true" />
                    </button>
                )}
            </div>

            {showPanel && (
                <div id="find-student-results" className="absolute inset-x-0 top-full z-30 mt-2 max-h-[60dvh] overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-xl">
                    {text.trim().length < 2 ? (
                        <p className={note}>Keep typing: enter at least 2 letters.</p>
                    ) : waiting && shown.length === 0 ? (
                        <p className={`${note} flex items-center gap-2`}><Loader2 size={14} aria-hidden="true" className="animate-spin text-amber-500" />Searching...</p>
                    ) : isError ? (
                        <div className={`${note} flex flex-wrap items-center justify-between gap-3`}>
                            <p className="text-gray-700">The search didn&apos;t run. It might be a temporary problem — try again in a moment.</p>
                            <button type="button" onClick={() => refetch()} className="min-h-10 px-3 bg-amber-500 text-white text-sm rounded-lg hover:bg-amber-600 transition-colors">Try again</button>
                        </div>
                    ) : results.length === 0 ? (
                        <p className={note}>No student matches &ldquo;{query}&rdquo;. Check the spelling, or open the class below.</p>
                    ) : (
                        <>
                            <ul aria-label="Matching students" className={`divide-y divide-gray-100 ${waiting ? "opacity-60" : ""}`}>
                                {shown.map((s) => (
                                    <li key={s.studentId}>
                                        <Link href={`/accounts/student/${s.classroomId}/details/${s.studentId}`} className="flex items-center gap-3 px-4 py-3 hover:bg-amber-50 transition-colors">
                                            <span aria-hidden="true" className="w-9 h-9 shrink-0 rounded-full bg-amber-100 flex items-center justify-center text-amber-700 font-bold text-sm">
                                                {s.fullName.charAt(0)}
                                            </span>
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate text-sm font-semibold text-gray-800">{s.fullName}</span>
                                                <span className="block truncate text-xs text-gray-500">{s.classroomName ?? "Class not set"} · Class roll {s.classRoll ?? "not set"}</span>
                                                <span className="mt-1 block sm:hidden"><MonthStatus s={s} /></span>
                                            </span>
                                            <span className="hidden sm:block"><MonthStatus s={s} /></span>
                                            <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-gray-400" />
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                            {results.length > FINDER_LIMIT && (
                                <p className={`${note} border-t border-gray-100`}>Showing {FINDER_LIMIT} of {results.length.toLocaleString("en-IN")} matches. Type more of the name to narrow it down.</p>
                            )}
                        </>
                    )}
                </div>
            )}
        </div>
    );
}

/** This month's fee status for a search result: a word, so it never relies on colour alone. */
function MonthStatus({ s }: { s: StudentFeeRecord }) {
    const [label, cls] = s.isPaid
        ? ["Paid this month", "bg-green-100 text-green-700"]
        : s.paidAmount > 0
            ? ["Part paid", "bg-amber-100 text-amber-700"]
            : ["Not paid this month", "bg-red-100 text-red-700"];
    return <span className={`inline-flex shrink-0 items-center whitespace-nowrap px-2.5 py-0.5 rounded-full text-xs font-bold ${cls}`}>{label}</span>;
}
