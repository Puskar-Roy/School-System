"use client";

import { X, User, BookOpen, DollarSign, CheckCircle, XCircle, AlertCircle, Loader2, Pencil } from "lucide-react";
import { useState, type ReactNode } from "react";
import toast from 'react-hot-toast';
import { useGetStudentDetailQuery, useUpdateExamEligibilityMutation, type StudentDetailResponse } from "@/redux/api/accountsApi";
import { useUpdateStudentAcademicMutation, useUpdateStudentPersonalMutation, useUploadStudentPhotoMutation } from "@/redux/api/principalApi";
import { apiErrorMessage } from "@/lib/apiError";
import { emailIssue, phoneIssue } from "@/lib/validation";
import ModalShell from "@/components/principal/ModalShell";
import PhotoUpload from "@/components/PhotoUpload";

export type StudentTab = 'personal' | 'academic' | 'fees';

const rupees = (n: number | null | undefined) => (typeof n === "number" ? `₹${n.toLocaleString("en-IN")}` : "N/A");
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const panel = "bg-white rounded-xl shadow-2xl w-full max-w-4xl max-h-[90dvh] overflow-hidden flex flex-col";

export default function StudentDetailModal({
    studentId,
    photo,
    onClose,
    onStudentUpdate,
    initialTab = 'personal',
}: {
    studentId: string;
    /** From the class list: the student-detail response doesn't carry the photo. */
    photo?: string | null;
    onClose: () => void;
    onStudentUpdate?: () => void;
    initialTab?: StudentTab;
}) {
    const [activeTab, setActiveTab] = useState<StudentTab>(initialTab);
    const [editing, setEditing] = useState(false);
    const { data: student, isLoading, error, refetch } = useGetStudentDetailQuery({ studentId });

    const tabs = [
        { id: 'personal' as StudentTab, label: 'Personal', short: 'Personal', icon: User },
        { id: 'academic' as StudentTab, label: 'Academic & Eligibility', short: 'Eligibility', icon: BookOpen },
        { id: 'fees' as StudentTab, label: 'Fees', short: 'Fees', icon: DollarSign },
    ];

    if (isLoading) {
        return (
            <ModalShell label="Student details" onClose={onClose}>
                <div className={`${panel} items-center justify-center p-12`}>
                    <Loader2 size={48} className="motion-safe:animate-spin text-purple-600 mb-4" />
                    <p className="text-gray-600 font-medium">Loading student details...</p>
                </div>
            </ModalShell>
        );
    }

    if (error || !student) {
        return (
            <ModalShell label="Student details" onClose={onClose}>
                <div className={`${panel} items-center justify-center p-8 sm:p-12`}>
                    <XCircle size={48} className="text-red-500 mb-4" />
                    <p className="text-gray-600 font-medium">Failed to load student details</p>
                    <p className="mt-1 text-sm text-gray-500 text-center">{apiErrorMessage(error, "Check your connection and try again.")}</p>
                    <div className="mt-4 flex gap-3">
                        <button onClick={() => refetch()} className="min-h-10 px-6 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700">
                            Try again
                        </button>
                        <button onClick={onClose} className="min-h-10 px-6 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300">
                            Close
                        </button>
                    </div>
                </div>
            </ModalShell>
        );
    }

    const saved = () => {
        setEditing(false);
        refetch();
        onStudentUpdate?.();
    };

    return (
        <ModalShell label={`Details of ${student.fullName}`} onClose={onClose}>
            <div className={panel}>
                {/* Header */}
                <div className="shrink-0 bg-purple-600 text-white p-4 sm:p-6">
                    <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                            {student.classRoll != null && (
                                <span className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-lg bg-white/15 leading-none">
                                    <span className="text-[10px] uppercase tracking-wide text-purple-100">Roll</span>
                                    <span className="text-lg font-bold">{student.classRoll}</span>
                                </span>
                            )}
                            <div className="min-w-0">
                                <h2 className="text-xl sm:text-2xl font-bold truncate">{student.fullName}</h2>
                                <p className="text-purple-100 text-sm mt-0.5 truncate">
                                    {student.classroom?.name || 'N/A'} • Adm. {student.admissionNumber}
                                </p>
                            </div>
                        </div>
                        <button onClick={onClose} aria-label="Close" className="flex h-10 w-10 shrink-0 items-center justify-center text-white hover:bg-white/20 rounded-lg transition">
                            <X size={24} />
                        </button>
                    </div>
                </div>

                {/* Tabs */}
                <div className="shrink-0 border-b border-gray-200 bg-gray-50">
                    <div role="tablist" aria-label="Student record" className="flex gap-1 p-2 overflow-x-auto">
                        {tabs.map((tab) => {
                            const Icon = tab.icon;
                            return (
                                <button
                                    key={tab.id}
                                    role="tab"
                                    aria-selected={activeTab === tab.id}
                                    onClick={() => { setActiveTab(tab.id); setEditing(false); }}
                                    className={`flex min-h-10 shrink-0 items-center gap-2 px-3 sm:px-4 py-2 rounded-lg font-medium transition whitespace-nowrap ${activeTab === tab.id
                                        ? 'bg-white text-purple-600 shadow-sm'
                                        : 'text-gray-600 hover:bg-white/50'
                                        }`}
                                >
                                    <Icon size={18} />
                                    <span className="sm:hidden">{tab.short}</span>
                                    <span className="hidden sm:inline">{tab.label}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Content */}
                <div role="tabpanel" className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
                    {activeTab === 'personal' && (editing
                        ? <EditDetails student={student} onCancel={() => setEditing(false)} onSaved={saved} />
                        : <PersonalTab student={student} photo={photo} onEdit={() => setEditing(true)} />)}
                    {activeTab === 'academic' && <AcademicTab student={student} onChanged={saved} />}
                    {activeTab === 'fees' && <FeesTab student={student} />}
                </div>

                {/* Footer */}
                {!editing && (
                    <div className="shrink-0 border-t border-gray-200 p-4 sm:p-6 bg-gray-50">
                        <div className="flex justify-end">
                            <button
                                onClick={onClose}
                                className="min-h-10 px-6 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors font-medium"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </ModalShell>
    );
}

// ─── Read-only details ──────────────────────────────────────────────────

function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
    return (
        <section className="py-5 first:pt-0 last:pb-0">
            <div className="mb-3 flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-gray-500">{title}</h3>
                {action}
            </div>
            <dl className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">{children}</dl>
        </section>
    );
}

function Item({ label, value, wide }: { label: string; value: string | null | undefined; wide?: boolean }) {
    return (
        <div className={`min-w-0 ${wide ? "sm:col-span-2" : ""}`}>
            <dt className="text-xs font-medium text-gray-500">{label}</dt>
            <dd className={`mt-0.5 break-words ${value ? "text-gray-900" : "text-gray-400"}`}>{value || "Not added"}</dd>
        </div>
    );
}

const sentence = (s: string | null | undefined) => (s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : null);

function PersonalTab({ student, photo, onEdit }: { student: StudentDetailResponse; photo?: string | null; onEdit: () => void }) {
    const [uploadPhoto] = useUploadStudentPhotoMutation();
    return (
        <div className="divide-y divide-gray-100">
            <div className="pb-5">
                <PhotoUpload
                    name={student.fullName}
                    image={photo}
                    accent="purple"
                    note="Printed on the student's admit card and report card."
                    onUpload={async (imageUrl) => (await uploadPhoto({ studentId: student.studentId, classroomId: student.classroom.id, imageUrl }).unwrap()).imageUrl}
                />
            </div>
            <Section
                title="Basic information"
                action={
                    <button onClick={onEdit} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-purple-300 px-3 text-sm font-medium text-purple-600 hover:bg-purple-50 transition-colors">
                        <Pencil size={15} />
                        Edit details
                    </button>
                }
            >
                <Item label="Full name" value={student.fullName} />
                <Item label="Date of birth" value={student.dob ? new Date(student.dob).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : null} />
                <Item label="Gender" value={sentence(student.gender)} />
                <Item label="Transport" value={student.transportOpted ? "Uses school transport" : "Doesn't use school transport"} />
            </Section>
            <Section title="Contact">
                <Item label="Primary contact" value={student.primaryContact} />
                <Item label="Secondary contact" value={student.secondaryContact} />
                <Item label="Contact email" value={student.email} />
                <Item label="Address" value={student.residentialAddress} wide />
            </Section>
            <Section title="Parent / guardian">
                <Item label="Name" value={student.parentName} />
                <Item label="Contact" value={student.parentContact} />
            </Section>
            <Section title="Classroom">
                <Item label="Class" value={student.classroom?.name} />
                <Item label="Class roll" value={student.classRoll != null ? String(student.classRoll) : null} />
                <Item label="Admission number" value={student.admissionNumber} />
                <Item label="Admission roll" value={student.rollNumber} />
            </Section>
        </div>
    );
}

// ─── Editing (existing PATCH /principal/students/:id/personal and /academic) ──

const fieldCls = "mt-1 min-h-10 w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 focus:outline-none focus:border-purple-600 focus:ring-2 focus:ring-purple-600/20";
const labelCls = "block text-sm font-semibold text-gray-700";

function EditDetails({ student, onCancel, onSaved }: { student: StudentDetailResponse; onCancel: () => void; onSaved: () => void }) {
    const [updatePersonal, { isLoading: savingPersonal }] = useUpdateStudentPersonalMutation();
    const [updateAcademic, { isLoading: savingAcademic }] = useUpdateStudentAcademicMutation();
    const initial = {
        fullName: student.fullName ?? "",
        dob: student.dob ? String(student.dob).slice(0, 10) : "",
        gender: student.gender ?? "",
        primaryContact: student.primaryContact ?? "",
        secondaryContact: student.secondaryContact ?? "",
        email: student.email ?? "",
        residentialAddress: student.residentialAddress ?? "",
        parentName: student.parentName ?? "",
        parentContact: student.parentContact ?? "",
    };
    const [form, setForm] = useState(initial);
    const set = (key: keyof typeof initial) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm({ ...form, [key]: e.target.value });
    const saving = savingPersonal || savingAcademic;

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        const issues: Array<[string, string | null]> = [
            ["Full name", form.fullName.trim() ? null : "Enter the student's full name."],
            ["Primary contact", phoneIssue(form.primaryContact) ?? (form.primaryContact.trim() ? null : "Enter a contact number.")],
            ["Secondary contact", phoneIssue(form.secondaryContact)],
            ["Contact email", form.email.trim() ? emailIssue(form.email) : null],
            ["Parent contact", phoneIssue(form.parentContact)],
        ];
        const first = issues.find(([, issue]) => issue);
        if (first) {
            toast.error(`${first[0]}: ${first[1]}`);
            return;
        }
        // Send only what changed, so untouched fields are never overwritten.
        const changed = (key: keyof typeof initial) => form[key].trim() !== initial[key].trim();
        const personal: Record<string, string> = {};
        for (const key of ["fullName", "dob", "gender", "primaryContact", "secondaryContact", "email", "residentialAddress"] as const) if (changed(key)) personal[key] = form[key].trim();
        const academic: Record<string, string> = {};
        for (const key of ["parentName", "parentContact"] as const) if (changed(key)) academic[key] = form[key].trim();
        if (Object.keys(personal).length === 0 && Object.keys(academic).length === 0) {
            toast("No changes to save.");
            onCancel();
            return;
        }
        try {
            if (Object.keys(personal).length) await updatePersonal({ studentId: student.studentId, data: personal }).unwrap();
            if (Object.keys(academic).length) await updateAcademic({ studentId: student.studentId, data: academic }).unwrap();
            toast.success(`${form.fullName.trim()}'s details saved.`);
            onSaved();
        } catch (err) {
            toast.error(apiErrorMessage(err, "Details not saved. Check them and try again."));
        }
    };

    return (
        <form onSubmit={save} noValidate className="space-y-6">
            <div>
                <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-gray-500">Basic information</h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className={`${labelCls} sm:col-span-2`}>Full name <span className="text-red-500">*</span><input value={form.fullName} onChange={set("fullName")} className={fieldCls} /></label>
                    <label className={labelCls}>Date of birth<input type="date" value={form.dob} onChange={set("dob")} max={new Date().toISOString().slice(0, 10)} className={fieldCls} /></label>
                    <label className={labelCls}>Gender
                        <select value={form.gender} onChange={set("gender")} className={fieldCls}>
                            <option value="">Not added</option>
                            <option value="MALE">Male</option>
                            <option value="FEMALE">Female</option>
                            <option value="OTHER">Other</option>
                            {form.gender && !["MALE", "FEMALE", "OTHER"].includes(form.gender) && <option value={form.gender}>{form.gender}</option>}
                        </select>
                    </label>
                </div>
            </div>
            <div>
                <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-gray-500">Contact</h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className={labelCls}>Primary contact <span className="text-red-500">*</span><input type="tel" value={form.primaryContact} onChange={set("primaryContact")} className={fieldCls} /></label>
                    <label className={labelCls}>Secondary contact<input type="tel" value={form.secondaryContact} onChange={set("secondaryContact")} className={fieldCls} /></label>
                    <label className={`${labelCls} sm:col-span-2`}>Contact email<input type="email" value={form.email} onChange={set("email")} className={fieldCls} /></label>
                    <label className={`${labelCls} sm:col-span-2`}>Address<textarea rows={2} value={form.residentialAddress} onChange={set("residentialAddress")} className={fieldCls} /></label>
                </div>
            </div>
            <div>
                <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-gray-500">Parent / guardian</h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className={labelCls}>Name<input value={form.parentName} onChange={set("parentName")} className={fieldCls} /></label>
                    <label className={labelCls}>Contact<input type="tel" value={form.parentContact} onChange={set("parentContact")} className={fieldCls} /></label>
                </div>
            </div>
            <p className="text-xs text-gray-500">The student&apos;s sign-in email and password are not changed here.</p>
            <div className="flex flex-col-reverse gap-3 border-t border-gray-200 pt-4 sm:flex-row sm:justify-end">
                <button type="button" onClick={onCancel} className="min-h-10 px-6 py-2 border-2 border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors font-medium">Cancel</button>
                <button type="submit" disabled={saving} className="min-h-10 px-6 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 transition-colors font-medium">{saving ? "Saving..." : "Save details"}</button>
            </div>
        </form>
    );
}

// ─── Academic and exam eligibility ──────────────────────────────────────

function AcademicTab({ student, onChanged }: { student: StudentDetailResponse; onChanged: () => void }) {
    const [updateEligibility, { isLoading: updating }] = useUpdateExamEligibilityMutation();
    const [confirming, setConfirming] = useState(false);
    const eligible = student.examEligibility;
    const due = student.kpis?.totalDue ?? null;
    const earlier = student.kpis?.earlierDueTotal ?? 0;

    const change = async () => {
        const next = !eligible;
        try {
            await updateEligibility({ studentId: student.studentId, examEligibility: next }).unwrap();
            toast.success(next ? `${student.fullName} is now eligible for exams.` : `${student.fullName} is no longer eligible for exams.`);
            setConfirming(false);
            onChanged();
        } catch (err) {
            toast.error(apiErrorMessage(err, "Couldn't change exam eligibility. Try again in a moment."));
        }
    };

    return (
        <div className="space-y-6">
            <section className={`rounded-lg border p-4 sm:p-5 ${eligible ? "border-green-200 bg-green-50" : "border-red-200 bg-red-50"}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                        <p className="text-sm font-medium text-gray-600">Exam eligibility</p>
                        <p className={`mt-1 flex items-center gap-2 text-lg font-bold ${eligible ? "text-green-700" : "text-red-700"}`}>
                            {eligible ? <CheckCircle size={20} /> : <XCircle size={20} />}
                            {eligible ? "Eligible" : "Not eligible"}
                        </p>
                        <p className="mt-1 text-sm text-gray-600">
                            {eligible ? "Admit cards can be issued for this student." : "No admit card can be issued until the student is made eligible."}
                        </p>
                    </div>
                </div>

                <div className="mt-4 border-t border-black/5 pt-4">
                    <p className="text-sm font-semibold text-gray-700">Fee position</p>
                    {due == null ? (
                        <p className="mt-1 text-sm text-gray-600">No fee summary for this student yet.</p>
                    ) : due > 0 ? (
                        <p className="mt-1 flex items-start gap-2 text-sm text-amber-800">
                            <AlertCircle size={16} className="mt-0.5 shrink-0" />
                            {rupees(due)} is still due this year{earlier > 0 ? ` (plus ${rupees(earlier)} from earlier years)` : ""}. Check it against the school&apos;s fee-eligibility rules before making the student eligible.
                        </p>
                    ) : (
                        <p className="mt-1 flex items-start gap-2 text-sm text-green-800">
                            <CheckCircle size={16} className="mt-0.5 shrink-0" />
                            Nothing is due{earlier > 0 ? ` this year, but ${rupees(earlier)} is still owed from earlier years` : ""}.
                        </p>
                    )}
                </div>

                <div className="mt-4">
                    {!eligible && (
                        <ol className="mb-3 list-decimal space-y-1 pl-5 text-sm text-gray-700">
                            <li>Check the fee position above (the Fees tab has the month-by-month record).</li>
                            <li>If the payment conditions are met, make the student eligible. The Accountant can do this too.</li>
                        </ol>
                    )}
                    {confirming ? (
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                            <p className="text-sm font-medium text-gray-800">{eligible ? `Mark ${student.fullName} as not eligible?` : `Make ${student.fullName} eligible for exams?`}</p>
                            <div className="flex gap-2">
                                <button onClick={change} disabled={updating} className={`min-h-10 rounded-lg px-4 text-sm font-semibold text-white disabled:opacity-50 ${eligible ? "bg-red-600 hover:bg-red-700" : "bg-green-600 hover:bg-green-700"}`}>
                                    {updating ? "Saving..." : "Confirm"}
                                </button>
                                <button onClick={() => setConfirming(false)} disabled={updating} className="min-h-10 rounded-lg bg-white px-4 text-sm font-medium text-gray-700 border border-gray-300 hover:bg-gray-50">Cancel</button>
                            </div>
                        </div>
                    ) : (
                        <button
                            onClick={() => setConfirming(true)}
                            className={`min-h-10 rounded-lg px-4 text-sm font-semibold ${eligible ? "border border-red-300 bg-white text-red-700 hover:bg-red-50" : "bg-green-600 text-white hover:bg-green-700"}`}
                        >
                            {eligible ? "Mark not eligible" : "Make eligible"}
                        </button>
                    )}
                </div>
            </section>

            <div className="divide-y divide-gray-100">
                <Section title="Academic">
                    <Item label="Admission number" value={student.admissionNumber} />
                    <Item label="Class" value={student.classroom?.name} />
                    <Item label="Class roll" value={student.classRoll != null ? String(student.classRoll) : null} />
                    <Item label="Admission date" value={student.admissionDate ? new Date(student.admissionDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : null} />
                </Section>
                <Section title="Fee structure">
                    <Item label="Tuition fees (monthly)" value={rupees(student.feeStructure?.tuitionFees)} />
                    <Item label="Annual charges" value={rupees(student.feeStructure?.annualCharges)} />
                    <Item label="Transport" value={student.transportOpted ? 'Opted' : 'Not opted'} />
                </Section>
            </div>
        </div>
    );
}

function FeesTab({ student }: { student: StudentDetailResponse }) {
    const kpis = student.kpis;
    const status = !kpis ? 'UNKNOWN' : kpis.totalDue > 0 ? 'PENDING' : 'CLEARED';
    const statusColor = status === 'CLEARED' ? 'text-green-600 bg-green-50 border-green-200' : status === 'PENDING' ? 'text-yellow-600 bg-yellow-50 border-yellow-200' : 'text-gray-600 bg-gray-50 border-gray-200';
    // Months before the student joined are never billed, so they aren't listed as unpaid.
    const months = (student.monthlyBreakdown ?? []).filter((m) => m.billable);

    return (
        <div className="space-y-6">
            <div className={`border-2 rounded-lg p-4 sm:p-6 ${statusColor}`}>
                <div className="flex items-center justify-between">
                    <div>
                        <p className="text-sm font-medium opacity-80">Fee Status</p>
                        <p className="text-2xl sm:text-3xl font-bold mt-1">{status}</p>
                    </div>
                    {status === 'CLEARED' ? <CheckCircle size={32} /> : status === 'PENDING' ? <AlertCircle size={32} /> : <DollarSign size={32} />}
                </div>
            </div>

            <dl className="grid grid-cols-3 gap-2 sm:gap-4">
                <div className="rounded-lg bg-blue-50 p-3 sm:p-4">
                    <dt className="text-blue-600 font-medium text-xs sm:text-sm">Total Paid</dt>
                    <dd className="text-blue-900 font-bold text-base sm:text-2xl mt-1">{rupees(kpis?.totalPaid ?? 0)}</dd>
                </div>
                <div className="rounded-lg bg-red-50 p-3 sm:p-4">
                    <dt className="text-red-600 font-medium text-xs sm:text-sm">Total Due</dt>
                    <dd className="text-red-900 font-bold text-base sm:text-2xl mt-1">{rupees(kpis?.totalDue ?? 0)}</dd>
                </div>
                <div className="rounded-lg bg-green-50 p-3 sm:p-4">
                    <dt className="text-green-600 font-medium text-xs sm:text-sm">Paid Months</dt>
                    <dd className="text-green-900 font-bold text-base sm:text-2xl mt-1">{kpis ? `${kpis.paidMonths} of ${kpis.paidMonths + kpis.unpaidMonths}` : 0}</dd>
                </div>
            </dl>

            {months.length > 0 && (
                <div>
                    <h3 className="mb-2 text-sm font-semibold uppercase tracking-wider text-gray-500">Payment History</h3>
                    <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200">
                        {months.map((m) => (
                            <li key={`${m.year}-${m.month}`} className="flex items-center justify-between gap-3 px-4 py-3">
                                <div className="min-w-0">
                                    <p className="font-semibold text-gray-900">{MONTHS[m.month - 1]} {m.year}</p>
                                    <p className="text-sm text-gray-600 mt-0.5">
                                        {m.isPaid
                                            ? `${rupees(m.paidAmount)} • ${m.paymentMode ? m.paymentMode.toLowerCase() : 'N/A'}`
                                            : `${rupees(m.balance ?? m.totalAmount)} due`}
                                    </p>
                                </div>
                                <span className={`shrink-0 px-3 py-1 rounded-full text-xs font-semibold ${m.isPaid ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                                    {m.isPaid ? 'Paid' : 'Unpaid'}
                                </span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
}
