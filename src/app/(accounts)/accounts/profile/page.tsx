"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { Mail, ShieldCheck, User, KeyRound, LogOut, Loader2, BadgeCheck } from "lucide-react";
import { useForgotPasswordMutation } from "@/redux/api/authApi";
import { apiErrorMessage } from "@/lib/apiError";

type StoredUser = { id: string; email: string; name: string; isActive: boolean };

/** What the login stored about the accountant. The layout renders pages only after its auth check. */
function readStoredUser(): StoredUser {
    try {
        const user = JSON.parse(localStorage.getItem("authUser") || "{}");
        return { id: user.id ?? "", email: user.email ?? "", name: user.name ?? user.fullName ?? "", isActive: user.isActive !== false };
    } catch {
        return { id: "", email: "", name: "", isActive: true };
    }
}

export default function AccountsProfilePage() {
    const router = useRouter();
    const [user] = useState(readStoredUser);
    const [forgotPassword, { isLoading: sending }] = useForgotPasswordMutation();
    const [sent, setSent] = useState(false);

    const displayName = user.name || "Accountant";

    const sendResetLink = async () => {
        if (!user.email) return;
        try {
            await forgotPassword({ email: user.email }).unwrap();
            setSent(true);
            toast.success(`Password reset link sent to ${user.email}.`);
        } catch (err) {
            toast.error(apiErrorMessage(err, "The reset link wasn't sent. Check your connection and try again."));
        }
    };

    const logout = () => {
        localStorage.removeItem("accessToken");
        localStorage.removeItem("authUser");
        localStorage.removeItem("userRole");
        router.push("/login/accounts");
    };

    const rows: { icon: React.ReactNode; label: string; value: string }[] = [
        { icon: <User size={18} />, label: "Name", value: user.name || "Not provided by the server yet" },
        { icon: <Mail size={18} />, label: "Email", value: user.email || "Not available" },
        { icon: <ShieldCheck size={18} />, label: "Role", value: "Accountant" },
        { icon: <BadgeCheck size={18} />, label: "Account status", value: user.isActive ? "Active" : "Inactive" },
    ];

    return (
        <div className="space-y-6 max-w-3xl">
            <div>
                <h1 className="text-3xl font-bold text-gray-800">My Profile</h1>
                <p className="text-gray-500 mt-1">Your accounts portal login</p>
            </div>

            <section aria-label="Account details" className="bg-white rounded-xl shadow-md border-t-4 border-amber-500 overflow-hidden">
                <div className="flex items-center gap-4 p-5 sm:p-6 border-b border-gray-100">
                    <div aria-hidden="true" className="w-16 h-16 shrink-0 rounded-full bg-amber-500 text-white flex items-center justify-center text-2xl font-bold">
                        {displayName.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                        <p className="text-xl font-bold text-gray-900 break-words">{displayName}</p>
                        <p className="text-sm text-gray-500 break-all">{user.email}</p>
                    </div>
                </div>
                <dl className="divide-y divide-gray-100">
                    {rows.map((r) => (
                        <div key={r.label} className="flex flex-col gap-1 px-5 py-3.5 sm:flex-row sm:items-center sm:gap-4 sm:px-6">
                            <dt className="flex items-center gap-2 text-sm font-medium text-gray-500 sm:w-48">
                                <span aria-hidden="true" className="text-amber-600">{r.icon}</span>
                                {r.label}
                            </dt>
                            <dd className="text-sm font-semibold text-gray-900 break-words">{r.value}</dd>
                        </div>
                    ))}
                </dl>
                <p className="px-5 pb-5 pt-1 text-xs text-gray-500 sm:px-6">
                    Your name, contact details and photo are kept by the school office. Ask the Super Admin to update them.
                </p>
            </section>

            <section aria-labelledby="security-heading" className="bg-white rounded-xl shadow-md p-5 sm:p-6">
                <h2 id="security-heading" className="flex items-center gap-2 text-lg font-semibold text-gray-800">
                    <KeyRound size={20} aria-hidden="true" className="text-amber-600" />
                    Password
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                    {sent
                        ? `A reset link is on its way to ${user.email}. Open it to choose a new password.`
                        : "We'll email you a link to choose a new password."}
                </p>
                <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                    <button
                        type="button"
                        onClick={sendResetLink}
                        disabled={sending || !user.email}
                        className="inline-flex min-h-10 items-center justify-center gap-2 px-5 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors font-medium shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {sending ? <Loader2 size={16} className="animate-spin" /> : <Mail size={16} />}
                        {sent ? "Send the link again" : "Email me a reset link"}
                    </button>
                    <button
                        type="button"
                        onClick={logout}
                        className="inline-flex min-h-10 items-center justify-center gap-2 px-5 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-medium"
                    >
                        <LogOut size={16} />
                        Logout
                    </button>
                </div>
            </section>
        </div>
    );
}
