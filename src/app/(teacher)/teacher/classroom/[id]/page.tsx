"use client";

import { use } from "react";
import { MessageSquare, Calendar, Users, ArrowLeft, BookOpen, FileSpreadsheet, Bell, Paperclip, Library } from "lucide-react";
import Link from "next/link";
import { useGetClassDetailsQuery, useGetTeacherClassesQuery } from "@/redux/api/teacherApi";
import { useGetAnnouncementsQuery } from "@/redux/api/operationsApi";

export default function TeacherClassroomPage({ params }: { params: Promise<{ id: string }> }) {
    const { id: classroomId } = use(params);

    const { data: myClasses = [] } = useGetTeacherClassesQuery();
    const { data: classDetails, isLoading, isError } = useGetClassDetailsQuery(classroomId);
    const annQ = useGetAnnouncementsQuery(classroomId);

    const isClassTeacher = myClasses.some(
        (cls) => cls.id === classroomId && cls.isClassTeacher
    );
    const mine = myClasses.find((cls) => cls.id === classroomId);
    const latest = [...(annQ.data ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 4);

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-3xl font-bold text-slate-800">Classroom Workspace</h1>
                    {(isClassTeacher || mine?.subjects.length) ? (
                        <p className="text-slate-500 mt-1">{isClassTeacher ? "You are the class teacher." : `You teach ${mine?.subjects.join(", ")}.`}</p>
                    ) : null}
                </div>
                {!isLoading && classDetails && (
                    <div className="flex flex-col items-end">
                        <span className="text-lg font-bold text-slate-800">{classDetails.className}</span>
                        <span className="text-sm text-emerald-600 font-medium">Section {classDetails.section}</span>
                    </div>
                )}
            </div>

            {isError && (
                <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                    This class couldn&apos;t be loaded. It might be a temporary problem — reload the page in a moment.
                </div>
            )}

            {/* Class Info Banner */}
            <div className="bg-emerald-700 rounded-lg shadow-md p-5 sm:p-6 text-white relative overflow-hidden">

                {isLoading ? (
                    <div className="relative z-10 grid grid-cols-1 md:grid-cols-3 gap-6">
                        {[0, 1, 2].map((i) => (
                            <div key={i} className="h-16 bg-white/10 rounded-xl animate-pulse" />
                        ))}
                    </div>
                ) : classDetails ? (
                    <div className="relative z-10 grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div className="flex items-center space-x-4">
                            <div className="bg-white/20 p-3 rounded-xl backdrop-blur-sm">
                                <Users size={28} />
                            </div>
                            <div>
                                <p className="text-sm text-emerald-100 font-medium">Total Students</p>
                                <p className="font-bold text-2xl">{classDetails.totalStudents.toLocaleString("en-IN")}</p>
                            </div>
                        </div>
                        <div className="flex items-center space-x-4 min-w-0">
                            <div className="bg-white/20 p-3 rounded-xl backdrop-blur-sm shrink-0">
                                <Users size={28} />
                            </div>
                            <div className="min-w-0">
                                <p className="text-sm text-emerald-100 font-medium">Class Teacher</p>
                                <p className="font-bold text-xl break-words">{classDetails.classTeacherName ?? "Not assigned"}</p>
                            </div>
                        </div>
                        <div className="flex items-center space-x-4">
                            <div className="bg-white/20 p-3 rounded-xl backdrop-blur-sm">
                                <BookOpen size={28} />
                            </div>
                            <div>
                                <p className="text-sm text-emerald-100 font-medium">Role</p>
                                <p className="font-bold text-xl">{isClassTeacher ? "Class Teacher" : "Subject Teacher"}</p>
                            </div>
                        </div>
                    </div>
                ) : null}
            </div>

            {/* Cards Grid - Responsive Layout */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Students Card */}
                <Link href={`/teacher/classroom/${classroomId}/students`} className="group">
                    <div className="bg-white rounded-xl shadow-md border-t-4 border-emerald-500 hover:shadow-lg transition-all duration-300 h-full">
                        <div className="p-6 flex flex-col h-full justify-between">
                            <div>
                                <div className="flex justify-between items-start mb-4">
                                    <div className="bg-emerald-50 p-3 rounded-lg text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                                        <Users size={24} />
                                    </div>
                                </div>
                                <h2 className="text-xl font-bold text-slate-800 mb-2">Students</h2>
                                <p className="text-slate-500 text-sm">View student list and academic performance.</p>
                            </div>
                            <div className="mt-6 flex items-center text-emerald-600 font-medium text-sm group-hover:translate-x-1 transition-transform">
                                View Class List <ArrowLeft className="ml-1 rotate-180" size={16} />
                            </div>
                        </div>
                    </div>
                </Link>

                {/* Announcements Card */}
                <Link href={`/teacher/classroom/${classroomId}/announcements`} className="group">
                    <div className="bg-white rounded-xl shadow-md border-t-4 border-emerald-500 hover:shadow-lg transition-all duration-300 h-full">
                        <div className="p-6 flex flex-col h-full justify-between">
                            <div>
                                <div className="flex justify-between items-start mb-4">
                                    <div className="bg-emerald-50 p-3 rounded-lg text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                                        <MessageSquare size={24} />
                                    </div>
                                </div>
                                <h2 className="text-xl font-bold text-slate-800 mb-2">Announcements</h2>
                                <p className="text-slate-500 text-sm">Post updates and circulars for your students.</p>
                            </div>
                            <div className="mt-6 flex items-center text-emerald-600 font-medium text-sm group-hover:translate-x-1 transition-transform">
                                Go to Board <ArrowLeft className="ml-1 rotate-180" size={16} />
                            </div>
                        </div>
                    </div>
                </Link>

                {/* Student Messages Card */}
                <Link href={`/teacher/classroom/${classroomId}/messages`} className="group">
                    <div className="bg-white rounded-xl shadow-md border-t-4 border-emerald-500 hover:shadow-lg transition-all duration-300 h-full">
                        <div className="p-6 flex flex-col h-full justify-between">
                            <div>
                                <div className="flex justify-between items-start mb-4">
                                    <div className="bg-emerald-50 p-3 rounded-lg text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                                        <MessageSquare size={24} />
                                    </div>
                                </div>
                                <h2 className="text-xl font-bold text-slate-800 mb-2">Student Messages</h2>
                                <p className="text-slate-500 text-sm">Messages to and from the students in this class and the principal.</p>
                            </div>
                            <div className="mt-6 flex items-center text-emerald-600 font-medium text-sm group-hover:translate-x-1 transition-transform">
                                Open Messages <ArrowLeft className="ml-1 rotate-180" size={16} />
                            </div>
                        </div>
                    </div>
                </Link>

                {/* Attendance Stats Card */}
                <Link href={`/teacher/classroom/${classroomId}/attendance`} className="group">
                    <div className="bg-white rounded-xl shadow-md border-t-4 border-emerald-500 hover:shadow-lg transition-all duration-300 h-full cursor-pointer">
                        <div className="p-6 h-full flex flex-col justify-between">
                            <div>
                                <div className="flex justify-between items-start mb-4">
                                    <div className="bg-green-50 p-3 rounded-lg text-green-600 group-hover:bg-green-600 group-hover:text-white transition-colors">
                                        <Calendar size={24} />
                                    </div>
                                    <div className="text-green-600 font-medium text-sm group-hover:translate-x-1 transition-transform flex items-center">
                                        View History <ArrowLeft className="ml-1 rotate-180" size={16} />
                                    </div>
                                </div>
                                <h2 className="text-xl font-bold text-slate-800 mb-2">Attendance</h2>
                                <p className="text-slate-500 text-sm">{isClassTeacher ? "Today's attendance overview. Mark the register once a day; you can correct it for a short time after." : "Today's attendance overview."}</p>
                            </div>
                        </div>
                    </div>
                </Link>

                {/* Exam Marks Card - only the class teacher enters and edits marks (with remarks and co-scholastic grades); subject teachers view them */}
                <Link href={`/teacher/classroom/${classroomId}/exams`} className="group">
                    <div className="bg-white rounded-xl shadow-md border-t-4 border-amber-500 hover:shadow-lg transition-all duration-300 h-full">
                        <div className="p-6 flex flex-col h-full justify-between">
                            <div>
                                <div className="flex justify-between items-start mb-4">
                                    <div className="bg-amber-50 p-3 rounded-lg text-amber-600 group-hover:bg-amber-600 group-hover:text-white transition-colors">
                                        <FileSpreadsheet size={24} />
                                    </div>
                                </div>
                                <h2 className="text-xl font-bold text-slate-800 mb-2">Exam Marks</h2>
                                <p className="text-slate-500 text-sm">
                                    {isClassTeacher
                                        ? "Enter Half Yearly and Final marks, co-scholastic grades and remarks for your class."
                                        : "View the Half Yearly and Final marks. Only the class teacher enters them."}
                                </p>
                            </div>
                            <div className="mt-6 flex items-center text-amber-600 font-medium text-sm group-hover:translate-x-1 transition-transform">
                                {isClassTeacher ? "Enter Marks" : "View Marks"} <ArrowLeft className="ml-1 rotate-180" size={16} />
                            </div>
                        </div>
                    </div>
                </Link>

                {/* Subjects & Teachers Card: the class teacher decides who teaches each subject */}
                {isClassTeacher && (
                    <Link href={`/teacher/classroom/${classroomId}/subjects`} className="group">
                        <div className="bg-white rounded-xl shadow-md border-t-4 border-emerald-500 hover:shadow-lg transition-all duration-300 h-full">
                            <div className="p-6 flex flex-col h-full justify-between">
                                <div>
                                    <div className="flex justify-between items-start mb-4">
                                        <div className="bg-emerald-50 p-3 rounded-lg text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                                            <Library size={24} />
                                        </div>
                                    </div>
                                    <h2 className="text-xl font-bold text-slate-800 mb-2">Subjects &amp; Teachers</h2>
                                    <p className="text-slate-500 text-sm">Add subjects to your class and choose who teaches each one.</p>
                                </div>
                                <div className="mt-6 flex items-center text-emerald-600 font-medium text-sm group-hover:translate-x-1 transition-transform">
                                    Manage Subjects <ArrowLeft className="ml-1 rotate-180" size={16} />
                                </div>
                            </div>
                        </div>
                    </Link>
                )}
            </div>

            {/* Latest announcements posted to this class */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="p-5 border-b border-gray-100 bg-gray-50 flex flex-wrap justify-between items-center gap-x-3 gap-y-1">
                    <h2 className="font-bold text-slate-800 text-lg">Latest Announcements</h2>
                    <Link href={`/teacher/classroom/${classroomId}/announcements`} className="text-sm font-medium text-emerald-600 hover:underline whitespace-nowrap">
                        All announcements
                    </Link>
                </div>
                {annQ.isLoading ? (
                    <div className="p-8 text-center">
                        <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto" />
                    </div>
                ) : annQ.isError ? (
                    <p className="p-8 text-center text-sm text-gray-500">Announcements couldn&apos;t be loaded. It might be a temporary problem — reload the page in a moment.</p>
                ) : latest.length === 0 ? (
                    <div className="p-8 text-center text-gray-500">
                        <Bell size={36} className="mx-auto text-gray-300 mb-3" />
                        <p className="text-sm">Nothing posted yet.</p>
                        <Link href={`/teacher/classroom/${classroomId}/announcements`} className="text-sm text-emerald-600 font-medium hover:underline mt-1 inline-block">
                            Post the first announcement
                        </Link>
                    </div>
                ) : (
                    <div className="divide-y divide-gray-100">
                        {latest.map((a) => (
                            <div key={a.id} className="p-5 hover:bg-gray-50 transition-colors">
                                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                                    <h3 className="font-bold text-gray-800 break-words min-w-0">{a.title}</h3>
                                    <span className="text-xs text-gray-500 font-medium shrink-0">
                                        {new Date(a.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                                    </span>
                                </div>
                                <p className="text-gray-600 text-sm line-clamp-2 break-words">{a.content}</p>
                                {a.fileUrl && (
                                    <a href={a.fileUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-emerald-600 hover:underline">
                                        <Paperclip size={14} />
                                        View Attachment
                                    </a>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
