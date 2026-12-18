"use client";

import Link from "next/link";
import { MessageSquare, Users, BookOpen, ArrowLeft, FileText, ExternalLink } from "lucide-react";
import { useGetDashboardQuery, useGetMessageRecipientsQuery } from "@/redux/api/studentApi";
import { useGetAnnouncementsQuery, useGetClassroomTeachersQuery } from "@/redux/api/operationsApi";
import { shortDate } from "@/components/student/helpers";

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");

export default function ClassroomPage() {
    const { data: dashboard, isLoading, isError, refetch } = useGetDashboardQuery();

    const classroom = dashboard?.classroom;
    const classroomId = classroom?.id ?? "";

    const annQ = useGetAnnouncementsQuery(classroomId, { skip: !classroomId });
    const teachersQ = useGetClassroomTeachersQuery(classroomId, { skip: !classroomId });
    const { data: recipients = [] } = useGetMessageRecipientsQuery();

    const announcements = [...(annQ.data ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const teachers = [...(teachersQ.data ?? [])].sort((a, b) => Number(b.isClassTeacher) - Number(a.isClassTeacher) || a.fullName.localeCompare(b.fullName));
    // Teachers come from the classroom; messaging needs their user id, which the recipients list carries. Match on name.
    const recipientFor = (name: string) => recipients.find((r) => r.name === name)?.id;
    const listsLoading = isLoading || (!!classroomId && (annQ.isLoading || teachersQ.isLoading));

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div className="flex items-center space-x-4">
                    <h1 className="text-3xl font-bold text-slate-800">Classroom</h1>
                </div>
                <div className="text-sm text-slate-500 font-medium">
                    {classroom?.name ?? "—"}
                </div>
            </div>

            {isError && (
                <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                    <span>Failed to load your classroom. It might be a temporary problem — try again in a moment.</span>
                    <button onClick={() => refetch()} className="min-h-10 rounded-lg bg-white px-3 py-1.5 font-semibold text-red-700 border border-red-200 hover:bg-red-100 transition-colors">
                        Try again
                    </button>
                </div>
            )}

            {/* Class Info Banner */}
            <div className="bg-blue-600 rounded-xl shadow-md p-6 text-white relative overflow-hidden">
                <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 pointer-events-none"></div>

                {isLoading ? (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 relative z-10">
                        {[0, 1, 2].map((i) => (
                            <div key={i} className="h-16 bg-white/10 rounded-lg animate-pulse" />
                        ))}
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 relative z-10">
                        <div className="flex items-center space-x-4">
                            <div className="bg-white/20 p-3 rounded-lg backdrop-blur-sm">
                                <Users size={24} />
                            </div>
                            <div>
                                <p className="text-sm text-blue-100 font-medium">Class Teacher</p>
                                <p className="font-bold text-lg">{classroom?.classTeacher ?? "—"}</p>
                            </div>
                        </div>
                        {/* <div className="flex items-center space-x-4">
                            <div className="bg-white/20 p-3 rounded-lg backdrop-blur-sm">
                                <Users size={24} />
                            </div>
                            <div>
                                <p className="text-sm text-blue-100 font-medium">Total Students</p>
                                <p className="font-bold text-lg">{classroom?.studentCount ?? "—"}</p>
                            </div>
                        </div> */}
                        <div className="flex items-center space-x-4">
                            <div className="bg-white/20 p-3 rounded-lg backdrop-blur-sm">
                                <BookOpen size={24} />
                            </div>
                            <div>
                                <p className="text-sm text-blue-100 font-medium">Subjects</p>
                                <p className="font-bold text-lg">{classroom?.subjectCount ?? "—"}</p>
                            </div>
                        </div>
                        <div className="flex items-center space-x-4">
                            <div className="bg-white/20 p-3 rounded-lg backdrop-blur-sm">
                                <Users size={24} />
                            </div>
                            <div>
                                <p className="text-sm text-blue-100 font-medium">Teachers</p>
                                <p className="font-bold text-lg">{listsLoading ? "…" : teachers.length || "—"}</p>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Cards Grid - Responsive Layout */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {/* Teacher Announcements Card */}
                <Link href={`/student/classroom/announcements?classroomId=${classroom?.id ?? ''}`} className="group h-full">
                    <div className="bg-white rounded-xl shadow-md hover:shadow-lg transition-all duration-300 border-t-4 border-blue-500 h-full">
                        <div className="p-6">
                            <div className="flex items-center justify-between mb-4">
                                <div className="bg-blue-50 p-3 rounded-lg text-blue-600 group-hover:bg-blue-100 transition-colors">
                                    <MessageSquare size={24} />
                                </div>
                                <div className="text-slate-300 group-hover:text-blue-500 transform group-hover:translate-x-1 transition-all duration-300">
                                    <ArrowLeft size={20} className="rotate-180" />
                                </div>
                            </div>
                            <h2 className="text-lg font-bold text-slate-800 mb-1 group-hover:text-blue-700 transition-colors">Announcements</h2>
                            <p className="text-slate-500 text-sm">Updates from your teachers</p>
                        </div>
                    </div>
                </Link>

                {/* Student Message Section Card */}
                <Link href="/student/classroom/messages" className="group h-full">
                    <div className="bg-white rounded-xl shadow-md hover:shadow-lg transition-all duration-300 border-t-4 border-emerald-500 h-full">
                        <div className="p-6">
                            <div className="flex items-center justify-between mb-4">
                                <div className="bg-emerald-50 p-3 rounded-lg text-emerald-600 group-hover:bg-emerald-100 transition-colors">
                                    <MessageSquare size={24} />
                                </div>
                                <div className="text-slate-300 group-hover:text-emerald-500 transform group-hover:translate-x-1 transition-all duration-300">
                                    <ArrowLeft size={20} className="rotate-180" />
                                </div>
                            </div>
                            <h2 className="text-lg font-bold text-slate-800 mb-1 group-hover:text-emerald-700 transition-colors">Messages</h2>
                            <p className="text-slate-500 text-sm">Contact teachers & principal</p>
                        </div>
                    </div>
                </Link>
            </div>

            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
                {/* Latest announcements */}
                <div className="bg-white rounded-xl shadow-md border-t-4 border-blue-500 lg:col-span-2">
                    <div className="p-6 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center space-x-3">
                            <div className="bg-blue-50 p-2 rounded-lg text-blue-600">
                                <MessageSquare size={22} />
                            </div>
                            <div>
                                <h2 className="text-xl font-bold text-slate-800">Latest Announcements</h2>
                                <p className="text-sm text-slate-500">Posted by your teachers</p>
                            </div>
                        </div>
                        <Link href={`/student/classroom/announcements?classroomId=${classroomId}`} className="inline-flex min-h-10 items-center text-sm font-medium text-blue-600 hover:text-blue-800">
                            All Announcements
                        </Link>
                    </div>
                    <div className="px-6 py-2">
                        {listsLoading ? (
                            <div aria-hidden="true" className="space-y-3 py-4">
                                {[0, 1, 2].map((i) => <div key={i} className="h-14 w-full rounded-lg bg-slate-100 animate-pulse" />)}
                            </div>
                        ) : annQ.isError ? (
                            <p className="text-center py-6 text-sm text-red-500">Announcements couldn&apos;t be loaded. It might be a temporary problem — try again in a moment.</p>
                        ) : announcements.length === 0 ? (
                            <p className="text-center py-6 text-sm text-slate-500">No announcements yet. When a teacher posts one, it appears here.</p>
                        ) : (
                            <ul className="divide-y divide-gray-100">
                            {announcements.slice(0, 4).map((a) => (
                                <li key={a.id} className="py-4">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="font-bold text-slate-800">{a.teacher.fullName}</p>
                                            <p className="text-sm font-medium text-blue-600/80">{a.title}</p>
                                        </div>
                                        <time dateTime={a.createdAt} className="shrink-0 text-xs font-medium text-slate-500">{shortDate(a.createdAt)}</time>
                                    </div>
                                    <p className="mt-2 line-clamp-2 whitespace-pre-line text-sm leading-relaxed text-slate-600">{a.content}</p>
                                    {a.fileUrl && (
                                        <a
                                            href={a.fileUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="mt-3 inline-flex min-h-10 items-center space-x-2 bg-white border border-slate-200 hover:border-blue-300 hover:bg-blue-50 rounded-lg px-3 py-2 text-xs transition-colors"
                                        >
                                            <FileText size={16} className="text-blue-500" />
                                            <span className="text-slate-600 font-medium">Download Attachment</span>
                                            <ExternalLink size={14} className="text-slate-500" />
                                        </a>
                                    )}
                                </li>
                            ))}
                            </ul>
                        )}
                    </div>
                </div>

                {/* Teachers of the class, with a link to message each one */}
                <div className="bg-white rounded-xl shadow-md border-t-4 border-emerald-500">
                    <div className="p-6 border-b border-gray-100 flex items-center space-x-3">
                        <div className="bg-emerald-50 p-2 rounded-lg text-emerald-600">
                            <Users size={22} />
                        </div>
                        <h2 className="text-xl font-bold text-slate-800">Your Teachers</h2>
                    </div>
                    <div className="p-6">
                        {listsLoading ? (
                            <div aria-hidden="true" className="space-y-3">
                                {[0, 1, 2].map((i) => <div key={i} className="h-10 w-full rounded-lg bg-slate-100 animate-pulse" />)}
                            </div>
                        ) : teachers.length === 0 ? (
                            <p className="text-center py-4 text-sm text-slate-500">No teachers are assigned to your class yet.</p>
                        ) : (
                            <ul className="divide-y divide-gray-100">
                                {teachers.map((t) => {
                                    const userId = recipientFor(t.fullName);
                                    return (
                                        <li key={t.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                                            <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-sm font-bold text-emerald-700">
                                                {initials(t.fullName)}
                                            </span>
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate text-sm font-semibold text-slate-800">{t.fullName}</span>
                                                <span className="block truncate text-xs text-slate-500">{t.isClassTeacher ? "Class Teacher" : t.designation ?? "Teacher"}</span>
                                            </span>
                                            {userId && (
                                                <Link
                                                    href={`/student/classroom/messages?to=${encodeURIComponent(userId)}`}
                                                    aria-label={`Message ${t.fullName}`}
                                                    className="inline-flex min-h-10 shrink-0 items-center rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 transition-colors"
                                                >
                                                    Message
                                                </Link>
                                            )}
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
