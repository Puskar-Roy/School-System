"use client";

import { useGetAllUsersQuery, useGetDashboardKpisQuery } from "@/redux/api/superAdminApi";
import { useGetProfitAndLossQuery } from "@/redux/api/accountsApi";
import { Users, GraduationCap, UserCog, Shield, TrendingUp, Bell, BarChart3 } from "lucide-react";
import Link from "next/link";

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

// What each figure really is (see GET /super-admin/dashboard-kpis):
// - totalStudents / totalTeachers count active accounts only, so the cards count the user list instead,
//   which has everyone, active or not, and matches the totals in User Management;
// - "administrativeStaff" only counts accountants, so the card counts principals + accountants from the user list instead,
//   matching the Administrative Staff tab in User Management;
// - "activeNotices" is every notice on the board;
// - "monthlyRevenue" adds up the latest 30 fee payments whatever their month, so the card shows this month's
//   recorded income from the Accounts P&L instead;
// - "pendingAdmissions" counts students whose admission year is the current year (there is no approval step).
export default function SuperAdminDashboard() {
    const now = new Date();
    const year = now.getFullYear();
    const { data: kpis, isLoading, isError } = useGetDashboardKpisQuery();
    const usersQ = useGetAllUsersQuery();
    const plQ = useGetProfitAndLossQuery({ month: now.getMonth() + 1, year });
    const noData = isLoading || isError;
    const totalStudents = usersQ.data?.students.length;
    const totalTeachers = usersQ.data?.teachers.length;
    const adminStaff = usersQ.data ? usersQ.data.principals.length + usersQ.data.staff.filter((u) => u.role === "ACCOUNTANT").length : null;

    return (
        <div className="space-y-8">
            {/* Header */}
            <div className="flex flex-wrap justify-between items-center gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-gray-800">Super Admin Dashboard</h1>
                    <p className="text-gray-500 mt-1">Complete system administration and control</p>
                </div>
                <div className="bg-white px-4 py-2 rounded-lg shadow-sm border border-gray-200 text-sm text-gray-600 font-medium">
                    {new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                </div>
            </div>

            {(isError || usersQ.isError || plQ.isError) && (
                <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                    Some figures couldn&apos;t be loaded. Reload the page to try again.
                </div>
            )}

            {/* Statistics Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {/* Total Students */}
                <div className="bg-white rounded-xl shadow-md p-6 border-l-4 border-blue-500">
                    <div className="flex items-center justify-between mb-4">
                        <div className="p-3 rounded-lg bg-blue-50">
                            <GraduationCap size={24} className="text-blue-600" />
                        </div>
                    </div>
                    <p className="text-gray-600 text-sm font-medium">Total Students</p>
                    <h2 className="text-3xl font-bold mt-2 text-gray-800">
                        {totalStudents?.toLocaleString("en-IN") ?? "—"}
                    </h2>
                    <p className="text-gray-500 text-xs mt-2">All student records, active and inactive</p>
                </div>

                {/* Total Teachers */}
                <div className="bg-white rounded-xl shadow-md p-6 border-l-4 border-emerald-500">
                    <div className="flex items-center justify-between mb-4">
                        <div className="p-3 rounded-lg bg-emerald-50">
                            <UserCog size={24} className="text-emerald-600" />
                        </div>
                    </div>
                    <p className="text-gray-600 text-sm font-medium">Total Teachers</p>
                    <h2 className="text-3xl font-bold mt-2 text-gray-800">
                        {totalTeachers?.toLocaleString("en-IN") ?? "—"}
                    </h2>
                    <p className="text-gray-500 text-xs mt-2">All teacher records, active and inactive</p>
                </div>

                {/* Administrative Staff */}
                <div className="bg-white rounded-xl shadow-md p-6 border-l-4 border-purple-500">
                    <div className="flex items-center justify-between mb-4">
                        <div className="p-3 rounded-lg bg-purple-50">
                            <Shield size={24} className="text-purple-600" />
                        </div>
                    </div>
                    <p className="text-gray-600 text-sm font-medium">Administrative Staff</p>
                    <h2 className="text-3xl font-bold mt-2 text-gray-800">
                        {adminStaff ?? "—"}
                    </h2>
                    <p className="text-gray-500 text-xs mt-2">Principals and accountants</p>
                </div>

                {/* Active Notices */}
                <div className="bg-white rounded-xl shadow-md p-6 border-l-4 border-amber-500">
                    <div className="flex items-center justify-between mb-4">
                        <div className="p-3 rounded-lg bg-amber-50">
                            <Bell size={24} className="text-amber-600" />
                        </div>
                    </div>
                    <p className="text-gray-600 text-sm font-medium">Notices</p>
                    <h2 className="text-3xl font-bold mt-2 text-gray-800">
                        {noData ? "—" : kpis?.activeNotices ?? 0}
                    </h2>
                    <p className="text-gray-500 text-xs mt-2">On the notice board</p>
                </div>

                {/* Monthly Revenue */}
                <div className="bg-white rounded-xl shadow-md p-6 border-l-4 border-rose-500">
                    <div className="flex items-center justify-between mb-4">
                        <div className="p-3 rounded-lg bg-rose-50">
                            <TrendingUp size={24} className="text-rose-600" />
                        </div>
                    </div>
                    <p className="text-gray-600 text-sm font-medium">Income This Month</p>
                    <h2 className="text-3xl font-bold mt-2 text-gray-800">
                        {plQ.isLoading || plQ.isError ? "—" : inr(plQ.data?.totalIncome ?? 0)}
                    </h2>
                    <p className="text-gray-500 text-xs mt-2">Income recorded by Accounts</p>
                </div>

                {/* Pending Admissions */}
                <div className="bg-white rounded-xl shadow-md p-6 border-l-4 border-indigo-500">
                    <div className="flex items-center justify-between mb-4">
                        <div className="p-3 rounded-lg bg-indigo-50">
                            <Users size={24} className="text-indigo-600" />
                        </div>
                    </div>
                    <p className="text-gray-600 text-sm font-medium">Admissions in {year}</p>
                    <h2 className="text-3xl font-bold mt-2 text-gray-800">
                        {noData ? "—" : kpis?.pendingAdmissions ?? 0}
                    </h2>
                    <p className="text-gray-500 text-xs mt-2">Students with admission year {year}</p>
                </div>
            </div>

            {/* Quick Access Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                <Link href="/super-admin/users" className="block group">
                    <div className="bg-white rounded-xl shadow-md overflow-hidden border-t-4 border-rose-600 transition-all duration-300 hover:shadow-xl hover:-translate-y-1 h-full">
                        <div className="p-6">
                            <div className="flex items-center justify-between mb-4">
                                <div className="p-3 rounded-lg bg-gray-50 text-rose-600 group-hover:bg-rose-600 group-hover:text-white transition-colors duration-300">
                                    <Users size={24} />
                                </div>
                            </div>
                            <h3 className="text-xl font-bold text-gray-800 mb-1">User Management</h3>
                            <p className="text-rose-600 font-medium text-sm">Manage all users</p>
                        </div>
                        <div className="bg-gray-50 px-6 py-3 border-t border-gray-100 flex justify-center items-center">
                            <span className="text-rose-600 text-sm font-semibold">
                                Access →
                            </span>
                        </div>
                    </div>
                </Link>

                <Link href="/super-admin/noticeboard" className="block group">
                    <div className="bg-white rounded-xl shadow-md overflow-hidden border-t-4 border-rose-600 transition-all duration-300 hover:shadow-xl hover:-translate-y-1 h-full">
                        <div className="p-6">
                            <div className="flex items-center justify-between mb-4">
                                <div className="p-3 rounded-lg bg-gray-50 text-rose-600 group-hover:bg-rose-600 group-hover:text-white transition-colors duration-300">
                                    <Bell size={24} />
                                </div>
                            </div>
                            <h3 className="text-xl font-bold text-gray-800 mb-1">Notice Board</h3>
                            <p className="text-rose-600 font-medium text-sm">Broadcast notices</p>
                        </div>
                        <div className="bg-gray-50 px-6 py-3 border-t border-gray-100 flex justify-center items-center">
                            <span className="text-rose-600 text-sm font-semibold">
                                Access →
                            </span>
                        </div>
                    </div>
                </Link>

                <Link href="/super-admin/financial" className="block group">
                    <div className="bg-white rounded-xl shadow-md overflow-hidden border-t-4 border-rose-600 transition-all duration-300 hover:shadow-xl hover:-translate-y-1 h-full">
                        <div className="p-6">
                            <div className="flex items-center justify-between mb-4">
                                <div className="p-3 rounded-lg bg-gray-50 text-rose-600 group-hover:bg-rose-600 group-hover:text-white transition-colors duration-300">
                                    <BarChart3 size={24} />
                                </div>
                            </div>
                            <h3 className="text-xl font-bold text-gray-800 mb-1">Financial Overview</h3>
                            <p className="text-rose-600 font-medium text-sm">View P&L reports</p>
                        </div>
                        <div className="bg-gray-50 px-6 py-3 border-t border-gray-100 flex justify-center items-center">
                            <span className="text-rose-600 text-sm font-semibold">
                                Access →
                            </span>
                        </div>
                    </div>
                </Link>
            </div>
        </div>
    );
}
