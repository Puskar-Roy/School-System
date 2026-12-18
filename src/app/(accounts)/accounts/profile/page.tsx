"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { Mail, KeyRound, LogOut, Loader2 } from "lucide-react";
import { useForgotPasswordMutation } from "@/redux/api/authApi";
import { useGetAccountantProfileQuery } from "@/redux/api/accountsApi";
import { apiErrorMessage } from "@/lib/apiError";

/** The login email, for the password link, in case the profile can't be loaded. The layout renders pages only after its auth check. */
function readLoginEmail(): string {
    try {
        return JSON.parse(localStorage.getItem("authUser") || "{}").email ?? "";
    } catch {
        return "";
    }
}

export default function AccountsProfilePage() {
    const router = useRouter();
    const { data: profile, isLoading, isError, refetch } = useGetAccountantProfileQuery();
    const [loginEmail] = useState(readLoginEmail);
    const email = profile?.email ?? loginEmail;
    const [forgotPassword, { isLoading: sending }] = useForgotPasswordMutation();
    const [sent, setSent] = useState(false);

    const sendResetLink = async () => {
        if (!email) return;
        try {
            await forgotPassword({ email: email }).unwrap();
            setSent(true);
            toast.success(`Password reset link sent to ${email}.`);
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

    const rows: { label: string; value: string | null | undefined }[] = profile ? [
        { label: "Employee ID", value: profile.employeeId },
        { label: "Designation", value: profile.designation },
        { label: "Department", value: profile.department },
        { label: "Joining date", value: profile.joiningDate && new Date(profile.joiningDate).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) },
        { label: "Primary contact", value: profile.primaryContact },
        { label: "Secondary contact", value: profile.secondaryContact },
        { label: "Address", value: profile.residentialAddress },
        { label: "Account status", value: profile.isActive ? "Active" : "Inactive" },
    ] : [];

    return (
        <div className="space-y-6 max-w-3xl">
            <div>
                <h1 className="text-3xl font-bold text-gray-800">My Profile</h1>
                <p className="text-gray-500 mt-1">Your details and accounts portal login</p>
            </div>

            <section aria-label="Account details" className="bg-white rounded-xl shadow-md border-t-4 border-amber-500 overflow-hidden">
                {isLoading ? (
                    <div className="flex justify-center py-16" role="status" aria-label="Loading your profile"><Loader2 size={32} className="animate-spin text-amber-600" /></div>
                ) : isError || !profile ? (
                    <div className="px-5 py-12 text-center text-gray-500">
                        <p className="font-medium">Your profile couldn&apos;t be loaded.</p>
                        <p className="mt-1 text-sm">It might be a temporary problem — try again in a moment.</p>
                        <button type="button" onClick={() => refetch()} className="mt-4 min-h-10 rounded-lg border border-gray-300 px-4 text-sm font-medium text-gray-700 hover:bg-gray-100">Try again</button>
                    </div>
                ) : (
                    <>
                        <div className="flex items-center gap-4 p-5 sm:p-6 border-b border-gray-100">
                            {profile.profileImage ? (
                                // eslint-disable-next-line @next/next/no-img-element -- uploaded photo, host depends on the server's storage
                                <img src={profile.profileImage} alt={`Photo of ${profile.fullName}`} className="w-16 h-16 shrink-0 rounded-full object-cover" />
                            ) : (
                                <div aria-hidden="true" className="w-16 h-16 shrink-0 rounded-full bg-amber-500 text-white flex items-center justify-center text-2xl font-bold">
                                    {profile.fullName.charAt(0).toUpperCase()}
                                </div>
                            )}
                            <div className="min-w-0">
                                <p className="text-xl font-bold text-gray-900 break-words">{profile.fullName}</p>
                                <p className="text-sm text-gray-500 break-all">{profile.email}</p>
                            </div>
                        </div>
                        <dl className="divide-y divide-gray-100">
                            {rows.map((r) => (
                                <div key={r.label} className="flex flex-col gap-1 px-5 py-3.5 sm:flex-row sm:gap-4 sm:px-6">
                                    <dt className="text-sm font-medium text-gray-500 sm:w-48 sm:shrink-0">{r.label}</dt>
                                    <dd className={`min-w-0 text-sm break-words ${r.value ? "font-semibold text-gray-900" : "text-gray-500"}`}>{r.value || "Not added"}</dd>
                                </div>
                            ))}
                        </dl>
                        <p className="px-5 pb-5 pt-3 text-xs text-gray-500 border-t border-gray-100 sm:px-6">
                            Your details and photo are kept by the school office. Ask the Super Admin to update them.
                        </p>
                    </>
                )}
            </section>

            <section aria-labelledby="security-heading" className="bg-white rounded-xl shadow-md p-5 sm:p-6">
                <h2 id="security-heading" className="flex items-center gap-2 text-lg font-semibold text-gray-800">
                    <KeyRound size={20} aria-hidden="true" className="text-amber-600" />
                    Password
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                    {sent
                        ? `A reset link is on its way to ${email}. Open it to choose a new password.`
                        : "We'll email you a link to choose a new password."}
                </p>
                <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                    <button
                        type="button"
                        onClick={sendResetLink}
                        disabled={sending || !email}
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
