"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
    ArrowLeft,
    MessageSquare,
    Filter,
    FileText,
    ExternalLink,
    Search,
    X,
} from "lucide-react";
import { useGetAnnouncementsQuery, useGetClassroomTeachersQuery } from "@/redux/api/operationsApi";
import { useGetDashboardQuery } from "@/redux/api/studentApi";
import { clock, groupByDay, paginate } from "@/components/student/helpers";
import Pagination from "@/components/student/Pagination";

const ALL_TEACHERS = "All Teachers";

function PageTitle() {
    return (
        <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
                <Link href="/student/classroom" className="flex min-h-10 items-center space-x-2 text-slate-500 hover:text-blue-600 transition-colors">
                    <ArrowLeft size={20} />
                    <span className="font-medium">Back</span>
                </Link>
                <div className="h-6 w-px bg-slate-300" />
                <h1 className="text-3xl font-bold text-slate-800">Teacher Announcements</h1>
            </div>
        </div>
    );
}

function AnnouncementsContent() {
    const searchParams = useSearchParams();
    // Always show the logged-in student's own classroom (works for direct links and
    // bookmarks too); the query parameter is only a fallback while the dashboard loads.
    const { data: dashboard, isLoading: dashboardLoading } = useGetDashboardQuery();
    const classroomId = dashboard?.classroom?.id ?? searchParams.get("classroomId") ?? "";

    const { data: announcementData, isLoading: announcementsQueryLoading, isError, refetch } = useGetAnnouncementsQuery(classroomId, {
        skip: !classroomId,
    });
    const announcementsLoading = dashboardLoading || announcementsQueryLoading;
    // Newest first.
    const announcements = [...(announcementData ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const { data: teachers = [] } = useGetClassroomTeachersQuery(classroomId, {
        skip: !classroomId,
    });

    const [selectedTeacher, setSelectedTeacher] = useState(ALL_TEACHERS);
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);

    // Anyone who has posted can be filtered on, as well as every teacher of the class.
    const teacherNames = [...new Set([...announcements.map((a) => a.teacher.fullName), ...teachers.map((t) => t.fullName)])].sort((a, b) => a.localeCompare(b));
    const countFor = (name: string) => announcements.filter((a) => a.teacher.fullName === name).length;

    const q = search.trim().toLowerCase();
    const filteredAnnouncements = announcements.filter(
        (a) =>
            (selectedTeacher === ALL_TEACHERS || a.teacher.fullName === selectedTeacher) &&
            (!q || [a.title, a.content, a.teacher.fullName].some((v) => v.toLowerCase().includes(q)))
    );
    const { pageCount, current, pageRows } = paginate(filteredAnnouncements, page);
    const groups = groupByDay(pageRows, (a) => a.createdAt);

    const pickTeacher = (name: string) => {
        setSelectedTeacher(name);
        setPage(1);
    };
    const updateSearch = (value: string) => {
        setSearch(value);
        setPage(1);
    };

    return (
        <>
            <PageTitle />

            {/* Announcements Section */}
            <div className="bg-white rounded-xl shadow-lg border-t-4 border-blue-500">
                <div className="p-6 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center space-x-3">
                        <div className="bg-blue-50 p-2 rounded-lg text-blue-600">
                            <MessageSquare size={24} />
                        </div>
                        <h2 className="text-xl font-bold text-slate-800">All Announcements</h2>
                    </div>
                    <div className="flex min-w-0 max-w-full flex-wrap items-center gap-3">
                        <div className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
                            <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                            <label htmlFor="announcement-search" className="sr-only">Search announcements</label>
                            <input
                                id="announcement-search"
                                type="search"
                                value={search}
                                onChange={(e) => updateSearch(e.target.value)}
                                onKeyDown={(e) => { if (e.key === "Escape") updateSearch(""); }}
                                placeholder="Search announcements"
                                className="w-full bg-slate-50 border border-slate-200 rounded-lg py-2.5 pl-9 pr-8 text-sm text-slate-700 placeholder:text-slate-500 focus:ring-2 focus:ring-blue-500 focus:outline-none transition-all hover:border-slate-300 [&::-webkit-search-cancel-button]:appearance-none"
                            />
                            {search && (
                                <button
                                    type="button"
                                    onClick={() => updateSearch("")}
                                    aria-label="Clear search"
                                    className="absolute right-1 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded text-slate-500 hover:bg-slate-200 hover:text-slate-700"
                                >
                                    <X size={14} aria-hidden="true" />
                                </button>
                            )}
                        </div>
                        <div className="flex min-w-0 max-w-full items-center space-x-3">
                            <Filter size={18} className="shrink-0 text-slate-500" />
                            <label htmlFor="announcement-teacher" className="sr-only">Filter by teacher</label>
                            <select
                                id="announcement-teacher"
                                value={selectedTeacher}
                                onChange={(e) => pickTeacher(e.target.value)}
                                className="min-w-0 max-w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 text-sm text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none transition-all hover:border-slate-300"
                            >
                                <option value={ALL_TEACHERS}>{ALL_TEACHERS}{announcementsLoading ? "" : ` (${announcements.length})`}</option>
                                {teacherNames.map((name) => (
                                    <option key={name} value={name}>
                                        {name}{announcementsLoading ? "" : ` (${countFor(name)})`}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>
                </div>

                <div className="p-6 space-y-4">
                    {announcementsLoading ? (
                        <div className="text-center py-12">
                            <div className="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                            <p className="text-slate-500">Loading announcements...</p>
                        </div>
                    ) : isError ? (
                        <div className="text-center py-12">
                            <p className="text-red-500 text-sm">Failed to load announcements. It might be a temporary problem — try again in a moment.</p>
                            <button
                                onClick={() => refetch()}
                                className="min-h-10 mt-4 bg-white border border-slate-200 hover:border-blue-300 hover:bg-blue-50 rounded-lg px-4 py-2 text-sm font-medium text-slate-700 transition-colors"
                            >
                                Try again
                            </button>
                        </div>
                    ) : !classroomId ? (
                        <div className="text-center py-12">
                            <p className="text-slate-500 font-medium">You aren&apos;t in a classroom yet.</p>
                        </div>
                    ) : filteredAnnouncements.length === 0 ? (
                        <div className="text-center py-12">
                            <div className="bg-slate-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 text-slate-300">
                                <MessageSquare size={32} />
                            </div>
                            <p className="text-slate-500 font-medium">
                                {announcements.length === 0
                                    ? "No announcements yet."
                                    : q
                                      ? `No announcements match “${search.trim()}”.`
                                      : `No announcements from ${selectedTeacher}`}
                            </p>
                            {announcements.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => { updateSearch(""); pickTeacher(ALL_TEACHERS); }}
                                    className="min-h-10 mt-4 bg-white border border-slate-200 hover:border-blue-300 hover:bg-blue-50 rounded-lg px-4 py-2 text-sm font-medium text-slate-700 transition-colors"
                                >
                                    Show all announcements
                                </button>
                            )}
                        </div>
                    ) : (
                        groups.map((group) => (
                            <section key={group.label} aria-label={group.label} className="space-y-4">
                                <h3 className="rounded-lg bg-slate-50 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">{group.label}</h3>
                                {group.items.map((announcement) => (
                                    <div
                                        key={announcement.id}
                                        className="group border border-slate-100 rounded-xl p-5 hover:bg-slate-50 transition-all duration-200 hover:shadow-sm"
                                    >
                                        <div className="flex items-start justify-between gap-3 mb-3">
                                            <div className="min-w-0">
                                                <h4 className="font-bold text-slate-800">{announcement.teacher.fullName}</h4>
                                                <p className="text-sm font-medium text-blue-600/80">{announcement.title}</p>
                                            </div>
                                            <time dateTime={announcement.createdAt} className="shrink-0 text-xs font-medium text-slate-500">{clock(announcement.createdAt)}</time>
                                        </div>
                                        <p className="text-slate-600 text-sm leading-relaxed mb-4 whitespace-pre-line">{announcement.content}</p>

                                        {announcement.fileUrl && (
                                            <div className="flex flex-wrap gap-3">
                                                <a
                                                    href={announcement.fileUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="flex min-h-10 items-center space-x-2 bg-white border border-slate-200 hover:border-blue-300 hover:bg-blue-50 rounded-lg px-3 py-2 text-xs transition-colors group/att"
                                                >
                                                    <FileText size={16} className="text-blue-500" />
                                                    <span className="text-slate-600 font-medium group-hover/att:text-blue-700">Download Attachment</span>
                                                    <ExternalLink size={14} className="text-slate-500 group-hover/att:text-blue-500" />
                                                </a>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </section>
                        ))
                    )}
                </div>
                {!announcementsLoading && !isError && classroomId && (
                    <Pagination total={filteredAnnouncements.length} page={current} pageCount={pageCount} onPage={setPage} />
                )}
            </div>
        </>
    );
}

export default function AnnouncementsPage() {
    return (
        <div className="space-y-6">
            <Suspense fallback={<PageTitle />}>
                <AnnouncementsContent />
            </Suspense>
        </div>
    );
}
