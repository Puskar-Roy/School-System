"use client";

import Link from "next/link";
import { FileSpreadsheet, Users, ArrowRight, BookOpen, AlertCircle } from "lucide-react";
import { useGetTeacherClassesQuery } from "@/redux/api/teacherApi";

// Marks are entered per class (Classroom → Exam Marks). This page is the sidebar's shortcut:
// pick a class and go straight to its marks, for every subject you teach there.
export default function MarksEntryPage() {
    const { data: classes = [], isLoading, isError, refetch } = useGetTeacherClassesQuery();
    const sorted = [...classes].sort((a, b) => Number(b.isClassTeacher) - Number(a.isClassTeacher) || a.name.localeCompare(b.name, "en-IN", { numeric: true }));

    return (
        <div className="space-y-8">
            <div>
                <h1 className="text-3xl font-bold text-slate-800">Marks Entry</h1>
                <p className="text-slate-500 mt-1">Pick a class to open its Half Yearly and Final marks. Only the class teacher enters and edits marks; in the other classes you teach, you can view them.</p>
            </div>

            {isLoading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {[0, 1, 2].map((i) => (
                        <div key={i} className="bg-white rounded-xl h-44 animate-pulse border-t-4 border-amber-400" />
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
            ) : sorted.length === 0 ? (
                <div className="bg-white rounded-xl shadow-md border border-gray-100 p-12 text-center">
                    <BookOpen size={44} className="mx-auto mb-3 text-gray-300" />
                    <p className="font-semibold text-slate-800">You aren&apos;t assigned to any class yet.</p>
                    <p className="text-sm text-slate-500 mt-1">The principal assigns teachers to classes and subjects. Your classes will appear here once that&apos;s done.</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {sorted.map((c) => (
                        <Link key={c.id} href={`/teacher/classroom/${c.id}/exams`} className="block group">
                            <div className="bg-white rounded-xl shadow-md overflow-hidden border-t-4 border-amber-500 hover:shadow-lg transition-all duration-300 h-full">
                                <div className="p-6">
                                    <div className="flex justify-between items-start mb-4">
                                        <div className="bg-amber-50 p-3 rounded-lg text-amber-600 group-hover:bg-amber-600 group-hover:text-white transition-colors">
                                            <FileSpreadsheet size={24} />
                                        </div>
                                        {c.isClassTeacher && (
                                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-100">
                                                Class Teacher
                                            </span>
                                        )}
                                    </div>
                                    <h3 className="text-xl font-bold text-slate-800 mb-1">{c.name}</h3>
                                    <p className="text-amber-600 font-medium text-sm mb-4">
                                        {c.isClassTeacher ? "Your class: enter marks, co-scholastic grades and remarks" : "View only — the class teacher enters marks"}
                                    </p>
                                    <div className="pt-4 border-t border-gray-100 flex items-center text-slate-600 text-sm">
                                        <Users size={16} className="mr-2 text-slate-400" />
                                        <span>{c.studentCount.toLocaleString("en-IN")} {c.studentCount === 1 ? "Student" : "Students"}</span>
                                    </div>
                                </div>
                                <div className="bg-slate-50 px-6 py-3 border-t border-gray-100 flex justify-end items-center">
                                    <span className="text-amber-600 text-sm font-semibold flex items-center group-hover:translate-x-1 transition-transform">
                                        {c.isClassTeacher ? "Enter Marks" : "View Marks"} <ArrowRight size={16} className="ml-1" />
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
