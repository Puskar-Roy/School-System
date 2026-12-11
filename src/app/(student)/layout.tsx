"use client";

import { Suspense, useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { Award, Home, Bell, CreditCard, FileText, User, LogOut, ChevronLeft, ChevronRight, Loader2, School, MessageSquare } from "lucide-react";
import { useGetProfileQuery } from "@/redux/api/studentApi";
import { Tooltip } from "@/components/ui/tooltip";
import MobileRoleNavigation, { MobileBackToMenu } from "@/components/navigation/MobileRoleNavigation";

// Sidebar and phone-menu destinations. Home matches exactly; elsewhere the most specific route wins,
// so Messages (under /classroom) doesn't also light up Classroom.
const NAV_ITEMS = [
    { href: "/student", label: "Home", icon: Home },
    { href: "/student/classroom", label: "Classroom", icon: School },
    { href: "/student/classroom/messages", label: "Messages", icon: MessageSquare },
    { href: "/student/noticeboard", label: "Notice Board", icon: Bell },
    { href: "/student/results", label: "Results", icon: Award },
    { href: "/student/admit-cards", label: "Admit Cards", icon: FileText },
    { href: "/student/payment", label: "Payment Area", icon: CreditCard },
    { href: "/student/profile", label: "Profile", icon: User },
];

function activeHref(pathname: string) {
    if (pathname === "/student") return "/student";
    return NAV_ITEMS.filter((i) => i.href !== "/student" && (pathname === i.href || pathname.startsWith(`${i.href}/`))).sort((a, b) => b.href.length - a.href.length)[0]?.href ?? null;
}

function StudentLayoutContent({
    children,
}: {
    children: React.ReactNode;
}) {
    const [isCollapsed, setIsCollapsed] = useState(false);
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const showMobileMenu = pathname === '/student' && !searchParams.get('view');
    const [isAuthChecked, setIsAuthChecked] = useState(false);
    const router = useRouter();
    const { data: profile, isLoading } = useGetProfileQuery();

    useEffect(() => {
        if (typeof window !== 'undefined') {
            const token = localStorage.getItem("accessToken");
            const authUser = localStorage.getItem("authUser");
            if (!token || !authUser) {
                router.push("/login/student");
            } else {
                try {
                    const user = JSON.parse(authUser);
                    if (user.role !== 'STUDENT') {
                        router.push("/login/student");
                    }
                } catch {
                    router.push("/login/student");
                }
            }
            // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot localStorage auth gate; project rule: keep portal auth checks as they are (CLAUDE.md)
            setIsAuthChecked(true);
        }
    }, [router]);

    const current = activeHref(pathname);
    const studentName = profile?.personal.fullName ?? "Student";
    const studentEmail = profile?.userEmail ?? profile?.personal.email ?? "";
    const studentImage = profile?.personal.profileImage ?? null;

    const handleLogout = () => {
        localStorage.removeItem("accessToken");
        localStorage.removeItem("authUser");
        localStorage.removeItem("userRole");
        router.push("/login/student");
    };

    if (!isAuthChecked || (isLoading && isAuthChecked)) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center">
                <div className="flex flex-col items-center">
                    <Loader2 className="w-10 h-10 animate-spin text-blue-600 mb-4" />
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
                    className="absolute -right-3 top-8 bg-blue-600 text-white rounded-full p-1.5 shadow-lg hover:bg-blue-500 transition-colors z-10 border-2 border-slate-900"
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
                                    className="h-auto object-contain rounded-lg"
                                />
                            </div>
                            <p className="text-xs text-slate-400 font-medium tracking-wider uppercase">Student Portal</p>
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

                <nav className="flex-1 p-4 space-y-2 overflow-y-auto [scrollbar-width:thin] [scrollbar-color:var(--color-slate-700)_transparent] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-700 [&::-webkit-scrollbar-track]:bg-transparent">
                    {NAV_ITEMS.map((item) => {
                        const Icon = item.icon;
                        return <NavLink key={item.href} href={item.href} icon={<Icon size={20} />} label={item.label} isCollapsed={isCollapsed} active={current === item.href} />;
                    })}
                </nav>

                <div className="p-4 border-t border-slate-800 bg-slate-900/50 space-y-3">
                    {!isCollapsed ? (
                        <>
                            <div className="flex items-center space-x-3 mb-3">
                                <Avatar name={studentName} image={studentImage} />
                                <div className="min-w-0">
                                    <p className="font-medium text-sm text-slate-200 truncate">{studentName}</p>
                                    <p className="text-xs text-slate-500 truncate" title={studentEmail}>{studentEmail}</p>
                                </div>
                            </div>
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
                            <Avatar name={studentName} image={studentImage} />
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
            <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-10"><div className="md:hidden">{showMobileMenu ? <MobileRoleNavigation title="Student Portal" subtitle="Your school, at a glance" accent="sky" items={NAV_ITEMS.map((item) => ({ href: item.href === '/student' ? '/student?view=home' : item.href, label: item.label, icon: item.icon }))} /> : <MobileBackToMenu href="/student" />}</div><div className={showMobileMenu ? 'hidden md:block' : ''}>{children}</div>
            </main>
        </div>
    );
}

export default function StudentLayout(props: { children: React.ReactNode }) {
    return <Suspense fallback={<div className="min-h-screen bg-gray-50" />}><StudentLayoutContent {...props} /></Suspense>;
}

function Avatar({ name, image }: { name: string; image: string | null }) {
    return image ? (
        <Image src={image} alt="" width={40} height={40} unoptimized className="w-10 h-10 shrink-0 rounded-full object-cover border border-blue-700/50" />
    ) : (
        <div className="w-10 h-10 shrink-0 rounded-full bg-blue-900/50 border border-blue-700/50 flex items-center justify-center text-blue-400 font-bold">
            {name?.[0] ?? "S"}
        </div>
    );
}

function NavLink({ href, icon, label, isCollapsed, active }: { href: string; icon: React.ReactNode; label: string; isCollapsed: boolean; active: boolean }) {
    return (
        <Link
            href={href}
            aria-current={active ? "page" : undefined}
            className={`flex items-center ${isCollapsed ? 'justify-center' : 'space-x-3'} p-3 rounded-lg hover:bg-blue-600 hover:text-white transition-all duration-200 group ${active ? 'bg-blue-600 text-white' : 'text-slate-400'}`}
        >
            <Tooltip content={label} side="right">
                <span className="group-hover:scale-110 transition-transform duration-200">{icon}</span>
            </Tooltip>
            {!isCollapsed && <span className="font-medium">{label}</span>}
        </Link>
    );
}
