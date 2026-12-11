"use client";

import { useMemo, useState } from "react";
import { Mail, Phone, RefreshCw, Search, SearchX } from "lucide-react";
import { useGetAllTeachersQuery, type TeacherSummary } from "@/redux/api/principalApi";
import { FilterPills, Pager, StatCard, paginate } from "@/components/principal/helpers";

type Filter = "all" | "class" | "subject" | "inactive";

const isActive = (t: TeacherSummary) => t.isActive && t.status !== "INACTIVE";

/** Subjects grouped under each class, e.g. "Class 7 - Section B: English, Literature". */
function subjectsByClass(t: TeacherSummary) {
    const map = new Map<string, string[]>();
    for (const s of t.subjects ?? []) {
        const list = map.get(s.classroomName) ?? [];
        if (!list.includes(s.subjectName)) list.push(s.subjectName);
        map.set(s.classroomName, list);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b, "en", { numeric: true }));
}

/** "Class 7 - Section A" -> "7A", "KG - Section B" -> "KG B". */
function shortClass(name: string) {
    const m = name.match(/^(?:class\s+)?(.+?)\s*-\s*section\s*(\w+)/i);
    if (!m) return name;
    return /^\d+$/.test(m[1]) ? `${m[1]}${m[2].toUpperCase()}` : `${m[1]} ${m[2].toUpperCase()}`;
}
function classRank(name: string) {
    const g = (name.match(/^(?:class\s+)?(\w+)/i)?.[1] ?? "").toUpperCase();
    const named: Record<string, number> = { NURSERY: -3, LKG: -2, KG: -2, UKG: -1 };
    if (g in named) return named[g];
    const n = Number.parseInt(g, 10);
    return Number.isFinite(n) ? n : 99;
}

/** Subjects by class, compact: one small tag per class, e.g. "7A English, Maths", in school order. */
function SubjectTags({ teacher }: { teacher: TeacherSummary }) {
    const groups = subjectsByClass(teacher).sort(([a], [b]) => classRank(a) - classRank(b) || a.localeCompare(b, "en", { numeric: true }));
    if (groups.length === 0) return <span className="text-sm text-gray-400">No subjects assigned</span>;
    return (
        <ul className="flex flex-wrap gap-1.5">
            {groups.map(([cls, subs]) => (
                <li key={cls} title={`${cls}: ${subs.join(", ")}`} className="rounded-md bg-gray-100 px-2 py-1 text-xs text-gray-700">
                    <span className="font-semibold text-gray-900">{shortClass(cls)}</span> {subs.join(", ")}
                </li>
            ))}
        </ul>
    );
}

function matches(t: TeacherSummary, q: string) {
    if (!q) return true;
    const hay = [t.fullName, t.employeeId, t.department, t.designation, t.email, ...(t.subjects ?? []).map((s) => s.subjectName)].filter(Boolean).join(" ").toLowerCase();
    return hay.includes(q);
}

