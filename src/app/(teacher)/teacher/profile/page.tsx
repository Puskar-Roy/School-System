"use client";

import Image from "next/image";
import Link from "next/link";
import {
    Briefcase,
    IdCard,
    Calendar,
    User,
    MapPin,
    Phone,
    Mail,
    IndianRupee,
    GraduationCap,
    Book,
    ArrowLeft,
    Globe,
    CheckCircle2,
    FileText,
    Award,
    School,
    Droplet,
} from "lucide-react";
import { useGetTeacherProfileQuery, type TeacherFullProfile } from "@/redux/api/teacherApi";

// Fields the full-profile endpoint can return beyond the typed ones.
type Extra = Partial<{
    joiningDate: string;
    department: string;
    secondaryContact: string;
    nationality: string;
    caste: string;
    isPwd: boolean;
    aadharNo: string;
    identificationMark: string;
    bloodGroup: string;
    officialDocType: string;
    officialDocNumber: string;
}>;

function formatDate(dateStr: string | null | undefined) {
    if (!dateStr) return "—";
    try {
        const d = new Date(dateStr);
        if (Number.isNaN(d.getTime())) return "—";
        return d.toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
        });
    } catch {
        return "—";
    }
}

export default function TeacherProfilePage() {
    const { data, isLoading, isError, refetch } = useGetTeacherProfileQuery();
    if (isLoading) {
        return (
            <div className="min-h-screen bg-gray-50 pb-12 flex items-center justify-center">
                <div className="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
            </div>
        );
    }

    if (!data || isError) {
        return (
            <div className="min-h-screen bg-gray-50 pb-12 flex flex-col items-center justify-center text-center">
                <p className="text-slate-700 font-medium">Your profile couldn&apos;t be loaded.</p>
                <p className="text-slate-500 text-sm mt-1">It might be a temporary problem — try again in a moment.</p>
                <button onClick={() => refetch()} className="mt-4 px-5 py-2 rounded-lg border-2 border-gray-300 text-gray-700 font-medium hover:bg-white transition-colors">
                    Try again
                </button>
            </div>
        );
    }

    const profile = data as TeacherFullProfile & Extra;
    const photo = profile.profileImage;
    const employeeId = profile.employeeId || '—';
    const joiningDate = formatDate(profile.joiningDate);
    const designation = profile.designation || 'Teacher';
    const department = profile.department || '—';
    const currentSalary = profile.salary;
    const status = profile.status || '—';
    const officialDoc = [profile.officialDocType, profile.officialDocNumber].filter(Boolean).join(' - ') || '—';
    const secondaryContact = profile.secondaryContact || '—';
    const nationality = profile.nationality || '—';
    const caste = profile.caste || '—';
    const pwd = profile.isPwd === undefined || profile.isPwd === null ? '—' : profile.isPwd ? 'Yes' : 'No';
    const aadharNo = profile.aadharNo || '—';
    const identificationMark = profile.identificationMark || '—';
    const bloodGroup = profile.bloodGroup || '—';
    const salary = currentSalary !== null && currentSalary !== undefined && currentSalary !== '' && Number.isFinite(Number(currentSalary))
        ? `₹ ${Number(currentSalary).toLocaleString('en-IN')}`
        : '—';
    const classrooms = [...(profile.assignedClassrooms ?? [])].sort((a, b) => Number(b.isClassTeacher) - Number(a.isClassTeacher) || a.name.localeCompare(b.name, "en-IN", { numeric: true }));

    return (
        <div className="min-h-screen bg-gray-50 pb-12">
            {/* Hero Section */}
            <div className="bg-slate-900 pt-12 pb-32 px-4 sm:px-6 lg:px-8">
                <div className="max-w-7xl mx-auto">
                    <div className="flex items-center space-x-4 mb-6">
                        <Link href="/teacher" className="flex items-center space-x-2 text-slate-400 hover:text-white transition-colors">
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
                                        alt="Teacher Photo"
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
                        <div className="text-center md:text-left text-white">
                            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">{profile.fullName}</h1>
                            <div className="mt-2 flex flex-wrap justify-center md:justify-start gap-4 text-slate-400 font-medium">
                                <span className="flex items-center gap-1">
                                    <Briefcase size={18} className="text-blue-400" />
                                    {designation}
                                </span>
                                <span className="flex items-center gap-1 font-mono">
                                    <IdCard size={18} className="text-blue-400" />
                                    ID: {employeeId}
                                </span>
                                <span className="flex items-center gap-1">
                                    <Calendar size={18} className="text-blue-400" />
                                    {status}
                                </span>
                                {profile.classTeacherOf && (
                                    <span className="flex items-center gap-1">
                                        <User size={18} className="text-emerald-400" />
                                        Class Teacher: {profile.classTeacherOf.name}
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
                                <p className="text-sm text-gray-500">Your personal information. Only the school office can change your details or photo.</p>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-6">
                            <InfoField label="Full Name" value={profile.fullName} icon={<User size={16} />} />
                            <InfoField label="Date of Birth" value={formatDate(profile.dob)} icon={<Calendar size={16} />} />
                            <InfoField label="Gender" value={profile.gender} icon={<User size={16} />} />
                            <InfoField label="Email ID" value={profile.email || profile.userEmail || "—"} icon={<Mail size={16} />} />
                            <InfoField label="Primary Contact" value={profile.primaryContact || "—"} icon={<Phone size={16} />} />
                            <InfoField label="Secondary / Emergency Contact" value={secondaryContact} icon={<Phone size={16} />} />
                            <InfoField label="Nationality" value={nationality} icon={<Globe size={16} />} />
                            <InfoField label="Caste" value={caste} icon={<FileText size={16} />} />
                            <InfoField label="PWD" value={pwd} icon={<CheckCircle2 size={16} />} />
                            <InfoField label="Aadhar No." value={aadharNo} icon={<IdCard size={16} />} />
                            <InfoField label="Blood Group" value={bloodGroup} icon={<Droplet size={16} />} />
                            <InfoField label="Identification Mark" value={identificationMark} icon={<FileText size={16} />} className="md:col-span-2 lg:col-span-3" />
                            <InfoField label="Residential Address" value={profile.residentialAddress} icon={<MapPin size={16} />} className="md:col-span-2 lg:col-span-3" />
                        </div>
                    </div>
                </div>

                {/* Professional Details Section */}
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
                            <InfoField label="Designation" value={designation} icon={<Briefcase size={16} />} />
                            <InfoField label="Department / Subject(s)" value={department} icon={<Book size={16} />} />
                            <InfoField label="Highest Qualification" value={profile.highestQualification || "—"} icon={<GraduationCap size={16} />} />
                            <InfoField label="Date of Joining" value={joiningDate} icon={<Calendar size={16} />} />
                            <InfoField label="Current Salary" value={salary} icon={<IndianRupee size={16} />} />
                            <div>
                                <label className="flex items-center gap-2 text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">
                                    <Award size={14} /> Status
                                </label>
                                <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${status === 'Active' || status === 'ACTIVE' ? "bg-emerald-100 text-emerald-800 border border-emerald-200" : "bg-red-100 text-red-800"}`}>
                                    {status}
                                </span>
                            </div>
                            <InfoField label="Official Document" value={officialDoc} icon={<FileText size={16} />} className="md:col-span-2" />
                        </div>
                    </div>
                </div>

                {/* Classes and subjects */}
                <div className="bg-white rounded-xl shadow-xl overflow-hidden border-t-4 border-blue-500">
                    <div className="p-6 md:p-8">
                        <div className="flex items-center gap-4 mb-8">
                            <div className="p-3 bg-blue-50 rounded-lg text-blue-600">
                                <School size={24} />
                            </div>
                            <div>
                                <h2 className="text-xl font-bold text-gray-800">Classes and Subjects</h2>
                                <p className="text-sm text-gray-500">What the school has assigned to you this year</p>
                            </div>
                        </div>

                        {classrooms.length === 0 ? (
                            <p className="text-sm text-gray-500">No classes are assigned to you yet.</p>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {classrooms.map((c) => (
                                    <Link key={c.id} href={`/teacher/classroom/${c.id}`} className="group rounded-lg border border-gray-200 p-4 hover:border-blue-300 hover:bg-blue-50/40 transition-colors">
                                        <div className="flex items-start justify-between gap-2">
                                            <p className="font-semibold text-gray-800 group-hover:text-blue-600 transition-colors">{c.name}</p>
                                            {c.isClassTeacher && <span className="shrink-0 rounded-full bg-emerald-50 border border-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-700">Class Teacher</span>}
                                        </div>
                                        <p className="mt-1 text-sm text-gray-600">{c.subjects.length ? c.subjects.join(", ") : "No subjects assigned"}</p>
                                        <p className="mt-2 text-xs text-gray-500">{c.studentCount.toLocaleString("en-IN")} {c.studentCount === 1 ? "Student" : "Students"}</p>
                                    </Link>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}

function InfoField({ label, value, icon, className = "" }: { label: string; value: string; icon?: React.ReactNode; className?: string }) {
    return (
        <div className={`group min-w-0 ${className}`}>
            <label className="flex items-center gap-2 text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">
                {icon} {label}
            </label>
            <p className="text-gray-900 font-medium text-base break-words border-b border-transparent group-hover:border-gray-200 pb-1 transition-colors">
                {value || "—"}
            </p>
        </div>
    );
}
