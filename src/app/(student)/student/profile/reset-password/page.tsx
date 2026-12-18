"use client";

import { useState } from "react";
import Image from "next/image";
import { ArrowLeft, Loader2, Mail } from "lucide-react";
import Link from "next/link";
import toast from 'react-hot-toast';
import { useForgotPasswordMutation } from "@/redux/api/authApi";
import { useGetProfileQuery } from "@/redux/api/studentApi";
import { apiErrorMessage } from "@/lib/apiError";

// The server only changes a password with the one-time token from a reset email, so this page
// sends that email to the student's login address. The link opens /reset-password.
export default function ResetPasswordPage() {
    const { data: profile, isLoading, isError, refetch } = useGetProfileQuery();
    const email = profile?.userEmail;
    const [forgotPassword, { isLoading: sending }] = useForgotPasswordMutation();
    const [sent, setSent] = useState(false);

    const sendResetLink = async () => {
        if (!email) return;
        try {
            await forgotPassword({ email }).unwrap();
            setSent(true);
            toast.success("Reset link requested. Check your email.");
        } catch (err: unknown) {
            toast.error(apiErrorMessage(err, "The reset link wasn't sent. Check your connection and try again."));
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
            <div className="bg-white/90 backdrop-blur-sm rounded-2xl shadow-xl w-full max-w-2xl border border-white/50 overflow-hidden">
                {/* Header */}
                <div className="bg-blue-600 p-6 text-white">
                    <Link href="/student/profile" className="flex items-center space-x-2 text-white/90 hover:text-white mb-4 transition-colors">
                        <ArrowLeft size={20} />
                        <span>Back to Profile</span>
                    </Link>
                    <div className="flex justify-center mb-4">
                        <Image
                            src="/MLZS_contents/Horizontal MLZS Logo.png"
                            alt="Mount Litera Zee School"
                            width={200}
                            height={113}
                            className="h-auto brightness-0 invert"
                        />
                    </div>
                    <h1 className="text-2xl font-bold text-center">Reset Password</h1>
                    <p className="text-center text-blue-100 mt-2">We&apos;ll email you a link to choose a new password</p>
                </div>

                <div className="p-6 sm:p-8 space-y-5">
                    {isError ? (
                        <div role="alert" className="text-center">
                            <p className="text-sm text-gray-600">Your login email couldn&apos;t be loaded. It might be a temporary problem — try again in a moment.</p>
                            <button type="button" onClick={() => refetch()} className="mt-4 min-h-10 rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">
                                Try again
                            </button>
                        </div>
                    ) : (
                        <>
                            <div>
                                <p className="text-sm font-medium text-gray-700">Login email</p>
                                <p className="mt-1 break-all font-semibold text-gray-900">{isLoading ? "Loading..." : email ?? "—"}</p>
                                <p className="mt-2 text-sm text-gray-500">If you can&apos;t open this email account, ask the school office to change your password for you.</p>
                            </div>

                            {sent && (
                                <div role="status" className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
                                    Open the link in the email to choose a new password. It works for 1 hour. If the email hasn&apos;t arrived in a few minutes, check your spam folder or send it again. Only the newest link works.
                                </div>
                            )}

                            <button
                                type="button"
                                onClick={sendResetLink}
                                disabled={sending || !email}
                                className="inline-flex w-full items-center justify-center gap-2 bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700 transition-colors shadow-lg shadow-blue-200 disabled:opacity-50"
                            >
                                {sending ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Mail size={18} aria-hidden="true" />}
                                {sending ? "Sending..." : sent ? "Send the link again" : "Email me a reset link"}
                            </button>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
