"use client";

import Image from "next/image";
import Link from "next/link";
import {
    GraduationCap,
    Award,
    User,
    MapPin,
    Phone,
    Mail,
    Calendar,
    History,
    IdCard,
    Users,
    Globe,
    FileText,
    CheckCircle2,
    Lock,
} from "lucide-react";
import { useGetProfileQuery } from "@/redux/api/studentApi";

export default function ProfilePage() {
    const { data: profile, isLoading, refetch } = useGetProfileQuery();
    if (isLoading) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center">
                <div className="text-center">
                    <div className="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                    <p className="text-gray-500">Loading profile...</p>
                </div>
            </div>
        );
    }

    if (!profile) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center">
                <div className="text-center">
                    <p className="text-gray-500">Failed to load profile. It might be a temporary problem — try again in a moment.</p>
                    <button
                        onClick={() => refetch()}
                        className="min-h-10 mt-4 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
                    >
                        Try again
                    </button>
                </div>
            </div>
        );
    }

    const { personal, academic, currentClass } = profile;
    const profileImage = personal.profileImage;

    // Helper to generate academic history from marksByClass
    const academicHistory = Object.entries(profile.marksByClass ?? {})
        .map(([label, marks]) => {
            const match = label.match(/\((\d{4})\)/);
            const year = match ? parseInt(match[1]) : new Date().getFullYear();
            const session = `${year - 1}-${year}`;
            return { class: label, session, year, marks };
        })
        // Newest class first.
        .sort((a, b) => b.year - a.year);

    // Format date helper
    const formatDate = (dateStr: string | null | undefined) => {
        if (!dateStr) return "—";
        const d = new Date(dateStr);
        if (Number.isNaN(d.getTime())) return "—";
        return d.toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric" });
    };

    const genderLabel = personal.gender === "Male" ? "Male" : personal.gender === "Female" ? "Female" : personal.gender;

    return (
        <div className="min-h-screen bg-gray-50 pb-12">
            {/* 1. Dark Hero Section */}
            <div className="bg-slate-900 pt-12 pb-32 px-4 sm:px-6 lg:px-8">
                <div className="max-w-7xl mx-auto">
                    <div className="flex flex-col md:flex-row items-center md:items-start space-y-6 md:space-y-0 md:space-x-8">
                        <div className="relative group">
                            <div className="w-32 h-32 md:w-40 md:h-40 rounded-full border-4 border-slate-700 overflow-hidden shadow-2xl shrink-0">
                                {profileImage ? (
                                    <Image
                                        src={profileImage}
                                        alt="Student Photo"
                                        width={160}
                                        height={160}
                                        unoptimized
                                        className="object-cover w-full h-full"
                                    />
                                ) : (
                                    <div className="w-full h-full flex items-center justify-center bg-slate-800">
                                        <User size={48} className="text-slate-400" />
                                    </div>
                                )}
                            </div>
                        </div>
                        <div className="text-center md:text-left text-white">
                            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">{personal.fullName}</h1>
                            <div className="mt-2 flex flex-wrap justify-center md:justify-start gap-4 text-slate-400 font-medium">
                                <span className="flex items-center gap-1">
                                    <GraduationCap size={18} className="text-blue-400" />
                                    {currentClass.name}
                                </span>
                                <span className="flex items-center gap-1">
                                    <Award size={18} className="text-blue-400" />
                                    Roll No: {academic.rollNumber ?? "—"}
                                </span>
                                <span className="flex items-center gap-1">
                                    <User size={18} className="text-blue-400" />
                                    Adm No: {academic.admissionNumber}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* 2. Floating Cards */}
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-24 space-y-8">

                {/* ── Personal Details Card ─────────────────────────── */}
                <div className="bg-white rounded-xl shadow-xl overflow-hidden border-t-4 border-blue-500">
                    <div className="p-6 md:p-8">
                        <div className="flex items-center gap-4 mb-8">
                            <div className="p-3 bg-blue-50 rounded-lg text-blue-600">
                                <User size={24} />
                            </div>
                            <div>
                                <h2 className="text-xl font-bold text-gray-800">Personal Details</h2>
                                <p className="text-sm text-gray-500">Your personal information. To correct anything here, ask the school office.</p>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-6">
                            <InfoField label="Full Name" value={personal.fullName} icon={<User size={16} />} />
                            <InfoField label="Date of Birth" value={formatDate(personal.dob)} icon={<Calendar size={16} />} />
                            <InfoField label="Gender" value={genderLabel} icon={<User size={16} />} />
                            <InfoField label="Nationality & Caste" value={`${personal.nationality ?? '—'}${personal.caste ? ` / ${personal.caste}` : ''}`} icon={<Globe size={16} />} />
                            <InfoField label="PWD" value={personal.isPwd ? 'Yes' : 'No'} icon={<CheckCircle2 size={16} />} />
                            <InfoField label="Aadhar No." value={personal.aadharNo ?? '—'} icon={<IdCard size={16} />} />
                            <InfoField label="Identification Mark" value={personal.identificationMark ?? '—'} icon={<FileText size={16} />} className="md:col-span-2 lg:col-span-3" />
                            <InfoField label="Email ID" value={personal.email ?? profile.userEmail ?? '—'} icon={<Mail size={16} />} />
                            <InfoField label="Primary Contact No." value={personal.primaryContact} icon={<Phone size={16} />} />
                            <InfoField label="Secondary / Emergency Contact" value={personal.secondaryContact ?? '—'} icon={<Phone size={16} />} />
                            <InfoField label="Residential Address" value={personal.residentialAddress} icon={<MapPin size={16} />} className="md:col-span-2 lg:col-span-3" />
                        </div>
                    </div>
                </div>

                {/* ── Academic Details Card ─────────────────────────── */}
                <div className="bg-white rounded-xl shadow-xl overflow-hidden border-t-4 border-blue-500">
                    <div className="p-6 md:p-8">
                        <div className="flex items-center gap-4 mb-8">
                            <div className="p-3 bg-blue-50 rounded-lg text-blue-600">
                                <GraduationCap size={24} />
                            </div>
                            <div>
                                <h2 className="text-xl font-bold text-gray-800">Academic Details</h2>
                                <p className="text-sm text-gray-500">School records and information</p>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                            <InfoField label="Admission No." value={academic.admissionNumber} icon={<Award size={16} />} />
                            <InfoField label="Admission Year" value={String(academic.admissionYear)} icon={<Calendar size={16} />} />
                            <InfoField label="Date of Admission" value={formatDate(academic.admissionDate)} icon={<Calendar size={16} />} />
                            <InfoField label="Current Class" value={currentClass.name} icon={<GraduationCap size={16} />} />
                            <InfoField label="Current Section" value={currentClass.section} icon={<Award size={16} />} />
                            <InfoField label="Roll No." value={academic.rollNumber ?? "—"} icon={<Award size={16} />} />
                            <InfoField label="Class Roll" value={academic.classRoll != null ? String(academic.classRoll) : "—"} icon={<Award size={16} />} />
                            <InfoField label="Avail Transportation" value={academic.transportOpted ? 'Yes' : 'No'} icon={<Users size={16} />} />
                            <InfoField label="Parent Name" value={academic.parentName ?? "—"} icon={<User size={16} />} />
                            <InfoField label="Parent Contact" value={academic.parentContact ?? "—"} icon={<Phone size={16} />} />
                        </div>
                    </div>
                </div>

                {/* ── Academic History ───────────────────── */}
                {academicHistory.length > 0 && (
                    <div className="bg-white rounded-xl shadow-xl overflow-hidden border-t-4 border-emerald-500">
                        <div className="p-6 md:p-8">
                            <div className="flex items-center justify-between mb-8">
                                <div className="flex items-center gap-4">
                                    <div className="p-3 bg-emerald-50 rounded-lg text-emerald-600">
                                        <History size={24} />
                                    </div>
                                    <div>
                                        <h2 className="text-xl font-bold text-gray-800">Academic History</h2>
                                        <p className="text-sm text-gray-500">Marks your teachers have entered, by class</p>
                                    </div>
                                </div>
                            </div>

                            {/* Phones: one block per class */}
                            <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200 md:hidden">
                                {academicHistory.map((record, i) => (
                                    <li key={i} className="p-4">
                                        <p className="text-sm font-semibold text-gray-800">{record.class}</p>
                                        <p className="text-xs text-gray-500">Session {record.session}</p>
                                        <div className="mt-2 flex flex-wrap gap-2">
                                            {record.marks.length === 0 ? (
                                                <span className="text-sm text-gray-500">No marks entered yet.</span>
                                            ) : (
                                                record.marks.map((m) => (
                                                    <span key={m.id} title={`${m.exam.subject.name}, ${m.exam.name}`} className="text-xs bg-gray-100 px-2 py-1 rounded text-gray-700">
                                                        {m.exam.subject.name}: <span className="font-semibold">{m.score}</span>
                                                    </span>
                                                ))
                                            )}
                                        </div>
                                    </li>
                                ))}
                            </ul>
                            {/* Tablet and up: table */}
                            <div className="hidden overflow-hidden rounded-lg border border-gray-200 md:block">
                                <table className="w-full">
                                    <thead className="bg-gray-50">
                                        <tr>
                                            <th className="px-4 py-3 text-left text-sm font-semibold text-gray-600">Class</th>
                                            <th className="px-4 py-3 text-left text-sm font-semibold text-gray-600">Session</th>
                                            <th className="px-4 py-3 text-left text-sm font-semibold text-gray-600">Marks</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100 bg-white">
                                        {academicHistory.map((record, i) => (
                                            <tr key={i}>
                                                <td className="px-4 py-3 text-sm text-gray-800 font-medium">{record.class}</td>
                                                <td className="px-4 py-3 text-sm text-gray-600 whitespace-nowrap">{record.session}</td>
                                                <td className="px-4 py-3 text-sm text-gray-600">
                                                    {record.marks.length === 0 ? (
                                                        <span className="text-gray-500">No marks entered yet.</span>
                                                    ) : (
                                                        <span className="flex flex-wrap gap-2">
                                                            {record.marks.map((m) => (
                                                                <span key={m.id} title={`${m.exam.subject.name}, ${m.exam.name}`} className="text-xs bg-gray-100 px-2 py-0.5 rounded">
                                                                    {m.exam.subject.name}: {m.score}
                                                                </span>
                                                            ))}
                                                        </span>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}

                {/* ── Security Settings ───────────────────── */}
                <div className="bg-white rounded-xl shadow-xl overflow-hidden border-t-4 border-purple-500">
                    <div className="p-6 md:p-8 flex items-center justify-between flex-wrap gap-4">
                        <div className="flex items-center gap-4">
                            <div className="p-3 bg-purple-50 rounded-lg text-purple-600">
                                <Lock size={24} />
                            </div>
                            <div>
                                <h2 className="text-xl font-bold text-gray-800">Security Settings</h2>
                                <p className="text-sm text-gray-500">Update your password to keep your account secure</p>
                            </div>
                        </div>
                        <Link
                            href="/student/profile/reset-password"
                            className="flex items-center gap-2 bg-slate-800 text-white px-6 py-3 rounded-lg hover:bg-slate-900 transition-all shadow-lg hover:shadow-slate-500/30"
                        >
                            <Lock size={18} />
                            <span>Reset Password</span>
                        </Link>
                    </div>
                </div>
            </div>
        </div>
    );
}

// ─── Reusable component ─────────────────────────────────────────

function InfoField({
    label,
    value,
    icon,
    className = "",
}: {
    label: string;
    value: string;
    icon?: React.ReactNode;
    className?: string;
}) {
    return (
        <div className={`group ${className}`}>
            <label className="flex items-center gap-2 text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">
                <span className="shrink-0">{icon}</span> {label}
            </label>
            <p className="text-gray-900 font-medium text-base break-words border-b border-transparent group-hover:border-gray-200 pb-1 transition-colors">
                {value}
            </p>
        </div>
    );
}
