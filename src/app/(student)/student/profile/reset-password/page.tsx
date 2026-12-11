"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ArrowLeft, Check, Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import toast from 'react-hot-toast';
import { useResetPasswordMutation } from "@/redux/api/authApi";
import { apiErrorMessage } from "@/lib/apiError";

export default function ResetPasswordPage() {
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const [show, setShow] = useState(false);
    const [touched, setTouched] = useState(false);
    const router = useRouter();

    const longEnough = newPassword.length >= 8;
    const matches = confirmPassword.length > 0 && newPassword === confirmPassword;
    const mismatch = touched && confirmPassword.length > 0 && !matches;

    const [resetPassword] = useResetPasswordMutation();

    // For a logged-in user we use their session token.
    // The backend auth guard attaches the user to the request.
    // Since the backend /auth/reset-password requires a token from the email link,
    // we fall back to the user's JWT session token if no ?token= query param is present.
    const sessionToken = typeof window !== "undefined"
        ? localStorage.getItem("accessToken")
        : null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setTouched(true);

        if (newPassword !== confirmPassword) {
            toast.error("Passwords do not match");
            return;
        }

        if (newPassword.length < 8) {
            toast.error("Password must be at least 8 characters long");
            return;
        }

        // If the student arrived here via email link, use that token.
        // Otherwise use the session token from localStorage.
        const urlToken = new URLSearchParams(window.location.search).get("token");
        const token = urlToken ?? sessionToken;

        if (!token) {
            toast.error("Session expired. Please log in again.");
            return;
        }

        setLoading(true);

        try {
            await resetPassword({ token, newPassword }).unwrap();
            toast.success("Password reset successful! Redirecting to profile...");
            setTimeout(() => {
                router.push("/student/profile");
            }, 2000);
        } catch (err: unknown) {
            toast.error(apiErrorMessage(err, "Failed to reset password."));
        } finally {
            setLoading(false);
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
                    <p className="text-center text-blue-100 mt-2">Enter your details to reset your password</p>
                </div>

                {/* Form */}
                <div className="p-8">
                    <form onSubmit={handleSubmit} noValidate className="space-y-5">
                        <div>
                            <div className="flex items-center justify-between mb-2">
                                <label htmlFor="new-password" className="block text-sm font-medium text-gray-700">New Password</label>
                                <button
                                    type="button"
                                    onClick={() => setShow((v) => !v)}
                                    aria-pressed={show}
                                    className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-sm font-medium text-gray-600 hover:text-blue-700 transition-colors"
                                >
                                    {show ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
                                    {show ? "Hide" : "Show"}
                                </button>
                            </div>
                            <input
                                id="new-password"
                                type={show ? "text" : "password"}
                                autoComplete="new-password"
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                                className="w-full border border-gray-200 rounded-lg px-4 py-3 text-gray-900 focus:ring-2 focus:ring-blue-500 focus:border-transparent focus:outline-none transition-all"
                                placeholder="Enter new password"
                                aria-describedby="password-rule"
                                aria-invalid={touched && !longEnough}
                            />
                            <p id="password-rule" className={`mt-1 inline-flex items-center gap-1.5 text-xs ${longEnough ? "text-emerald-700" : touched ? "text-red-700" : "text-gray-500"}`}>
                                {longEnough && <Check size={14} aria-hidden="true" />}
                                Password must be at least 8 characters long
                            </p>
                        </div>

                        <div>
                            <label htmlFor="confirm-password" className="block text-sm font-medium text-gray-700 mb-2">Confirm New Password</label>
                            <input
                                id="confirm-password"
                                type={show ? "text" : "password"}
                                autoComplete="new-password"
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                onBlur={() => confirmPassword && setTouched(true)}
                                aria-describedby={mismatch ? "confirm-error" : undefined}
                                aria-invalid={mismatch}
                                className={`w-full border rounded-lg px-4 py-3 text-gray-900 focus:ring-2 focus:ring-blue-500 focus:border-transparent focus:outline-none transition-all ${mismatch ? "border-red-400" : "border-gray-200"}`}
                                placeholder="Re-enter new password"
                            />
                            {mismatch && <p id="confirm-error" className="mt-1 text-xs text-red-700">The two passwords don&apos;t match. Type the new password again.</p>}
                            {matches && longEnough && (
                                <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-emerald-700">
                                    <Check size={14} aria-hidden="true" />
                                    Passwords match
                                </p>
                            )}
                        </div>

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700 transition-colors shadow-lg shadow-blue-200 disabled:opacity-50"
                        >
                            {loading ? "Resetting Password..." : "Reset Password"}
                        </button>
                    </form>
                </div>
            </div>
        </div>
    );
}