"use client";

import Image from "next/image";
import Link from "next/link";
import {
    Briefcase,
    IdCard,
    User,
    MapPin,
    Phone,
    Mail,
    ArrowLeft,
    Calendar,
    Globe,
    GraduationCap,
    IndianRupee,
    Book,
    CheckCircle2,
    FileText,
    Award,
} from "lucide-react";
import { useGetPrincipalProfileQuery, type PrincipalFullProfile } from "@/redux/api/principalApi";

// Fields the profile endpoint can return beyond the typed ones. Shown only from real data.
type Extra = Partial<{
    employeeId: string;
    joiningDate: string;
    highestQualification: string;
    qualifications: string;
    salary: number | string;
    currentSalary: number | string;
    status: string;
    officialDocType: string;
    officialDocNumber: string;
}>;

function formatDate(dateStr: string | null | undefined) {
    if (!dateStr) return "—";
    try {
        return new Date(dateStr).toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
        });
    } catch {
        return "—";
    }
}

/** Read-only: the principal's details and photo are changed by the school administration, not here. */
export default function PrincipalProfilePage() {
    const { data, isLoading, isError, refetch } = useGetPrincipalProfileQuery();

    if (isLoading) {
        return (
            <div className="min-h-screen bg-gray-50 pb-12 flex items-center justify-center">
                <div className="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full motion-safe:animate-spin" />
            </div>
        );
    }

    if (!data || isError) {
        return (
            <div className="min-h-screen bg-gray-50 pb-12 flex flex-col items-center justify-center text-center">
                <p className="text-slate-500">Your profile couldn&apos;t be loaded. It might be a temporary problem — try again in a moment.</p>
                <button onClick={() => refetch()} className="mt-4 rounded-lg bg-blue-500 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-600 transition-colors">Try again</button>
            </div>
        );
    }

    const profile = data as PrincipalFullProfile & Extra;
    const photo = profile.profileImage;
    const employeeId = profile.employeeId ?? '—';
    const joiningDate = profile.joiningDate ? formatDate(profile.joiningDate) : '—';
    const rawSalary = profile.currentSalary ?? profile.salary;
    const currentSalary = rawSalary !== null && rawSalary !== undefined && rawSalary !== "" && Number.isFinite(Number(rawSalary)) ? Number(rawSalary) : null;
    const qualifications = profile.highestQualification ?? profile.qualifications ?? '—';
    const status = profile.status ? profile.status.charAt(0).toUpperCase() + profile.status.slice(1).toLowerCase().replace(/_/g, " ") : null;
    const officialDoc = [profile.officialDocType, profile.officialDocNumber].filter(Boolean).join(" - ");
    const isPwd = profile.isPwd;
    const caste = profile.caste ?? '—';
    const nationality = profile.nationality ?? '—';
    const aadharNo = profile.aadharNo ?? '—';
    const identificationMark = profile.identificationMark ?? '—';
    const secondaryContact = profile.secondaryContact ?? '—';

    return (
        <div className="min-h-screen bg-gray-50 pb-12">
            {/* Hero Section */}
            <div className="bg-slate-900 pt-12 pb-32 px-4 sm:px-6 lg:px-8">
                <div className="max-w-7xl mx-auto">
                    <div className="flex items-center space-x-4 mb-6">
                        <Link href="/principal" className="flex items-center space-x-2 text-slate-400 hover:text-white transition-colors">
                            <ArrowLeft size={20} />
                            <span className="font-medium">Back</span>
                        </Link>
                    </div>
                    <div className="flex flex-col md:flex-row items-center md:items-start space-y-6 md:space-y-0 md:space-x-8">
                        <div className="relative group">
                            <div className="w-32 h-32 md:w-40 md:h-40 rounded-full border-4 border-slate-700 overflow-hidden shadow-2xl shrink-0 bg-slate-800">
                                {photo ? (
                                    <Image
                                        src={photo}
                                        alt="Principal Photo"
                                        width={160}
                                        height={160}
                                        unoptimized
                                        className="object-cover w-full h-full"
                                    />
                                ) : (
                                    <div className="w-full h-full flex items-center justify-center bg-slate-700">
                                        <User size={48} className="text-slate-400" />
                                    </div>
                                )}
                            </div>
                        </div>
                        <div className="text-center md:text-left text-white min-w-0">
                            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">{profile.fullName}</h1>
                            <div className="mt-2 flex flex-wrap justify-center md:justify-start gap-4 text-slate-400 font-medium">
                                <span className="flex items-center gap-1">
                                    <Briefcase size={18} className="text-blue-400" />
                                    {profile.designation ?? "Principal"}
                                </span>
                                {profile.department && (
                                    <span className="flex items-center gap-1">
                                        <IdCard size={18} className="text-blue-400" />
                                        {profile.department}
                                    </span>
                                )}
                                {employeeId !== '—' && (
                                    <span className="flex items-center gap-1 font-mono">
                                        <IdCard size={18} className="text-blue-400" />
                                        ID: {employeeId}
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Floating Cards */}
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-24 space-y-8">
                {/* Personal Details Card */}
                <div className="bg-white rounded-xl shadow-xl overflow-hidden border-t-4 border-blue-500">
                    <div className="p-6 md:p-8">
                        <div className="flex items-center gap-4 mb-8">
                            <div className="p-3 bg-blue-50 rounded-lg text-blue-600">
                                <User size={24} />
                            </div>
                            <div>
                                <h2 className="text-xl font-bold text-gray-800">Personal Details</h2>
                                <p className="text-sm text-gray-500">Your personal information. Ask the school administration to correct anything here.</p>
                            </div>
                        </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-6">
                                <InfoField label="Full Name" value={profile.fullName} icon={<User size={16} />} />
                                <InfoField label="Date of Birth" value={formatDate(profile.dob)} icon={<Calendar size={16} />} />
                                <InfoField label="Gender" value={profile.gender} icon={<User size={16} />} />
                                <InfoField label="Email ID" value={profile.email ?? '—'} icon={<Mail size={16} />} />
                                <InfoField label="Primary Contact" value={profile.primaryContact ?? '—'} icon={<Phone size={16} />} />
                                <InfoField label="Secondary / Emergency Contact" value={secondaryContact} icon={<Phone size={16} />} />
                                <InfoField label="Residential Address" value={profile.residentialAddress} icon={<MapPin size={16} />} className="md:col-span-2 lg:col-span-3" />
                                <InfoField label="Nationality" value={nationality} icon={<Globe size={16} />} />
                                <InfoField label="Caste" value={caste} icon={<FileText size={16} />} />
                                <InfoField label="PWD" value={isPwd === undefined || isPwd === null ? '—' : isPwd ? 'Yes' : 'No'} icon={<CheckCircle2 size={16} />} />
                                <InfoField label="Aadhar No." value={aadharNo} icon={<IdCard size={16} />} />
                                <InfoField label="Identification Mark" value={identificationMark} icon={<FileText size={16} />} className="md:col-span-2 lg:col-span-3" />
                            </div>
                    </div>
                </div>

                {/* Professional Details */}
                <div className="bg-white rounded-xl shadow-xl overflow-hidden border-t-4 border-blue-500">
                    <div className="p-6 md:p-8">
                        <div className="flex items-center gap-4 mb-8">
                            <div className="p-3 bg-blue-50 rounded-lg text-blue-600">
                                <Briefcase size={24} />
                            </div>
                            <div>
                                <h2 className="text-xl font-bold text-gray-800">Professional Details</h2>
                                <p className="text-sm text-gray-500">Official records and information</p>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            <InfoField label="Employee ID" value={employeeId} icon={<IdCard size={16} />} />
                            <InfoField label="Designation / Role" value={profile.designation ?? 'Principal'} icon={<Briefcase size={16} />} />
                            <InfoField label="Department" value={profile.department ?? '—'} icon={<Book size={16} />} />
                            <InfoField label="Qualification" value={qualifications} icon={<GraduationCap size={16} />} />
                            <InfoField label="Date of Joining" value={joiningDate} icon={<Calendar size={16} />} />
                            {currentSalary != null && (
                                <InfoField label="Current Salary" value={`₹ ${currentSalary.toLocaleString('en-IN')}`} icon={<IndianRupee size={16} />} />
                            )}
                            {status && (
                                <div>
                                    <p className="flex items-center gap-2 text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">
                                        <Award size={14} /> Status
                                    </p>
                                    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${status === 'Active' ? "bg-emerald-100 text-emerald-800 border border-emerald-200" : "bg-red-100 text-red-800"}`}>
                                        {status}
                                    </span>
                                </div>
                            )}
                            {officialDoc && (
                                <InfoField label="Official Document" value={officialDoc} icon={<FileText size={16} />} className="md:col-span-2" />
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

function InfoField({ label, value, icon, className = "" }: { label: string; value: string; icon?: React.ReactNode; className?: string }) {
    return (
        <div className={`group min-w-0 ${className}`}>
            <p className="flex items-center gap-2 text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">
                {icon} {label}
            </p>
            <p className="text-gray-900 font-medium text-base truncate border-b border-transparent group-hover:border-gray-200 pb-1 transition-colors">
                {value || "—"}
            </p>
        </div>
    );
}
