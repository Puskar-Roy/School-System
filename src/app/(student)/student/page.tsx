"use client";

import { Download, BookOpen, ArrowRight, Video, ExternalLink, Clock, CreditCard, Bell, AlertCircle, CheckCircle } from "lucide-react";
import Link from "next/link";
import { useGetDashboardQuery, useGetMonthlyFeesQuery, useGetProfileQuery } from "@/redux/api/studentApi";
import { useGetNoticesQuery } from "@/redux/api/operationsApi";
import { firstNameOf } from "@/lib/names";
import { clock, relativeDay, rupees, shortDate } from "@/components/student/helpers";

export default function StudentHomePage() {
    const { data: dashboard, isError, refetch } = useGetDashboardQuery();
    const { data: profile } = useGetProfileQuery();
    const now = new Date();
    const month = now.getMonth() + 1;
    const monthName = now.toLocaleString("en-IN", { month: "long" });
    const feesQ = useGetMonthlyFeesQuery(now.getFullYear());
    const noticesQ = useGetNoticesQuery();

    const classroom = dashboard?.classroom;
    // The most recent exams first, whatever order the server returns them in.
    const latestExams = [...(dashboard?.latestExams ?? [])].sort((a, b) => b.examDate.localeCompare(a.examDate)).slice(0, 3);
    const latestExam = latestExams[0];
    const onlineClasses = [...(dashboard?.upcomingOnlineClasses ?? [])].sort((a, b) => a.date.localeCompare(b.date));
    const nextClass = onlineClasses[0];
    const firstName = firstNameOf(profile?.personal.fullName);
    const roll = profile?.academic.classRoll ?? profile?.academic.rollNumber;
    const notices = [...(noticesQ.data ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3);

    // This month's fee, and any month up to now that is still unpaid.
    const fees = (feesQ.data?.fees ?? []).filter((f) => f.billable !== false);
    const thisMonth = fees.find((f) => f.month === month);
    const unpaid = fees.filter((f) => !f.isPaid && f.totalAmount > 0 && f.month <= month);
    const unpaidTotal = unpaid.reduce((n, f) => n + f.totalAmount, 0);

    const formatClassDate = (dateStr: string) => {
        const d = new Date(dateStr);
        return `${d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}, ${clock(dateStr)}`;
    };

    return (
        <div className="space-y-8">
            {/* Header Section */}
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
                <div>
                    <h1 className="text-3xl font-light text-slate-800">
                        Welcome back, <span className="font-bold text-blue-600">{firstName ?? "Student"}</span>
                    </h1>
                    <p className="text-slate-500 mt-1">Here&apos;s what&apos;s happening in your school today.</p>
                </div>
                <time dateTime={now.toISOString().slice(0, 10)} className="text-sm font-medium text-slate-500">
                    {now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
                </time>
            </div>

            {isError && (
                <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                    <span>Your classroom details couldn&apos;t be loaded. It might be a temporary problem — try again in a moment.</span>
                    <button onClick={() => refetch()} className="min-h-10 rounded-lg bg-white px-3 py-1.5 font-semibold text-red-700 border border-red-200 hover:bg-red-100 transition-colors">
                        Try again
                    </button>
                </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Classroom Section - Clickable Card */}
                <Link href="/student/classroom" className="group block">
                    <div className="bg-white rounded-xl shadow-md hover:shadow-xl transition-all duration-300 border-t-4 border-blue-500 overflow-hidden h-full">
                        <div className="p-6">
                            <div className="flex items-center justify-between mb-6">
                                <div className="flex items-center space-x-4">
                                    <div className="bg-blue-50 p-3 rounded-lg text-blue-600 group-hover:bg-blue-100 transition-colors">
                                        <BookOpen size={24} />
                                    </div>
                                    <div>
                                        <h2 className="text-xl font-bold text-gray-800 group-hover:text-blue-700 transition-colors">My Classroom</h2>
                                        <p className="text-slate-500 text-sm font-medium">{classroom?.name ?? "—"}{roll != null ? ` · Roll ${roll}` : ""}</p>
                                    </div>
                                </div>
                                <div className="text-slate-300 group-hover:text-blue-500 transform group-hover:translate-x-1 transition-all duration-300">
                                    <ArrowRight size={20} />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
                                <StatBox label="Teacher" value={classroom?.classTeacher ?? "—"} />
                                <StatBox label="Students" value={classroom?.studentCount ?? "—"} isNumber />
                                <StatBox label="Subjects" value={classroom?.subjectCount ?? "—"} isNumber />
                                <StatBox label="Notices" value={classroom?.noticeCount ?? "—"} isNumber />
                            </div>

                            <p className="text-sm text-slate-500">
                                {nextClass
                                    ? <>Next online class: <span className="font-semibold text-slate-700">{nextClass.topic}</span>, {relativeDay(nextClass.date)} at {clock(nextClass.date)}.</>
                                    : "No online classes are scheduled right now."}
                            </p>

                            <div className="mt-4 pt-4 border-t border-gray-100 flex items-center text-sm font-medium text-blue-600">
                                View Classroom Details
                            </div>
                        </div>
                    </div>
                </Link>

                {/* Exam Area Section - Clickable Card */}
                <Link href="/student/results" className="group block h-full">
                    <div className="bg-white rounded-xl shadow-md hover:shadow-xl transition-all duration-300 border-t-4 border-purple-500 overflow-hidden h-full">
                        <div className="p-6 flex flex-col h-full">
                            <div className="flex items-center justify-between mb-6">
                                <div className="flex items-center space-x-4">
                                    <div className="bg-purple-50 p-3 rounded-lg text-purple-600 group-hover:bg-purple-100 transition-colors">
                                        <Download size={24} />
                                    </div>
                                    <div>
                                        <h2 className="text-xl font-bold text-gray-800 group-hover:text-purple-700 transition-colors">Exam Area</h2>
                                        <p className="text-slate-500 text-sm font-medium">Results & Materials</p>
                                    </div>
                                </div>
                                <div className="text-slate-300 group-hover:text-purple-500 transform group-hover:translate-x-1 transition-all duration-300">
                                    <ArrowRight size={20} />
                                </div>
                            </div>

                            <div className="flex-grow">
                                <p className="text-slate-500 text-sm mb-4">Access your examination schedules, download admit cards, and view your performance reports.</p>
                                <div className="bg-purple-50 rounded-lg p-4 border border-purple-100 space-y-2">
                                    <div className="flex items-center justify-between text-sm">
                                        <span className="text-slate-600">Latest Exam</span>
                                        <span className="font-semibold text-purple-700">{latestExam?.name ?? "—"}</span>
                                    </div>
                                    {latestExams.length > 1 && (
                                        <ul className="space-y-1 border-t border-purple-100 pt-2">
                                            {latestExams.map((exam) => (
                                                <li key={exam.id} className="flex items-baseline justify-between gap-4 text-xs text-slate-500">
                                                    <span className="min-w-0 truncate">{exam.name}</span>
                                                    <time dateTime={exam.examDate} className="shrink-0">{shortDate(exam.examDate)}</time>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>
                            </div>

                            <div className="mt-6 pt-4 border-t border-gray-100 flex items-center text-sm font-medium text-purple-600">
                                Go to Results
                            </div>
                        </div>
                    </div>
                </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* This month's fees */}
                <Link href="/student/payment" className="group block h-full">
                    <div className="bg-white rounded-xl shadow-md hover:shadow-xl transition-all duration-300 border-t-4 border-emerald-500 overflow-hidden h-full">
                        <div className="p-6">
                            <div className="flex items-center justify-between mb-5">
                                <div className="flex items-center space-x-4">
                                    <div className="bg-emerald-50 p-3 rounded-lg text-emerald-600 group-hover:bg-emerald-100 transition-colors">
                                        <CreditCard size={24} />
                                    </div>
                                    <div>
                                        <h2 className="text-xl font-bold text-gray-800 group-hover:text-emerald-700 transition-colors">{monthName} Fees</h2>
                                        <p className="text-slate-500 text-sm font-medium">Fee Payment</p>
                                    </div>
                                </div>
                                <div className="text-slate-300 group-hover:text-emerald-500 transform group-hover:translate-x-1 transition-all duration-300">
                                    <ArrowRight size={20} />
                                </div>
                            </div>
                            {feesQ.isLoading ? (
                                <div aria-hidden="true" className="h-9 w-28 rounded bg-slate-100 animate-pulse" />
                            ) : feesQ.isError ? (
                                <p className="text-sm text-slate-500">Fees couldn&apos;t be loaded. Open Fee Payment to try again.</p>
                            ) : thisMonth?.isPaid ? (
                                // Checked first: totalAmount is what is still owed, so it is 0 once the month is paid.
                                <>
                                    <p className="text-3xl font-bold text-slate-800">{rupees(thisMonth.paidAmount)}</p>
                                    <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700">
                                        <CheckCircle size={16} />
                                        Paid{thisMonth.paidAt ? ` on ${shortDate(thisMonth.paidAt)}` : ""}
                                    </p>
                                </>
                            ) : !thisMonth || thisMonth.totalAmount === 0 ? (
                                <p className="text-sm text-slate-600">No fees have been set for {monthName} yet.</p>
                            ) : (
                                <>
                                    <p className="text-3xl font-bold text-slate-800">{rupees(thisMonth.totalAmount)}</p>
                                    <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-amber-700">
                                        <Clock size={16} />
                                        Due for {monthName}
                                    </p>
                                </>
                            )}
                            {!feesQ.isLoading && unpaid.length > 1 && (
                                <p className="mt-4 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                                    <AlertCircle size={16} className="mt-0.5 shrink-0" />
                                    {unpaid.length} months are unpaid, {rupees(unpaidTotal)} in all.
                                </p>
                            )}
                            <div className="mt-6 pt-4 border-t border-gray-100 flex items-center text-sm font-medium text-emerald-600">
                                Go to Fee Payment
                            </div>
                        </div>
                    </div>
                </Link>

                {/* Latest notices */}
                <Link href="/student/noticeboard" className="group block h-full">
                    <div className="bg-white rounded-xl shadow-md hover:shadow-xl transition-all duration-300 border-t-4 border-blue-500 overflow-hidden h-full">
                        <div className="p-6 flex flex-col h-full">
                            <div className="flex items-center justify-between mb-5">
                                <div className="flex items-center space-x-4">
                                    <div className="bg-blue-50 p-3 rounded-lg text-blue-600 group-hover:bg-blue-100 transition-colors">
                                        <Bell size={24} />
                                    </div>
                                    <div>
                                        <h2 className="text-xl font-bold text-gray-800 group-hover:text-blue-700 transition-colors">Notice Board</h2>
                                        <p className="text-slate-500 text-sm font-medium">The latest from the school office</p>
                                    </div>
                                </div>
                                <div className="text-slate-300 group-hover:text-blue-500 transform group-hover:translate-x-1 transition-all duration-300">
                                    <ArrowRight size={20} />
                                </div>
                            </div>
                            <div className="flex-grow">
                                {noticesQ.isLoading ? (
                                    <div aria-hidden="true" className="space-y-3">
                                        {[0, 1, 2].map((i) => <div key={i} className="h-5 w-full rounded bg-slate-100 animate-pulse" />)}
                                    </div>
                                ) : noticesQ.isError ? (
                                    <p className="text-sm text-slate-500">Notices couldn&apos;t be loaded. Open the Notice Board to try again.</p>
                                ) : notices.length === 0 ? (
                                    <p className="text-sm text-slate-500">No notices have been published yet.</p>
                                ) : (
                                    <ul className="divide-y divide-gray-100">
                                        {notices.map((n) => (
                                            <li key={n.id} className="flex items-baseline justify-between gap-4 py-2 first:pt-0">
                                                <span className="min-w-0 truncate text-sm font-medium text-gray-800">{n.title}</span>
                                                <time dateTime={n.createdAt} className="shrink-0 text-xs text-slate-500">{shortDate(n.createdAt)}</time>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                            <div className="mt-6 pt-4 border-t border-gray-100 flex items-center text-sm font-medium text-blue-600">
                                All Notices
                            </div>
                        </div>
                    </div>
                </Link>
            </div>

            {/* Online Classes Section */}
            {onlineClasses.length > 0 && (
                <div className="bg-white rounded-xl shadow-md border-t-4 border-orange-500 overflow-hidden">
                    <div className="p-6">
                        <div className="flex items-center space-x-3 mb-5">
                            <div className="bg-orange-50 p-2 rounded-lg text-orange-600">
                                <Video size={22} />
                            </div>
                            <div>
                                <h2 className="text-xl font-bold text-gray-800">Upcoming Online Classes</h2>
                                <p className="text-slate-500 text-sm">Scheduled live sessions for your classroom</p>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            {onlineClasses.map((cls) => (
                                <a
                                    key={cls.id}
                                    href={cls.meetingLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="block bg-orange-50 hover:bg-orange-100 border border-orange-200 rounded-lg p-4 transition-colors group"
                                >
                                    <div className="flex items-start justify-between mb-2">
                                        <p className="font-semibold text-gray-800 text-sm leading-tight group-hover:text-orange-700 transition-colors">{cls.topic}</p>
                                        <ExternalLink size={14} className="text-orange-400 group-hover:text-orange-600 shrink-0 ml-2 mt-0.5" />
                                    </div>
                                    <div className="flex items-center space-x-1 text-xs text-slate-500 mt-2">
                                        <Clock size={12} />
                                        <span>{formatClassDate(cls.date)}</span>
                                    </div>
                                </a>
                            ))}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

function StatBox({ label, value, isNumber }: { label: string; value: string | number; isNumber?: boolean }) {
    return (
        <div className="bg-slate-50 rounded-lg p-3 text-center border border-slate-100 group-hover:border-blue-100 transition-colors">
            <p className="text-slate-500 text-xs mb-1 uppercase tracking-wider">{label}</p>
            <p title={isNumber ? undefined : String(value)} className={`text-slate-800 font-semibold ${isNumber ? 'text-xl' : 'text-sm truncate'}`}>
                {value}
            </p>
        </div>
    );
}
