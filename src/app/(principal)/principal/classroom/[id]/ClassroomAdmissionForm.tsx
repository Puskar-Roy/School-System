"use client";

import { useState } from "react";
import { X, User as UserIcon, Eye, EyeOff } from "lucide-react";
import toast from 'react-hot-toast';
import { useAddStudentMutation, type ClassroomSummary } from "@/redux/api/principalApi";
import { apiErrorMessage } from "@/lib/apiError";
import { todayLocal } from "@/lib/dates";
import { aadhaarIssue, emailIssue, passwordIssue, phoneIssue } from "@/lib/validation";
import ModalShell from "@/components/principal/ModalShell";

const label = "block text-sm font-semibold text-gray-700 mb-1.5";
const input = "w-full border border-gray-300 rounded-lg p-2.5 text-gray-900 transition focus:outline-none focus:border-purple-600 focus:ring-2 focus:ring-purple-600/20";

export default function ClassroomAdmissionForm({
    classroom,
    classroomId,
    onClose,
    onSuccess,
}: {
    classroom: ClassroomSummary;
    classroomId: string;
    onClose: () => void;
    onSuccess: () => void;
}) {
    const [addStudent, { isLoading }] = useAddStudentMutation();
    const [showPassword, setShowPassword] = useState(false);

    const currentYear = new Date().getFullYear();

    const generateAdmissionNo = () => {
        const suffix = String(Math.floor(Math.random() * 9999)).padStart(4, '0');
        return `MLZS/${currentYear}/${classroomId.substring(0, 4).toUpperCase()}/${suffix}`;
    };

    const [admissionNumber] = useState(generateAdmissionNo);

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const form = e.currentTarget;
        const formData = new FormData(form);
        const get = (key: string) => ((formData.get(key) as string | null) ?? "").trim();

        const fullName = get("fullName");
        const dob = get("dob");
        const gender = get("gender");
        const residentialAddress = get("residentialAddress");
        const primaryContact = get("primaryContact");
        const secondaryContact = get("secondaryContact");
        const nationality = get("nationality");
        const caste = get("caste");
        const isPwd = get("isPwd") === "yes";
        const aadharNo = get("aadharNo");
        const identificationMark = get("identificationMark");
        // Fees are billed from the admission month, so a student joining mid-year isn't charged for earlier months.
        const admissionDate = get("admissionDate") || todayLocal();

        const fatherName = get("fatherName");
        const fatherContact = get("fatherContact");
        const motherName = get("motherName");
        const motherContact = get("motherContact");

        // Transportation: "yes" → opted-in, "no" → not opted-in
        const transportOpted = get("transportOpted") === "yes";

        const password = formData.get("password") as string;
        if (!password) {
            toast.error("Set a login password for the student.");
            return;
        }

        const issues: Array<[string, string | null]> = [
            ["Password", passwordIssue(password)],
            ["Email", get("email") ? emailIssue(get("email")) : null],
            ["Primary contact", phoneIssue(primaryContact) ?? (primaryContact ? null : "Enter a contact number.")],
            ["Emergency contact", phoneIssue(secondaryContact)],
            ["Father's phone", phoneIssue(fatherContact)],
            ["Mother's phone", phoneIssue(motherContact)],
            ["Aadhaar number", aadhaarIssue(aadharNo)],
        ];
        const firstIssue = issues.find(([, issue]) => issue);
        if (firstIssue) {
            toast.error(`${firstIssue[0]}: ${firstIssue[1]}`);
            return;
        }

        const email = get("email") || `${fullName.toLowerCase().replace(/\s+/g, '.')}@student.mlzs.edu.in`;

        // Combine parents into parentName / parentContact columns
        const combinedParentName = [fatherName, motherName].filter(Boolean).join(" / ");
        const combinedParentContact = [fatherContact, motherContact].filter(Boolean).join(" / ");

        try {
            await addStudent({
                userEmail: email,
                password,
                admissionNumber,
                admissionDate,
                admissionYear: Number(admissionDate.slice(0, 4)) || currentYear,
                fullName,
                dob,
                gender,
                residentialAddress,
                primaryContact,
                secondaryContact: secondaryContact || undefined,
                nationality: nationality || "Indian",
                caste: caste || undefined,
                isPwd,
                aadharNo: aadharNo || undefined,
                identificationMark: identificationMark || undefined,
                parentName: combinedParentName || undefined,
                parentContact: combinedParentContact || undefined,
                transportOpted,
                classroomId,
            }).unwrap();

            toast.success(`${fullName} admitted to ${classroom.name}.`);
            onSuccess();
        } catch (err) {
            toast.error(apiErrorMessage(err, "Couldn't admit the student. Check the details and try again."));
        }
    };

    return (
        <ModalShell label="Admit new student" onClose={onClose}>
            <div className="bg-white rounded-xl shadow-xl w-full max-w-4xl max-h-[90dvh] flex flex-col overflow-hidden">
                {/* Header */}
                <div className="shrink-0 bg-purple-600 text-white p-4 sm:p-6 flex items-center justify-between gap-3">
                    <div>
                        <h2 className="text-2xl font-bold">Admit New Student</h2>
                        <p className="text-purple-100 text-sm mt-1">{classroom.name} &mdash; Grade {classroom.grade}</p>
                    </div>
                    <button onClick={onClose} aria-label="Close" className="flex h-10 w-10 shrink-0 items-center justify-center text-white hover:bg-white/20 rounded-lg transition">
                        <X size={24} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
                    <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
                    <p className="rounded-lg bg-gray-50 border border-gray-200 px-4 py-3 text-sm text-gray-600">
                        Admission number <span className="font-semibold text-gray-900">{admissionNumber}</span> will be given to this student.
                    </p>

                    {/* Login Credentials */}
                    <div className="border-t pt-4">
                        <h3 className="font-semibold text-gray-700 mb-3 flex items-center space-x-2">
                            <UserIcon size={18} />
                            <span>Login Credentials</span>
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label htmlFor="adm-email" className={label}>Student Email<span className="text-red-500">*</span></label>
                                <input id="adm-email" name="email" type="email" required autoComplete="off" className={input} placeholder="student@mlzs.edu.in" />
                            </div>
                            <div>
                                <label htmlFor="adm-password" className={label}>Password <span className="text-red-500">*</span></label>
                                <div className="relative">
                                    <input
                                        id="adm-password"
                                        name="password"
                                        type={showPassword ? "text" : "password"}
                                        required
                                        autoComplete="new-password"
                                        className={`${input} pr-10`}
                                        placeholder="Set student login password"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword(!showPassword)}
                                        aria-label={showPassword ? "Hide password" : "Show password"}
                                        aria-pressed={showPassword}
                                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                                    >
                                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Personal Details */}
                    <div className="border-t pt-4">
                        <h3 className="font-semibold text-gray-700 mb-3 flex items-center space-x-2">
                            <UserIcon size={18} />
                            <span>Personal Details</span>
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="sm:col-span-2">
                                <label htmlFor="adm-fullName" className={label}>Full Name <span className="text-red-500">*</span></label>
                                <input id="adm-fullName" name="fullName" required className={input} placeholder="Enter student's full name" />
                            </div>
                            <div>
                                <label htmlFor="adm-dob" className={label}>Date of Birth <span className="text-red-500">*</span></label>
                                <input id="adm-dob" name="dob" type="date" max={todayLocal()} required className={input} />
                            </div>
                            <div>
                                <label htmlFor="adm-admissionDate" className={label}>Admission Date <span className="text-red-500">*</span></label>
                                <input id="adm-admissionDate" name="admissionDate" type="date" defaultValue={todayLocal()} required aria-describedby="adm-admissionDate-hint" className={input} />
                                <p id="adm-admissionDate-hint" className="mt-1 text-xs text-gray-500">Fees are billed from this month onwards.</p>
                            </div>
                            <div>
                                <label htmlFor="adm-gender" className={label}>Gender <span className="text-red-500">*</span></label>
                                <select id="adm-gender" name="gender" required className={input}>
                                    <option value="">Select Gender</option>
                                    <option value="MALE">Male</option>
                                    <option value="FEMALE">Female</option>
                                    <option value="OTHER">Other</option>
                                </select>
                            </div>
                            <div>
                                <label htmlFor="adm-nationality" className={label}>Nationality</label>
                                <input id="adm-nationality" name="nationality" className={input} placeholder="Nationality" defaultValue="Indian" />
                            </div>
                            <div>
                                <label htmlFor="adm-caste" className={label}>Caste</label>
                                <input id="adm-caste" name="caste" className={input} placeholder="Caste" />
                            </div>
                            <div>
                                <label htmlFor="adm-isPwd" className={label}>PWD (Yes/No)</label>
                                <select id="adm-isPwd" name="isPwd" className={input}>
                                    <option value="no">No</option>
                                    <option value="yes">Yes</option>
                                </select>
                            </div>
                            <div>
                                <label htmlFor="adm-aadharNo" className={label}>Aadhar No.</label>
                                <input id="adm-aadharNo" name="aadharNo" inputMode="numeric" maxLength={12} className={input} placeholder="12-digit Aadhar" />
                            </div>
                            <div>
                                <label htmlFor="adm-identificationMark" className={label}>Identification Mark (if any)</label>
                                <input id="adm-identificationMark" name="identificationMark" className={input} placeholder="e.g., mole on left cheek" />
                            </div>
                            <div>
                                <label htmlFor="adm-primaryContact" className={label}>Primary Contact <span className="text-red-500">*</span></label>
                                <input id="adm-primaryContact" name="primaryContact" type="tel" required className={input} placeholder="+91 XXXXX XXXXX" />
                            </div>
                            <div>
                                <label htmlFor="adm-secondaryContact" className={label}>Secondary / Emergency Contact</label>
                                <input id="adm-secondaryContact" name="secondaryContact" type="tel" className={input} placeholder="+91 XXXXX XXXXX" />
                            </div>
                            <div className="sm:col-span-2">
                                <label htmlFor="adm-residentialAddress" className={label}>Residential Address <span className="text-red-500">*</span></label>
                                <textarea id="adm-residentialAddress" name="residentialAddress" required className={`${input} h-20`} placeholder="Enter complete address"></textarea>
                            </div>
                        </div>
                    </div>

                    {/* Parent / Guardian Details */}
                    <div className="border-t pt-4">
                        <h3 className="font-semibold text-gray-700 mb-3">Parent / Guardian Details</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label htmlFor="adm-fatherName" className={label}>Father&apos;s Name</label>
                                <input id="adm-fatherName" name="fatherName" className={input} placeholder="e.g. Mr. Rajesh Kumar" />
                            </div>
                            <div>
                                <label htmlFor="adm-fatherContact" className={label}>Father&apos;s Contact No.</label>
                                <input id="adm-fatherContact" name="fatherContact" type="tel" className={input} placeholder="+91..." />
                            </div>
                            <div>
                                <label htmlFor="adm-motherName" className={label}>Mother&apos;s Name</label>
                                <input id="adm-motherName" name="motherName" className={input} placeholder="e.g. Mrs. Priya Kumar" />
                            </div>
                            <div>
                                <label htmlFor="adm-motherContact" className={label}>Mother&apos;s Contact No.</label>
                                <input id="adm-motherContact" name="motherContact" type="tel" className={input} placeholder="+91..." />
                            </div>
                        </div>
                    </div>

                    {/* Transportation Service */}
                    <div className="border-t pt-4">
                        <h3 className="font-semibold text-gray-700 mb-3">Transportation Service</h3>
                        <div className="grid grid-cols-1 gap-4">
                            <fieldset>
                                <legend className={label}>
                                    Do you need transportation service? <span className="text-red-500">*</span>
                                </legend>
                                <div className="flex items-center gap-6 mt-2">
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="radio"
                                            name="transportOpted"
                                            value="yes"
                                            required
                                            defaultChecked={false}
                                            className="w-4 h-4 text-purple-600 border-gray-300 focus:ring-purple-500"
                                        />
                                        <span className="text-gray-700 font-medium">Yes</span>
                                    </label>
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="radio"
                                            name="transportOpted"
                                            value="no"
                                            required
                                            defaultChecked
                                            className="w-4 h-4 text-purple-600 border-gray-300 focus:ring-purple-500"
                                        />
                                        <span className="text-gray-700 font-medium">No</span>
                                    </label>
                                </div>
                            </fieldset>
                        </div>
                    </div>

                    </div>

                    {/* Submit Buttons */}
                    <div className="shrink-0 p-4 sm:px-6 flex justify-end gap-3 border-t bg-gray-50">
                        <button
                            type="button"
                            onClick={onClose}
                            className="min-h-10 px-6 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition font-medium"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={isLoading}
                            className="min-h-10 px-6 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed transition font-medium shadow-md hover:shadow-lg"
                        >
                            {isLoading ? "Admitting..." : "Admit Student"}
                        </button>
                    </div>
                </form>
            </div>
        </ModalShell>
    );
}
