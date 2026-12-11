"use client";

import { Suspense, useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { LayoutDashboard, Bell, User, LogOut, ChevronLeft, ChevronRight, Loader2, MessageSquare, ClipboardList } from "lucide-react";
import { useGetTeacherProfileQuery } from "@/redux/api/teacherApi";
import { Tooltip } from "@/components/ui/tooltip";
import { RetiredRouteNotice } from "@/components/RetiredRouteNotice";
import MobileRoleNavigation, { MobileBackToMenu } from "@/components/navigation/MobileRoleNavigation";

// Every classroom page lives under Home (Classrooms); elsewhere the link whose path matches the page is lit.
function isActive(pathname: string, href: string) {
    if (href === "/teacher") return pathname === "/teacher" || pathname.startsWith("/teacher/classroom/");
    return pathname === href || pathname.startsWith(`${href}/`);
}

function TeacherLayoutContent({
    children,
}: {
    children: React.ReactNode;
}) {
    const [isCollapsed, setIsCollapsed] = useState(false);
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const showMobileMenu = pathname === '/teacher' && !searchParams.get('view');
    const [isAuthChecked, setIsAuthChecked] = useState(false);
    const router = useRouter();
    const { data: teacherProfile, isLoading } = useGetTeacherProfileQuery();

    useEffect(() => {
        if (typeof window !== 'undefined') {
            const token = localStorage.getItem("accessToken");
            const authUser = localStorage.getItem("authUser");
            if (!token || !authUser) {
                router.push("/login/teacher");
            } else {
                try {
                    const user = JSON.parse(authUser);
                    if (user.role !== 'TEACHER') {
                        router.push("/login/teacher");
                    }
                } catch {
                    router.push("/login/teacher");
                }
            }
            // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot localStorage auth gate; project rule: keep portal auth checks as they are (CLAUDE.md)
            setIsAuthChecked(true);
        }
    }, [router]);

    const teacherName = teacherProfile?.fullName ?? "Teacher";
    const teacherEmail = teacherProfile?.userEmail ?? "";
    // Class teachers see their class under their name; everyone else sees their email.
    const teacherDetail = teacherProfile?.classTeacherOf ? `Class teacher, ${teacherProfile.classTeacherOf.name}` : teacherEmail;
    const teacherPhoto = teacherProfile?.profileImage ?? null;

    const handleLogout = () => {
        localStorage.removeItem("accessToken");
        localStorage.removeItem("authUser");
        localStorage.removeItem("userRole");
        router.push("/login/teacher");
    };

    if (!isAuthChecked || (isLoading && isAuthChecked)) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center">
                <div className="flex flex-col items-center">
                    <Loader2 className="w-10 h-10 animate-spin text-emerald-600 mb-4" />
                    <p className="text-gray-500">Loading...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="flex h-dvh bg-gray-50">
            {/* Sidebar */}
            <aside className={`hidden md:flex ${isCollapsed ? 'w-20' : 'w-64'} bg-slate-900 shadow-xl flex-col transition-all duration-300 relative border-r border-slate-800`}>
                {/* Toggle Button */}
                <button
                    onClick={() => setIsCollapsed(!isCollapsed)}
                    aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                    className="absolute -right-3 top-8 bg-emerald-600 text-white rounded-full p-1.5 shadow-lg hover:bg-emerald-500 transition-colors z-10 border-2 border-slate-900"
                >
                    {isCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
                </button>

                <div className="p-4 border-b border-slate-800">
                    {!isCollapsed ? (
                        <div className="flex flex-col items-center">
                            {/* Expanded Logo */}
                            <div className="relative w-32 h-auto mb-2">
                                <Image
                                    src="/sidebar_logo_expanded.png"
                                    alt="Mount Litera Zee School"
                                    width={128}
                                    height={64}
                                    priority
                                    className="h-auto w-32 object-contain rounded-lg"
                                />
                            </div>
                            <p className="text-xs text-slate-400 font-medium tracking-wider uppercase">Teacher Portal</p>
                        </div>
                    ) : (
                        /* Collapsed Logo (Favicon) */
                        <div className="flex justify-center">
                            <Image
                                src="/favicon.png"
                                alt="Mount Litera Zee School, North Kolkata, Barrackpore"
                                width={40}
                                height={40}
                                className="h-10 w-10 object-contain rounded-lg"
                            />
                        </div>
                    )}
                </div>

                <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
                    <NavLink href="/teacher" icon={<LayoutDashboard size={20} />} label="Home (Classrooms)" isCollapsed={isCollapsed} active={isActive(pathname, "/teacher")} />
                    <NavLink href="/teacher/noticeboard" icon={<Bell size={20} />} label="Notice Board" isCollapsed={isCollapsed} active={isActive(pathname, "/teacher/noticeboard")} />
                    <NavLink href="/teacher/messages" icon={<MessageSquare size={20} />} label="Messages" isCollapsed={isCollapsed} active={isActive(pathname, "/teacher/messages")} />
                    <NavLink href="/teacher/exams" icon={<ClipboardList size={20} />} label="Marks Entry" isCollapsed={isCollapsed} active={isActive(pathname, "/teacher/exams")} />
                    <NavLink href="/teacher/profile" icon={<User size={20} />} label="Profile" isCollapsed={isCollapsed} active={isActive(pathname, "/teacher/profile")} />
                </nav>

                <div className="p-4 border-t border-slate-800 bg-slate-900/50 space-y-3">
                    {!isCollapsed ? (
                        <>
                            <Link href="/teacher/profile" className="flex items-center space-x-3 mb-3 rounded-lg hover:bg-slate-800/60 transition-colors" aria-label="Your profile">
                                <SidebarAvatar name={teacherName} photo={teacherPhoto} />
                                <div className="min-w-0">
                                    <p className="font-medium text-sm text-slate-200 truncate">{teacherName}</p>
                                    <p className="text-xs text-slate-500 truncate">{teacherDetail}</p>
                                </div>
                            </Link>
                            <button
                                onClick={handleLogout}
                                className="flex items-center justify-center space-x-2 bg-red-600 hover:bg-red-700 active:bg-red-800 text-white p-3 rounded-lg transition-colors text-sm font-semibold shadow-lg hover:shadow-red-600/50 w-full"
                            >
                                <LogOut size={18} />
                                <span>Logout</span>
                            </button>
                        </>
                    ) : (
                        <div className="flex flex-col items-center space-y-3">
                            <Link href="/teacher/profile" aria-label="Your profile">
                                <SidebarAvatar name={teacherName} photo={teacherPhoto} />
                            </Link>
                            <Tooltip content="Logout" side="right">
                            <button
                                onClick={handleLogout}
                                className="bg-red-600 hover:bg-red-700 active:bg-red-800 text-white p-3 rounded-lg transition-colors shadow-lg hover:shadow-red-600/50"
                            >
                                <LogOut size={18} />
                            </button>
                            </Tooltip>
                        </div>
                    )}
                </div>
            </aside>

            {/* Main Content */}
            <main className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-6 lg:p-10">
                <RetiredRouteNotice />
                <div className="md:hidden">{showMobileMenu ? <MobileRoleNavigation title="Teacher Portal" subtitle="Your classroom workspace" accent="emerald" items={[{href:'/teacher?view=home',label:'Home',icon:LayoutDashboard},{href:'/teacher/noticeboard',label:'Notice Board',icon:Bell},{href:'/teacher/messages',label:'Messages',icon:MessageSquare},{href:'/teacher/exams',label:'Marks Entry',icon:ClipboardList},{href:'/teacher/profile',label:'Profile',icon:User}]} /> : <MobileBackToMenu href="/teacher" />}</div><div className={showMobileMenu ? 'hidden md:block' : ''}>{children}</div>
            </main>
        </div>
    );
}

export default function TeacherLayout(props: { children: React.ReactNode }) {
    return <Suspense fallback={<div className="min-h-screen bg-gray-50" />}><TeacherLayoutContent {...props} /></Suspense>;
}

function SidebarAvatar({ name, photo }: { name: string; photo: string | null }) {
    return photo ? (
        <Image src={photo} alt="" width={40} height={40} unoptimized className="w-10 h-10 shrink-0 rounded-full object-cover border border-emerald-700/50" />
    ) : (
        <div aria-hidden="true" className="w-10 h-10 shrink-0 rounded-full bg-emerald-900/50 border border-emerald-700/50 flex items-center justify-center text-emerald-400 font-bold">
            {name?.[0] ?? "T"}
        </div>
    );
}

function NavLink({ href, icon, label, isCollapsed, active }: { href: string; icon: React.ReactNode; label: string; isCollapsed: boolean; active: boolean }) {
    return (
        <Link
            href={href}
            aria-current={active ? "page" : undefined}
            className={`flex items-center ${isCollapsed ? 'justify-center' : 'space-x-3'} p-3 rounded-lg ${active ? 'bg-emerald-600 text-white' : 'text-slate-400'} hover:bg-emerald-600 hover:text-white transition-all duration-200 group`}
        >
            <Tooltip content={label} side="right">
                <span className="group-hover:scale-110 transition-transform duration-200">{icon}</span>
            </Tooltip>
            {!isCollapsed && <span className="font-medium">{label}</span>}
        </Link>
    );
}
