"use client";

import { Users, BookOpen, ArrowRight, AlertCircle, CalendarCheck } from "lucide-react";
import Link from "next/link";
import { useGetTeacherClassesQuery, useGetTeacherProfileQuery } from "@/redux/api/teacherApi";
import { firstNameOf } from "@/lib/names";

export default function TeacherHomePage() {
    const { data: classes = [], isLoading, isError, refetch } = useGetTeacherClassesQuery();
    const { data: profile } = useGetTeacherProfileQuery();

    // Your own class first, then by name.
    const sorted = [...classes].sort((a, b) => Number(b.isClassTeacher) - Number(a.isClassTeacher) || a.name.localeCompare(b.name, "en-IN", { numeric: true }));
    const subjects = new Set(classes.flatMap((c) => c.subjects)).size;
    const own = classes.find((c) => c.isClassTeacher);
    const firstName = firstNameOf(profile?.fullName);

    return (
        <div className="space-y-8">
            <div className="flex flex-wrap justify-between items-center gap-3">
                <div>
                    <h1 className="text-3xl font-bold text-slate-800">My Classrooms</h1>
                    <p className="text-slate-500 mt-1">{firstName ? `Welcome back, ${firstName}. ` : ""}Manage your classes and students</p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                    {own && (
                        <Link
                            href={`/teacher/classroom/${own.id}/attendance`}
                            className="px-4 py-2 rounded-lg font-semibold shadow-md transition-all flex items-center space-x-2 bg-emerald-600 text-white shadow-emerald-200 hover:bg-emerald-700 text-sm"
                        >
                            <CalendarCheck size={18} />
                            <span>Mark today&apos;s attendance</span>
                        </Link>
                    )}
                    <div className="bg-white px-4 py-2 rounded-lg shadow-sm border border-slate-200 text-sm text-slate-600 font-medium">
                        {new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
                    </div>
                </div>
            </div>

            {/* Teaching summary */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-white rounded-lg shadow-md p-4 border-l-4 border-emerald-500">
                    <p className="text-sm text-gray-600 font-medium">Classes</p>
                    <p className="text-2xl font-bold text-gray-800 mt-1">
                        {isLoading ? "—" : classes.length}
                        {!isLoading && subjects > 0 && <span className="ml-2 text-sm font-normal text-gray-500">{subjects} {subjects === 1 ? "subject" : "subjects"}</span>}
                    </p>
                </div>
                <div className="bg-white rounded-lg shadow-md p-4 border-l-4 border-amber-500 min-w-0">
                    <p className="text-sm text-gray-600 font-medium">Class teacher of</p>
                    <p className="text-2xl font-bold text-gray-800 mt-1 break-words">{isLoading ? "—" : own?.name ?? profile?.classTeacherOf?.name ?? <span className="text-gray-500 text-lg font-semibold">No class</span>}</p>
                </div>
            </div>

            {isLoading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {[0, 1, 2].map((i) => (
                        <div key={i} className="bg-white rounded-xl h-52 animate-pulse border-t-4 border-emerald-400" />
                    ))}
                </div>
            ) : isError ? (
                <div className="bg-white rounded-xl shadow-md border border-gray-100 p-12 text-center">
                    <AlertCircle size={44} className="mx-auto mb-3 text-gray-300" />
                    <p className="font-semibold text-slate-800">Your classes couldn&apos;t be loaded.</p>
                    <p className="text-sm text-slate-500 mt-1">It might be a temporary problem — try again in a moment.</p>
                    <button onClick={() => refetch()} className="mt-4 px-5 py-2 rounded-lg border-2 border-gray-300 text-gray-700 font-medium hover:bg-gray-50 transition-colors">
                        Try again
                    </button>
                </div>
            ) : classes.length === 0 ? (
                <div className="bg-white rounded-xl shadow-md border border-gray-100 p-12 text-center">
                    <BookOpen size={44} className="mx-auto mb-3 text-gray-300" />
                    <p className="font-semibold text-slate-800">No classes are assigned to you yet.</p>
                    <p className="text-sm text-slate-500 mt-1">Ask the principal or the school office to assign your classes and subjects.</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {sorted.map((cls) => (
                        <Link key={cls.id} href={`/teacher/classroom/${cls.id}`} className="block group">
                            <div className={`bg-white rounded-xl shadow-md overflow-hidden border-t-4 transition-all duration-300 relative h-full ${cls.isClassTeacher ? "border-emerald-500 shadow-lg" : "border-gray-200 hover:border-emerald-400 hover:shadow-lg"}`}>
                                <div className="p-6">
                                    <div className="flex justify-between items-start mb-4">
                                        <div className={`p-3 rounded-lg transition-colors duration-300 ${cls.isClassTeacher ? "bg-emerald-500 text-white" : "bg-emerald-50 text-emerald-600 group-hover:bg-emerald-500 group-hover:text-white"}`}>
                                            <BookOpen size={24} />
                                        </div>
                                        {cls.isClassTeacher && (
                                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-100">
                                                Class Teacher
                                            </span>
                                        )}
                                    </div>

                                    <h3 className="text-xl font-bold text-slate-800 mb-1">{cls.name}</h3>
                                    <p className="text-emerald-600 font-medium text-sm mb-4">{cls.subjects.length ? cls.subjects.join(", ") : "No subjects assigned"}</p>

                                    <div className="space-y-3 pt-4 border-t border-gray-100">
                                        <div className="flex items-center text-slate-600 text-sm">
                                            <Users size={16} className="mr-2 text-slate-400" />
                                            <span>{cls.studentCount.toLocaleString("en-IN")} {cls.studentCount === 1 ? "Student" : "Students"}</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="bg-slate-50 px-6 py-3 border-t border-gray-100 flex justify-end items-center">
                                    <span className="text-emerald-600 text-sm font-semibold flex items-center group-hover:translate-x-1 transition-transform">
                                        Manage Class <ArrowRight size={16} className="ml-1" />
                                    </span>
                                </div>
                            </div>
                        </Link>
                    ))}
                </div>
            )}
        </div>
    );
}