export default function TeachersPage() {
    const { data: teachers = [], isLoading, isError, refetch, isFetching } = useGetAllTeachersQuery();
    const [filter, setFilter] = useState<Filter>("all");
    const [query, setQuery] = useState("");
    const [page, setPage] = useState(1);

    const sorted = useMemo(() => [...teachers].sort((a, b) => a.fullName.localeCompare(b.fullName)), [teachers]);

    const counts = useMemo(
        () => ({
            all: sorted.length,
            class: sorted.filter((t) => t.classTeacherOf).length,
            subject: sorted.filter((t) => !t.classTeacherOf && isActive(t)).length,
            inactive: sorted.filter((t) => !isActive(t)).length,
        }),
        [sorted]
    );

    const summary = useMemo(() => {
        const active = sorted.filter(isActive).length;
        const subjects = new Set(sorted.flatMap((t) => (t.subjects ?? []).map((s) => s.subjectName.trim().toLowerCase())));
        const classesCovered = new Set(sorted.flatMap((t) => (t.subjects ?? []).map((s) => s.classroomName)));
        return { total: sorted.length, active, classTeachers: counts.class, subjects: subjects.size, classesCovered: classesCovered.size };
    }, [sorted, counts.class]);

    if (isLoading) {
        return (
            <div className="flex items-center justify-center py-12">
                <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full motion-safe:animate-spin"></div>
                <span className="ml-3 text-gray-500">Loading teachers...</span>
            </div>
        );
    }

    if (isError) {
        return (
            <div className="bg-white rounded-xl shadow-sm border p-12 text-center">
                <p className="font-medium text-gray-800">Teachers couldn&apos;t be loaded.</p>
                <p className="mt-1 text-sm text-gray-500">It might be a temporary problem — try again in a moment.</p>
                <button onClick={() => refetch()} className="mt-4 rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700 transition-colors">Try again</button>
            </div>
        );
    }

    const q = query.trim().toLowerCase();
    const filtered = sorted.filter((t) => {
        if (filter === "class" && !t.classTeacherOf) return false;
        if (filter === "subject" && (t.classTeacherOf || !isActive(t))) return false;
        if (filter === "inactive" && isActive(t)) return false;
        return matches(t, q);
    });
    const { pageCount, current, pageRows } = paginate(filtered, page);

    const changeFilter = (f: Filter) => {
        setFilter(f);
        setPage(1);
    };
    const changeQuery = (v: string) => {
        setQuery(v);
        setPage(1);
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap justify-between items-center gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-800">Teachers ({teachers.length})</h1>
                    <p className="text-sm text-gray-500">Everyone teaching at the school, with their classes and subjects</p>
                </div>
                <button
                    type="button"
                    onClick={() => refetch()}
                    disabled={isFetching}
                    className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-medium text-gray-700 shadow-sm border border-gray-200 hover:bg-gray-50 transition disabled:opacity-60"
                >
                    <RefreshCw size={16} className={isFetching ? "motion-safe:animate-spin" : ""} />
                    Refresh
                </button>
            </div>

            {teachers.length === 0 ? (
                <div className="bg-white rounded-xl shadow-sm border p-12 text-center">
                    <p className="text-gray-500">No teachers found. Teachers appear here once their accounts are created.</p>
                </div>
            ) : (
                <>
                    <section aria-label="Teaching staff summary" className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-6">
                        <StatCard label="Teachers" value={summary.total.toLocaleString("en-IN")} note={`${summary.active} active`} />
                        <StatCard label="Class teachers" value={summary.classTeachers.toLocaleString("en-IN")} note="Lead a class section" />
                        <StatCard label="Subjects taught" value={summary.subjects.toLocaleString("en-IN")} note="Distinct subject names" />
                        <StatCard label="Classes covered" value={summary.classesCovered.toLocaleString("en-IN")} note="With at least one subject teacher" />
                    </section>

                    <div className="bg-white rounded-xl shadow-sm border overflow-hidden">
                        <div className="p-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex min-w-0 flex-1 items-center space-x-3">
                                <Search size={20} className="shrink-0 text-gray-400" />
                                <input
                                    type="text"
                                    aria-label="Search teachers"
                                    placeholder="Search by name, ID, subject or department..."
                                    value={query}
                                    onChange={(e) => changeQuery(e.target.value)}
                                    className="border-none outline-none text-gray-700 placeholder-gray-400 w-full min-w-0 sm:max-w-md"
                                />
                            </div>
                        </div>
                        <div className="p-4 border-b border-gray-100">
                            <FilterPills<Filter>
                                label="Show"
                                value={filter}
                                onChange={changeFilter}
                                options={[
                                    { value: "all", label: "All", count: counts.all },
                                    { value: "class", label: "Class teachers", count: counts.class },
                                    { value: "subject", label: "Subject teachers", count: counts.subject },
                                    { value: "inactive", label: "Inactive", count: counts.inactive },
                                ]}
                            />
                        </div>
                        {/* Phones and tablets: one stacked row per teacher */}
                        <ul className="divide-y divide-gray-100 lg:hidden">
                            {pageRows.map((teacher) => (
                                <li key={teacher.id} className="px-4 py-4 sm:px-6 space-y-2">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="font-semibold text-gray-800 break-words">{teacher.fullName}</p>
                                            <p className="text-sm text-gray-500">
                                                {teacher.employeeId}
                                                {(teacher.designation || teacher.department) && ` · ${[teacher.designation, teacher.department].filter(Boolean).join(", ")}`}
                                            </p>
                                        </div>
                                        <span className={`shrink-0 px-2 py-1 rounded-full text-xs font-bold ${isActive(teacher) ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                                            {isActive(teacher) ? 'ACTIVE' : 'INACTIVE'}
                                        </span>
                                    </div>
                                    {teacher.classTeacherOf && (
                                        <p className="text-sm"><span className="text-gray-500">Class teacher of </span><span className="font-semibold text-green-700">{teacher.classTeacherOf.name}</span></p>
                                    )}
                                    <SubjectTags teacher={teacher} />
                                    {(teacher.email || teacher.primaryContact) && (
                                        <div className="flex flex-wrap gap-x-4 text-sm text-gray-700">
                                            {teacher.email && (
                                                <a href={`mailto:${teacher.email}`} className="inline-flex min-h-10 min-w-0 items-center gap-2 hover:text-purple-600">
                                                    <Mail size={14} className="shrink-0 text-gray-400" />
                                                    <span className="truncate">{teacher.email}</span>
                                                </a>
                                            )}
                                            {teacher.primaryContact && (
                                                <a href={`tel:${teacher.primaryContact.replace(/\s+/g, "")}`} className="inline-flex min-h-10 items-center gap-2 hover:text-purple-600">
                                                    <Phone size={14} className="shrink-0 text-gray-400" />
                                                    {teacher.primaryContact}
                                                </a>
                                            )}
                                        </div>
                                    )}
                                </li>
                            ))}
                        </ul>

                        <div className="hidden lg:block">
                            <table className="w-full text-left">
                                <thead className="bg-gray-50 border-b whitespace-nowrap">
                                    <tr>
                                        <th className="p-4 font-semibold text-gray-600">Name</th>
                                        <th className="p-4 font-semibold text-gray-600">Contact</th>
                                        <th className="p-4 font-semibold text-gray-600">Class Teacher</th>
                                        <th className="p-4 font-semibold text-gray-600">Subjects by class</th>
                                        <th className="p-4 font-semibold text-gray-600">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {pageRows.map((teacher) => (
                                        <tr key={teacher.id} className="hover:bg-gray-50 align-top">
                                            <td className="p-4 font-medium text-gray-800">
                                                {teacher.fullName}
                                                <p className="text-xs font-normal text-gray-500">
                                                    <span className="font-mono">{teacher.employeeId}</span>
                                                    {(teacher.designation || teacher.department) && ` · ${[teacher.designation, teacher.department].filter(Boolean).join(", ")}`}
                                                </p>
                                            </td>
                                            <td className="p-4 text-sm text-gray-800">
                                                {!teacher.email && !teacher.primaryContact ? (
                                                    <span className="text-gray-400">—</span>
                                                ) : (
                                                    <div className="space-y-1">
                                                        {teacher.email && (
                                                            <a href={`mailto:${teacher.email}`} className="flex items-center gap-2 whitespace-nowrap hover:text-purple-600">
                                                                <Mail size={14} className="shrink-0 text-gray-400" />
                                                                {teacher.email}
                                                            </a>
                                                        )}
                                                        {teacher.primaryContact && (
                                                            <a href={`tel:${teacher.primaryContact.replace(/\s+/g, "")}`} className="flex items-center gap-2 hover:text-purple-600">
                                                                <Phone size={14} className="shrink-0 text-gray-400" />
                                                                {teacher.primaryContact}
                                                            </a>
                                                        )}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="p-4">
                                                {teacher.classTeacherOf ? (
                                                    <span className="px-2 py-1 bg-green-100 text-green-700 rounded-full text-xs font-bold whitespace-nowrap">
                                                        {teacher.classTeacherOf.name}
                                                    </span>
                                                ) : (
                                                    <span className="text-gray-400 text-sm">—</span>
                                                )}
                                            </td>
                                            <td className="p-4 max-w-md">
                                                <SubjectTags teacher={teacher} />
                                            </td>
                                            <td className="p-4">
                                                <span className={`px-2 py-1 rounded-full text-xs font-bold ${isActive(teacher) ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                                                    {isActive(teacher) ? 'ACTIVE' : 'INACTIVE'}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        {filtered.length === 0 && (
                            <div className="p-8 text-center text-gray-500">
                                <div className="flex flex-col items-center space-y-3">
                                    <SearchX size={48} className="text-gray-300" />
                                    <p className="font-medium">No teachers match</p>
                                    <button
                                        onClick={() => {
                                            changeQuery("");
                                            changeFilter("all");
                                        }}
                                        className="min-h-10 text-purple-600 hover:underline text-sm font-medium"
                                    >
                                        Show all teachers
                                    </button>
                                </div>
                            </div>
                        )}
                        <Pager total={filtered.length} page={current} pageCount={pageCount} onPage={setPage} noun="teachers" />
                    </div>
                </>
            )}
        </div>
    );
}
