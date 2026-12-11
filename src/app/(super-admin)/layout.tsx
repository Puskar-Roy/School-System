"use client";

import { Suspense, useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useDispatch } from "react-redux";
import { LayoutDashboard, Users, Bell, BarChart3, LogOut, ChevronLeft, ChevronRight, Loader2, MessageSquare, UserCircle } from "lucide-react";
import { logout } from "@/redux/slices/authSlice";
import { useGetSuperAdminProfileQuery } from "@/redux/api/superAdminApi";
import { Tooltip } from "@/components/ui/tooltip";
import MobileRoleNavigation, { MobileBackToMenu } from "@/components/navigation/MobileRoleNavigation";

function SuperAdminLayoutContent({
    children,
}: {
    children: React.ReactNode;
}) {
    const [isCollapsed, setIsCollapsed] = useState(false);
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const showMobileMenu = pathname === '/super-admin' && !searchParams.get('view');
    const [isAuthChecked, setIsAuthChecked] = useState(false);
    const dispatch = useDispatch();
    const router = useRouter();
    const { data: profile, isLoading } = useGetSuperAdminProfileQuery();

    useEffect(() => {
        if (typeof window !== 'undefined') {
            const token = localStorage.getItem("accessToken");
            const authUser = localStorage.getItem("authUser");
            if (!token || !authUser) {
                router.push("/login/super-admin");
            } else {
                try {
                    const user = JSON.parse(authUser);
                    if (user.role !== 'SUPER_ADMIN') {
                        router.push("/login/super-admin");
                    }
                } catch {
                    router.push("/login/super-admin");
                }
            }
            // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot localStorage auth gate; project rule: keep portal auth checks as they are (CLAUDE.md)
            setIsAuthChecked(true);
        }
    }, [router]);

    const handleLogout = () => {
        dispatch(logout());
        localStorage.removeItem("accessToken");
        localStorage.removeItem("authUser");
        localStorage.removeItem("userRole");
        router.push("/login/super-admin");
    };

    // The dashboard matches exactly; every other section also owns its sub-pages.
    const isActive = (href: string) => (href === "/super-admin" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));
    const onProfile = pathname === "/super-admin/profile";

    const displayName = profile?.fullName ?? "Super Admin";
    const displayEmail = profile?.userEmail ?? profile?.email ?? "superadmin@school.com";

    if (!isAuthChecked || (isLoading && isAuthChecked)) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center">
                <div className="flex flex-col items-center">
                    <Loader2 className="w-10 h-10 animate-spin text-rose-600 mb-4" />
                    <p className="text-gray-500">Loading...</p>
                </div>
            </div>
        );
    }

    // Initial letter, or the profile photo once one has been uploaded.
    const avatar = profile?.profileImage ? (
        <Image
            src={profile.profileImage}
            alt=""
            width={40}
            height={40}
            unoptimized
            className="w-10 h-10 shrink-0 rounded-full border border-rose-700/50 object-cover"
        />
    ) : (
        <div aria-hidden="true" className="w-10 h-10 shrink-0 rounded-full bg-rose-900/50 border border-rose-700/50 flex items-center justify-center text-rose-400 font-bold">
            {displayName?.[0]?.toUpperCase() ?? "S"}
        </div>
    );

    return (
        <div className="flex h-screen bg-gray-50">
            {/* Sidebar */}
            <aside className={`hidden md:flex ${isCollapsed ? 'w-20' : 'w-64'} bg-slate-900 shadow-xl flex-col transition-all duration-300 relative border-r border-slate-800`}>
                {/* Toggle Button */}
                <button
                    onClick={() => setIsCollapsed(!isCollapsed)}
                    aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                    aria-expanded={!isCollapsed}
                    className="absolute -right-3 top-8 bg-rose-600 text-white rounded-full p-1.5 shadow-lg hover:bg-rose-500 transition-colors z-10 border-2 border-slate-900"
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
                            <p className="text-xs text-slate-400 font-medium tracking-wider uppercase">Super Admin Portal</p>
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
                    <NavLink href="/super-admin" icon={<LayoutDashboard size={20} />} label="Dashboard" isCollapsed={isCollapsed} active={isActive("/super-admin")} />
                    <NavLink href="/super-admin/users" icon={<Users size={20} />} label="User Management" isCollapsed={isCollapsed} active={isActive("/super-admin/users")} />
                    <NavLink href="/super-admin/noticeboard" icon={<Bell size={20} />} label="Notice Board" isCollapsed={isCollapsed} active={isActive("/super-admin/noticeboard")} />
                    <NavLink href="/super-admin/messages" icon={<MessageSquare size={20} />} label="Messages" isCollapsed={isCollapsed} active={isActive("/super-admin/messages")} />
                    <NavLink href="/super-admin/financial" icon={<BarChart3 size={20} />} label="Financial Overview" isCollapsed={isCollapsed} active={isActive("/super-admin/financial")} />
                </nav>

                <div className="p-4 border-t border-slate-800 bg-slate-900/50 space-y-3">
                    {!isCollapsed ? (
                        <>
                            <Link
                                href="/super-admin/profile"
                                aria-label="Your profile"
                                aria-current={onProfile ? "page" : undefined}
                                className={`flex items-center space-x-3 -mx-1 -mt-1 mb-2 p-1 rounded-lg transition-colors hover:bg-slate-800 ${onProfile ? "bg-slate-800" : ""}`}
                            >
                                {avatar}
                                <div>
                                    <p className="font-medium text-sm text-slate-200 truncate max-w-35">{displayName}</p>
                                    <p className="text-xs text-slate-500 truncate max-w-35">{displayEmail}</p>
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
                            <Tooltip content="Your profile" side="right">
                                <Link href="/super-admin/profile" aria-label="Your profile" aria-current={onProfile ? "page" : undefined} className="rounded-full">
                                    {avatar}
                                </Link>
                            </Tooltip>
                            <Tooltip content="Logout" side="right">
                            <button
                                onClick={handleLogout}
                                aria-label="Logout"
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
            <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-10"><div className="md:hidden">{showMobileMenu ? <MobileRoleNavigation title="Super Admin" subtitle="Control center for your school" accent="rose" items={[{href:'/super-admin?view=home',label:'Dashboard',icon:LayoutDashboard},{href:'/super-admin/users',label:'Users',icon:Users},{href:'/super-admin/noticeboard',label:'Notice Board',icon:Bell},{href:'/super-admin/messages',label:'Messages',icon:MessageSquare},{href:'/super-admin/financial',label:'Financial Overview',icon:BarChart3},{href:'/super-admin/profile',label:'Profile',icon:UserCircle}]} /> : <MobileBackToMenu href="/super-admin" />}</div><div className={showMobileMenu ? 'hidden md:block' : ''}>{children}</div>
            </main>
        </div>
    );
}

export default function SuperAdminLayout(props: { children: React.ReactNode }) {
    return <Suspense fallback={<div className="min-h-screen bg-gray-50" />}><SuperAdminLayoutContent {...props} /></Suspense>;
}

function NavLink({ href, icon, label, isCollapsed, active }: { href: string; icon: React.ReactNode; label: string; isCollapsed: boolean; active: boolean }) {
    return (
        <Link
            href={href}
            aria-label={isCollapsed ? label : undefined}
            aria-current={active ? "page" : undefined}
            className={`flex items-center ${isCollapsed ? 'justify-center' : 'space-x-3'} p-3 rounded-lg ${active ? 'bg-rose-600 text-white' : 'text-slate-400'} hover:bg-rose-600 hover:text-white transition-all duration-200 group`}
        >
            <Tooltip content={label} side="right">
                <span className="group-hover:scale-110 transition-transform duration-200">{icon}</span>
            </Tooltip>
            {!isCollapsed && <span className="font-medium">{label}</span>}
        </Link>
    );
}
