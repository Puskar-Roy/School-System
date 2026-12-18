"use client";

import { useState } from "react";
import { Users, Search, Plus, Trash2, UserPlus, X, Eye, EyeOff, User, Briefcase, CheckCircle2, Edit2, Key, AlertCircle } from "lucide-react";
import toast from 'react-hot-toast';
import {
    useGetAllUsersQuery,
    useAddUserMutation,
    useDeleteUserMutation,
    useUpdateUserMutation,
    useChangeUserPasswordMutation,
    useUploadUserPhotoMutation,
    UserSummary,
    type UpdateUserPayload,
} from "@/redux/api/superAdminApi";
import { Tooltip } from "@/components/ui/tooltip";
import PhotoUpload from "@/components/PhotoUpload";
import { apiErrorMessage } from "@/lib/apiError";
import { aadhaarIssue, emailIssue, passwordIssue, phoneIssue } from "@/lib/validation";

type Role = 'TEACHER' | 'PRINCIPAL' | 'ACCOUNTANT' | 'STAFF';

interface NewUserForm {
    role: 'TEACHER' | 'PRINCIPAL' | 'ACCOUNTANT' | 'STAFF';
    customRole: string;
    email: string;
    password: string;
    fullName: string;
    employeeId: string;
    // Personal
    dob: string;
    gender: string;
    residentialAddress: string;
    primaryContact: string;
    secondaryContact: string;
    nationality: string;
    caste: string;
    isPwd: boolean;
    aadharNo: string;
    identificationMark: string;
    // Teacher specific
    highestQualification: string;
    designation: string;
    department: string;
    joiningDate: string;
    salary: string;
    status: string;
    officialDocType: string;
    officialDocNumber: string;
    // Staff/Accountant
    employmentType: string;
}

const DOC_TYPES = ['Aadhar', 'PAN', 'Driving License'];
const EMPLOYMENT_TYPES = ['Permanent', 'Contract', 'Temporary', 'Part-time'];
const STATUSES = ['Active', 'Inactive', 'Left Service'];

const emptyForm: NewUserForm = {
    role: 'TEACHER',
    customRole: '',
    email: '',
    password: '',
    fullName: '',
    employeeId: '',
    dob: '',
    gender: '',
    residentialAddress: '',
    primaryContact: '',
    secondaryContact: '',
    nationality: 'Indian',
    caste: '',
    isPwd: false,
    aadharNo: '',
    identificationMark: '',
    highestQualification: '',
    designation: '',
    department: '',
    joiningDate: '',
    salary: '',
    status: 'Active',
    officialDocType: 'Aadhar',
    officialDocNumber: '',
    employmentType: 'Permanent',
};

// Staff = non-teaching staff (STAFF records); Administrative Staff = principals and accountants.
const TAB_ROLE_MAP: Record<string, Role[]> = {
    Teachers: ['TEACHER'],
    Staff: ['STAFF'],
    'Administrative Staff': ['PRINCIPAL', 'ACCOUNTANT'],
};

const TABS = ["Teachers", "Staff", "Students", "Administrative Staff"] as const;
type Tab = (typeof TABS)[number];
const tabSlug = (tab: Tab) => (tab === "Administrative Staff" ? "admin" : tab.toLowerCase());

// GET /super-admin/users sends no creation date and sorts by name. Record ids are cuids, whose leading
// characters encode the creation time, so sorting by id (descending) puts the newest accounts first.
const CUID = /^c[a-z0-9]{20,}$/;
const newestFirst = (list: UserSummary[]) =>
    list.length > 0 && list.every((u) => CUID.test(u.userId)) ? [...list].sort((a, b) => b.userId.localeCompare(a.userId)) : list;

// Non-teaching staff never sign in, but the API still insists on a password, so a long random one is
// generated here and never shown, stored in the page or sent to anyone.
function unusablePassword() {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(36).padStart(2, "0")).join("") + "Aa1!";
}

// Page numbers to render: first, last, and a window around the current page,
// with 'gap' markers where pages are skipped. Keeps the width constant (max 7 slots).
function getPageItems(current: number, total: number): (number | 'gap')[] {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    if (current <= 4) return [1, 2, 3, 4, 5, 'gap', total];
    if (current >= total - 3) return [1, 'gap', total - 4, total - 3, total - 2, total - 1, total];
    return [1, 'gap', current - 1, current, current + 1, 'gap', total];
}

export default function UserManagementPage() {
    // ?tab=teachers|staff|students|admin opens a specific tab.
    // Safe to read window here: the super-admin layout only renders children client-side, after its auth check.
    const [selectedTab, setSelectedTab] = useState<Tab>(() => {
        const tab = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("tab") : null;
        return TABS.find((t) => tabSlug(t) === tab?.toLowerCase()) ?? "Teachers";
    });
    // true while the Add dialog is creating a non-teaching staff record (no portal login).
    const [staffMode, setStaffMode] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [showAddModal, setShowAddModal] = useState(false);
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [showEditModal, setShowEditModal] = useState(false);
    const [showPasswordModal, setShowPasswordModal] = useState(false);
    const [selectedUser, setSelectedUser] = useState<UserSummary | null>(null);
    const [newUser, setNewUser] = useState<NewUserForm>(emptyForm);
    const [showPassword, setShowPassword] = useState(false);
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [showCurrentPassword, setShowCurrentPassword] = useState(false);
    const [currentPage, setCurrentPage] = useState(1);
    const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set());
    const [togglingId, setTogglingId] = useState<string | null>(null);
    const [editForm, setEditForm] = useState({
        fullName: '',
        email: '',
        primaryContact: '',
        secondaryContact: '',
        dob: '',
        gender: '',
        residentialAddress: '',
        nationality: '',
        caste: '',
        isPwd: false,
        aadharNo: '',
        identificationMark: '',
        employeeId: '',
        highestQualification: '',
        designation: '',
        department: '',
        joiningDate: '',
        salary: '',
        status: 'Active',
        officialDocType: 'Aadhar',
        officialDocNumber: '',
        employmentType: 'Permanent',
        customRole: '',
    });
    const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '' });
    const [showPrincipalWarningModal, setShowPrincipalWarningModal] = useState(false);
    const [pendingPrincipalActivation, setPendingPrincipalActivation] = useState<{ userId: string; userName: string; action: 'activate' | 'add' } | null>(null);
    const ITEMS_PER_PAGE = 10;

    const { data: allUsers, isLoading, isError, refetch } = useGetAllUsersQuery();
    const [addUser, { isLoading: isAdding }] = useAddUserMutation();
    const [deleteUser, { isLoading: isDeleting }] = useDeleteUserMutation();
    const [updateUser, { isLoading: isUpdating }] = useUpdateUserMutation();
    const [changePassword, { isLoading: isChangingPassword }] = useChangeUserPasswordMutation();
    const [uploadPhoto] = useUploadUserPhotoMutation();

    const usersFor = (tab: Tab): UserSummary[] => {
        if (!allUsers) return [];
        if (tab === 'Students') return allUsers.students;
        const roles = TAB_ROLE_MAP[tab];
        return [
            ...allUsers.teachers.filter((u) => roles.includes(u.role as Role)),
            ...allUsers.staff.filter((u) => roles.includes(u.role as Role)),
            ...allUsers.principals.filter((u) => roles.includes(u.role as Role)),
        ];
    };
    const getTabUsers = (): UserSummary[] => newestFirst(usersFor(selectedTab));

    const allTabUsers = getTabUsers();
    const q = searchQuery.trim().toLowerCase();
    const filteredUsers = q
        ? allTabUsers.filter((u) =>
            [u.fullName, u.email, u.employeeId, u.admissionNumber].some((v) => v?.toLowerCase().includes(q)))
        : allTabUsers;

    const totalPages = Math.ceil(filteredUsers.length / ITEMS_PER_PAGE);
    const paginatedUsers = filteredUsers.slice(
        (currentPage - 1) * ITEMS_PER_PAGE,
        currentPage * ITEMS_PER_PAGE
    );

    // Non-teaching staff: no password is typed or shown (see unusablePassword).
    const payloadFor = (form: NewUserForm) => (staffMode ? { ...form, role: 'STAFF' as const, password: unusablePassword() } : form);

    const openAdd = (nonTeaching: boolean) => {
        setStaffMode(nonTeaching);
        setNewUser(nonTeaching ? { ...emptyForm, role: 'STAFF' } : emptyForm);
        setShowPassword(false);
        setShowAddModal(true);
    };
    const closeAdd = () => {
        setShowAddModal(false);
        setNewUser(emptyForm);
        setShowPassword(false);
        setStaffMode(false);
    };

    const handleAddUser = async () => {
        // Field checks first — the dialog submits via a button click, so native
        // form validation never runs and the server accepts anything (§1.3 of the QA audit).
        const issues: Array<[field: string, issue: string | null]> = [
            ["Full Name", newUser.fullName.trim() ? null : "Enter the person's full name."],
            ["Email", emailIssue(newUser.email)],
            ["Password", staffMode ? null : passwordIssue(newUser.password)],
            ["Primary Contact", phoneIssue(newUser.primaryContact)],
            ["Secondary / Emergency Contact", phoneIssue(newUser.secondaryContact)],
            ["Aadhar No.", aadhaarIssue(newUser.aadharNo)],
        ];
        const firstIssue = issues.find(([, issue]) => issue);
        if (firstIssue) {
            toast.error(`${firstIssue[0]}: ${firstIssue[1]}`);
            return;
        }

        // Validate age for all non-student roles (must be at least 20 years old)
        if (!newUser.dob) {
            toast.error("Date of Birth is required for all users. Please enter the DOB.");
            return;
        }

        const birthDate = new Date(newUser.dob);
        const today = new Date();
        let age = today.getFullYear() - birthDate.getFullYear();
        const monthDiff = today.getMonth() - birthDate.getMonth();
        if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
            age--;
        }
        if (age < 20) {
            toast.error(`Age must be at least 20 years. Current age: ${age} years.`);
            return;
        }

        // Check if adding a PRINCIPAL and there's already an active principal
        if (newUser.role === 'PRINCIPAL') {
            const activePrincipal = allUsers?.principals.find(p => p.isActive);
            if (activePrincipal) {
                setPendingPrincipalActivation({ userId: '', userName: newUser.fullName, action: 'add' });
                setShowPrincipalWarningModal(true);
                return;
            }
        }

        try {
            await addUser(payloadFor(newUser) as unknown as Parameters<typeof addUser>[0]).unwrap();
            const added = staffMode ? "Non-teaching staff record added" : "User added successfully!";
            closeAdd();
            toast.success(added);
            refetch();
        } catch (err) {
            toast.error(apiErrorMessage(err, "User not added. The email may already be in use."));
        }
    };

    const confirmPrincipalAdd = async () => {
        try {
            await addUser(payloadFor(newUser) as unknown as Parameters<typeof addUser>[0]).unwrap();
            closeAdd();
            setShowPrincipalWarningModal(false);
            toast.success("Principal added successfully! The previous principal has been deactivated.");
            refetch();
        } catch (err) {
            toast.error(apiErrorMessage(err, "Principal not added. The email may already be in use."));
        }
    };

    const handleDeleteUser = async () => {
        if (!selectedUser) return;
        try {
            await deleteUser(selectedUser.userId).unwrap();
            setShowDeleteModal(false);
            setSelectedUser(null);
            toast.success(`${selectedUser.fullName} deleted. The record is kept as inactive.`);
            refetch();
        } catch (err) {
            toast.error(apiErrorMessage(err, "User not deleted. Try again."));
        }
    };

    const openEditModal = (user: UserSummary) => {
        setSelectedUser(user);
        // Format dob for input field (YYYY-MM-DD format)
        const formattedDob = user.dob ? new Date(user.dob).toISOString().split('T')[0] : '';
        setEditForm({
            fullName: user.fullName,
            email: user.email,
            primaryContact: user.primaryContact ?? '',
            secondaryContact: user.secondaryContact ?? '',
            dob: formattedDob,
            gender: user.gender ?? '',
            residentialAddress: user.residentialAddress ?? '',
            nationality: user.nationality ?? 'Indian',
            caste: user.caste ?? '',
            isPwd: user.isPwd ?? false,
            aadharNo: user.aadharNo ?? '',
            identificationMark: user.identificationMark ?? '',
            employeeId: user.employeeId ?? '',
            highestQualification: user.highestQualification ?? '',
            designation: user.designation ?? '',
            department: user.department ?? '',
            joiningDate: user.joiningDate ? new Date(user.joiningDate).toISOString().split('T')[0] : '',
            salary: user.salary ?? '',
            status: user.status ?? 'Active',
            officialDocType: user.officialDocType ?? 'Aadhar',
            officialDocNumber: user.officialDocNumber ?? '',
            employmentType: user.employmentType ?? 'Permanent',
            customRole: user.customRole ?? '',
        });
        setShowEditModal(true);
    };

    const openPasswordModal = (user: UserSummary) => {
        setSelectedUser(user);
        setPasswordForm({ currentPassword: '', newPassword: '' });
        setShowPasswordModal(true);
    };

    const handleUpdateUser = async () => {
        if (!selectedUser) return;
        const editIssues: Array<[string, string | null]> = [
            ["Full Name", editForm.fullName.trim() ? null : "Enter the person's full name."],
            ["Email", emailIssue(editForm.email)],
            ["Primary Contact", phoneIssue(editForm.primaryContact)],
            ["Secondary / Emergency Contact", phoneIssue(editForm.secondaryContact)],
            ["Aadhar No.", aadhaarIssue(editForm.aadharNo)],
        ];
        const editIssue = editIssues.find(([, issue]) => issue);
        if (editIssue) {
            toast.error(`${editIssue[0]}: ${editIssue[1]}`);
            return;
        }
        try {
            const updateData: UpdateUserPayload = {
                fullName: editForm.fullName,
                email: editForm.email,
                primaryContact: editForm.primaryContact,
                secondaryContact: editForm.secondaryContact,
                dob: editForm.dob,
                gender: editForm.gender,
                residentialAddress: editForm.residentialAddress,
                nationality: editForm.nationality,
                caste: editForm.caste,
                isPwd: editForm.isPwd,
                aadharNo: editForm.aadharNo,
                identificationMark: editForm.identificationMark,
                employeeId: editForm.employeeId,
                highestQualification: editForm.highestQualification,
                designation: editForm.designation,
                department: editForm.department,
                joiningDate: editForm.joiningDate,
                salary: editForm.salary,
                status: editForm.status,
                officialDocType: editForm.officialDocType,
                officialDocNumber: editForm.officialDocNumber,
                employmentType: editForm.employmentType,
                customRole: editForm.customRole,
            };

            await updateUser({ userId: selectedUser.userId, data: updateData }).unwrap();
            setShowEditModal(false);
            setSelectedUser(null);
            toast.success("User updated successfully!");
            refetch();
        } catch (err) {
            toast.error(apiErrorMessage(err, "Changes not saved. Check your connection and try again."));
        }
    };

    const handleChangePassword = async () => {
        if (!selectedUser) return;
        if (!passwordForm.currentPassword || !passwordForm.newPassword) return;
        const pwIssue = passwordIssue(passwordForm.newPassword);
        if (pwIssue) {
            toast.error(`New password: ${pwIssue}`);
            return;
        }
        try {
            await changePassword({
                userId: selectedUser.userId,
                currentPassword: passwordForm.currentPassword,
                newPassword: passwordForm.newPassword,
            }).unwrap();
            setShowPasswordModal(false);
            setSelectedUser(null);
            setPasswordForm({ currentPassword: '', newPassword: '' });
            toast.success("Password changed successfully!");
            refetch();
        } catch (err) {
            toast.error(apiErrorMessage(err, "Password not changed. Check the current password and try again."));
        }
    };

    const handleToggleUserStatus = (user: UserSummary) => {
        if (user.role === 'PRINCIPAL' && !user.isActive) {
            const hasActivePrincipal = allUsers?.principals.some(p => p.isActive && p.userId !== user.userId);
            if (hasActivePrincipal) {
                setPendingPrincipalActivation({ userId: user.userId, userName: user.fullName, action: 'activate' });
                setShowPrincipalWarningModal(true);
                return;
            }
        }
        confirmToggleStatus(user.userId, true);
    };

    const confirmToggleStatus = async (userId: string, activate: boolean) => {
        setTogglingId(userId);
        try {
            await updateUser({ userId, data: { isActive: activate } }).unwrap();
            setShowPrincipalWarningModal(false);
            setPendingPrincipalActivation(null);
            toast.success(activate ? "User activated successfully!" : "User deactivated successfully!");
            refetch();
        } catch (err) {
            toast.error(apiErrorMessage(err, "Status not changed. Check your connection and try again."));
        } finally {
            setTogglingId(null);
        }
    };

    const roleLabel = (role: string) =>
        ({ TEACHER: 'Teacher', PRINCIPAL: 'Principal', ACCOUNTANT: 'Accountant', STAFF: 'Non-teaching staff', STUDENT: 'Student' }[role] ?? role);

    const roleBadge = (role: string) => {
        const styles: Record<string, string> = {
            TEACHER: 'bg-emerald-100 text-emerald-700',
            PRINCIPAL: 'bg-purple-100 text-purple-700',
            ACCOUNTANT: 'bg-amber-100 text-amber-700',
            STAFF: 'bg-gray-100 text-gray-700',
        };
        return `px-2.5 py-0.5 rounded-full text-xs font-semibold ${styles[role] ?? 'bg-gray-100 text-gray-700'}`;
    };

    // How many people each tab holds, so the tab itself tells you before it is opened.
    const countFor = (tab: Tab) => (allUsers ? usersFor(tab).length : null);

    const switchTab = (tab: Tab) => {
        setSelectedTab(tab);
        setSearchQuery("");
        setCurrentPage(1);
        // Keep the tab in the URL so a reload (or a shared link) opens the same list.
        window.history.replaceState(null, "", `?tab=${tabSlug(tab)}`);
    };

    const toggleReveal = (id: string) =>
        setRevealedIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id); else next.add(id);
            return next;
        });

    // Deactivating takes effect straight away, so the toast offers an Undo.
    const handleDeactivate = async (user: UserSummary) => {
        setTogglingId(user.userId);
        try {
            await updateUser({ userId: user.userId, data: { isActive: false } }).unwrap();
            refetch();
            toast(
                (t) => (
                    <span className="flex w-full items-center justify-between gap-3 text-sm text-gray-800">
                        <span className="min-w-0">{user.fullName} deactivated.</span>
                        <button
                            type="button"
                            onClick={() => { toast.dismiss(t.id); handleToggleUserStatus({ ...user, isActive: false }); }}
                            className="shrink-0 min-h-10 rounded-lg border border-rose-200 bg-rose-50 px-3 font-semibold text-rose-700 hover:bg-rose-100"
                        >
                            Undo
                        </button>
                    </span>
                ),
                { duration: 6000, style: { borderLeft: "4px solid #e11d48" } }
            );
        } catch (err) {
            toast.error(apiErrorMessage(err, `Couldn't deactivate ${user.fullName}. Try again.`));
        } finally {
            setTogglingId(null);
        }
    };

    // Non-teaching staff have no portal login, so no password or password actions are shown for them.
    const hasLogin = (user: UserSummary) => user.role !== 'STAFF';

    // Passwords are masked until the eye is pressed.
    const passwordCell = (user: UserSummary) => {
        if (!hasLogin(user)) return <span className="text-xs text-gray-500">No portal login</span>;
        if (!user.password) return <span className="text-gray-500">-</span>;
        const revealed = revealedIds.has(user.id);
        return (
            <div className="flex items-center gap-1">
                <code className="text-xs bg-gray-100 text-gray-700 px-2 py-1 rounded font-mono break-all">
                    {revealed ? user.password : "••••••••"}
                </code>
                <button
                    type="button"
                    onClick={() => toggleReveal(user.id)}
                    aria-label={`${revealed ? "Hide" : "Show"} password for ${user.fullName}`}
                    aria-pressed={revealed}
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center text-gray-500 hover:text-gray-700 rounded transition-colors"
                >
                    {revealed ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
            </div>
        );
    };

    const avatar = (user: UserSummary) => user.profileImage ? (
        // eslint-disable-next-line @next/next/no-img-element -- uploaded photo, host depends on the server's storage
        <img src={user.profileImage} alt="" className="w-10 h-10 shrink-0 rounded-full object-cover" />
    ) : (
        <div aria-hidden="true" className="w-10 h-10 shrink-0 rounded-full bg-rose-100 flex items-center justify-center text-rose-600 font-bold text-sm">
            {user.fullName.charAt(0)}
        </div>
    );

    const openDelete = (user: UserSummary) => {
        setSelectedUser(user);
        setShowDeleteModal(true);
    };

    const statusBadge = (user: UserSummary) => (
        <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${user.isActive ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-700"}`}>
            {user.isActive ? 'Active' : 'Inactive'}
        </span>
    );

    // Row actions. `large` gives phone-sized (40px) tap targets with labels.
    const rowActions = (user: UserSummary, large = false) => {
        const iconBtn = large
            ? "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors"
            : "inline-flex shrink-0 items-center justify-center p-1.5 rounded transition-colors";
        return (
            <div className={large ? "grid grid-cols-2 gap-2 sm:flex sm:flex-wrap" : "flex items-center space-x-1"}>
                <Tooltip content="Edit User" side="top">
                    <button
                        onClick={() => openEditModal(user)}
                        aria-label={large ? undefined : `Edit ${user.fullName}`}
                        className={`${iconBtn} text-blue-600 hover:bg-blue-50 ${large ? "border-blue-200 w-full" : ""}`}
                    >
                        <Edit2 size={16} className="shrink-0" />
                        {large && "Edit"}
                    </button>
                </Tooltip>
                {hasLogin(user) && (
                    <Tooltip content="Change Password" side="top">
                        <button
                            onClick={() => openPasswordModal(user)}
                            aria-label={large ? undefined : `Change password for ${user.fullName}`}
                            className={`${iconBtn} text-amber-600 hover:bg-amber-50 ${large ? "border-amber-200 w-full" : ""}`}
                        >
                            <Key size={16} className="shrink-0" />
                            {large && "Password"}
                        </button>
                    </Tooltip>
                )}
                <Tooltip content={user.isActive ? "Deactivate User" : "Activate User"} side="top">
                    <button
                        onClick={() => (user.isActive ? handleDeactivate(user) : handleToggleUserStatus(user))}
                        disabled={togglingId === user.userId}
                        aria-label={`Turn ${user.isActive ? "off" : "on"} account for ${user.fullName}`}
                        className={`${iconBtn} disabled:cursor-wait disabled:opacity-50 ${user.isActive ? 'text-gray-500 hover:bg-gray-100' : 'text-green-600 hover:bg-green-50'} ${large ? "border-gray-200 w-full" : ""}`}
                    >
                        <span className={large ? "text-sm font-medium" : "text-xs font-medium"}>{large ? (user.isActive ? "Turn off" : "Turn on") : user.isActive ? "Off" : "On"}</span>
                    </button>
                </Tooltip>
                <Tooltip content="Delete User" side="top">
                    <button
                        onClick={() => openDelete(user)}
                        aria-label={large ? undefined : `Delete ${user.fullName}`}
                        className={`${iconBtn} text-red-600 hover:bg-red-50 ${large ? "border-red-200 w-full" : ""}`}
                    >
                        <Trash2 size={16} className="shrink-0" />
                        {large && "Delete"}
                    </button>
                </Tooltip>
            </div>
        );
    };

    const isStudents = selectedTab === 'Students';
    const headCell = "px-4 xl:px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase";
    const bodyCell = "px-4 xl:px-6 py-4 whitespace-nowrap";
    const colSpan = isStudents ? 8 : 7;

    // Page numbers are windowed so the pagination bar never outgrows a phone screen.
    const pageItems = getPageItems(currentPage, totalPages);

    const stats: { label: string; tab: Tab; border: string }[] = [
        { label: "Teachers", tab: "Teachers", border: "border-emerald-500" },
        { label: "Students", tab: "Students", border: "border-blue-500" },
        { label: "Non-teaching Staff", tab: "Staff", border: "border-amber-500" },
        { label: "Administrative Staff", tab: "Administrative Staff", border: "border-rose-500" },
    ];

    const emptyState = (
        <>
            <Users className="mx-auto text-gray-300 mb-2" size={48} />
            <p className="text-gray-500 font-medium">No {selectedTab.toLowerCase()} found</p>
            {searchQuery && (
                <>
                    <p className="text-gray-500 text-sm mt-1">Check the spelling, or search by email or ID.</p>
                    <button
                        onClick={() => { setSearchQuery(""); setCurrentPage(1); }}
                        className="mt-4 min-h-10 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 font-medium text-sm"
                    >
                        Clear search
                    </button>
                </>
            )}
        </>
    );

    const errorState = (
        <>
            <p className="text-gray-700 font-medium">Users couldn&apos;t be loaded.</p>
            <p className="text-gray-500 text-sm mt-1">It might be a temporary problem — try again in a moment.</p>
            <button
                onClick={() => refetch()}
                className="mt-4 min-h-10 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 font-medium text-sm"
            >
                Try again
            </button>
        </>
    );

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-wrap justify-between items-center gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-gray-800">User Management</h1>
                    <p className="text-gray-500 mt-1">Manage all system users and permissions</p>
                </div>
                <div className="flex flex-wrap gap-3">
                    <button
                        onClick={() => openAdd(true)}
                        className="flex min-h-10 shrink-0 items-center space-x-2 whitespace-nowrap bg-white text-rose-700 border border-rose-200 px-4 py-2 rounded-lg hover:bg-rose-50 transition-colors shadow-sm font-medium"
                    >
                        <Plus size={20} />
                        <span>Add Non-Teaching Staff</span>
                    </button>
                    <button
                        onClick={() => openAdd(false)}
                        className="flex min-h-10 shrink-0 items-center space-x-2 whitespace-nowrap bg-rose-600 text-white px-4 py-2 rounded-lg hover:bg-rose-700 transition-colors shadow-md hover:shadow-lg font-medium"
                    >
                        <Plus size={20} />
                        <span>Add User</span>
                    </button>
                </div>
            </div>

            {/* Stats Cards: counted from the same lists as the tabs below */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {stats.map((s) => (
                    <button
                        key={s.tab}
                        type="button"
                        onClick={() => switchTab(s.tab)}
                        className={`text-left bg-white rounded-lg shadow-md p-4 border-l-4 ${s.border} transition-shadow hover:shadow-lg`}
                    >
                        <p className="text-sm text-gray-600 font-medium">{s.label}</p>
                        <p className="text-2xl font-bold text-gray-800 mt-1 tabular-nums">{countFor(s.tab)?.toLocaleString("en-IN") ?? '—'}</p>
                    </button>
                ))}
            </div>

            {/* Main Table */}
            <div className="bg-white rounded-xl shadow-md border-t-4 border-rose-600">
                {/* Tabs */}
                <div className="border-b border-gray-200">
                    <div className="flex flex-wrap gap-x-6 px-4 sm:px-6">
                        {TABS.map((tab) => (
                            <button
                                key={tab}
                                onClick={() => switchTab(tab)}
                                aria-current={selectedTab === tab ? "true" : undefined}
                                className={`inline-flex min-h-10 shrink-0 items-center gap-2 py-3 sm:py-4 px-1 sm:px-2 border-b-2 font-medium text-sm transition-colors ${selectedTab === tab
                                    ? "border-rose-600 text-rose-600" : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"}`}
                            >
                                {tab}
                                <span className={`px-2 py-0.5 rounded-full text-xs font-semibold tabular-nums ${selectedTab === tab ? "bg-rose-50 text-rose-700" : "bg-gray-100 text-gray-600"}`}>
                                    {countFor(tab)?.toLocaleString("en-IN") ?? "…"}
                                </span>
                            </button>
                        ))}
                    </div>
                </div>

                {/* Search */}
                <div className="p-4 sm:p-6 border-b border-gray-100">
                    <div className="relative">
                        <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                            onKeyDown={(e) => { if (e.key === "Escape") { setSearchQuery(""); setCurrentPage(1); } }}
                            placeholder={`Search ${selectedTab.toLowerCase()}...`}
                            aria-label={`Search ${selectedTab.toLowerCase()} by name, email or ${isStudents ? "admission number" : "employee ID"}`}
                            className="w-full min-h-10 pl-10 pr-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:border-rose-500 focus:outline-none"
                        />
                    </div>
                </div>

                {/* Phones and tablets: one entry per person */}
                <ul className="divide-y divide-gray-200 lg:hidden">
                    {isLoading ? (
                        <li className="px-4 py-10 text-center text-gray-500">
                            <div className="w-8 h-8 border-3 border-rose-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                            <p>Loading users...</p>
                        </li>
                    ) : isError ? (
                        <li className="px-4 py-12 text-center">{errorState}</li>
                    ) : filteredUsers.length > 0 ? (
                        paginatedUsers.map((user) => (
                            <li key={user.id} className="px-4 sm:px-6 py-4">
                                <div className="flex items-start gap-3">
                                    {avatar(user)}
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <p className="text-sm font-semibold text-gray-800 break-words">{user.fullName}</p>
                                            {statusBadge(user)}
                                        </div>
                                        <p className="text-sm text-gray-600 break-all">{user.email}</p>
                                    </div>
                                </div>
                                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                                    <div>
                                        <dt className="text-xs font-semibold uppercase text-gray-500">Role</dt>
                                        <dd className="mt-0.5"><span className={roleBadge(user.role)}>{roleLabel(user.role)}{user.role === 'STAFF' && user.customRole ? ` (${user.customRole})` : ''}</span></dd>
                                    </div>
                                    <div>
                                        <dt className="text-xs font-semibold uppercase text-gray-500">{isStudents ? "Admission No" : "Employee ID"}</dt>
                                        <dd className="mt-0.5 font-mono text-xs text-gray-700 break-all">{(isStudents ? user.admissionNumber : user.employeeId) || '-'}</dd>
                                    </div>
                                    {isStudents && (
                                        <div>
                                            <dt className="text-xs font-semibold uppercase text-gray-500">Class</dt>
                                            <dd className="mt-0.5 text-gray-700">{user.classroom || '-'}</dd>
                                        </div>
                                    )}
                                    <div className={isStudents ? "" : "col-span-2"}>
                                        <dt className="text-xs font-semibold uppercase text-gray-500">Password</dt>
                                        <dd className="mt-0.5">{passwordCell(user)}</dd>
                                    </div>
                                </dl>
                                <div className="mt-3">{rowActions(user, true)}</div>
                            </li>
                        ))
                    ) : (
                        <li className="px-4 py-12 text-center">{emptyState}</li>
                    )}
                </ul>

                {/* Table (desktop) */}
                <div className="hidden overflow-x-auto lg:block">
                    <table className="w-full">
                        <thead className="bg-gray-50 border-b border-gray-200">
                            <tr>
                                <th className={headCell}>Name</th>
                                {isStudents && <th className={headCell}>Admission No</th>}
                                {!isStudents && <th className={headCell}>Employee ID</th>}
                                {isStudents && <th className={headCell}>Class</th>}
                                <th className={headCell}>Email</th>
                                <th className={headCell}>Role</th>
                                <th className={headCell}>Password</th>
                                <th className={headCell}>Status</th>
                                <th className={headCell}>Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                            {isLoading ? (
                                <tr>
                                    <td colSpan={colSpan} className="px-6 py-10 text-center text-gray-500">
                                        <div className="w-8 h-8 border-3 border-rose-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                                        <p>Loading users...</p>
                                    </td>
                                </tr>
                            ) : isError ? (
                                <tr>
                                    <td colSpan={colSpan} className="px-6 py-12 text-center">{errorState}</td>
                                </tr>
                            ) : filteredUsers.length > 0 ? (
                                paginatedUsers.map((user) => (
                                    <tr key={user.id} className="hover:bg-gray-50 transition-colors">
                                        <td className={bodyCell}>
                                            <div className="flex items-center">
                                                {avatar(user)}
                                                <div className="ml-3">
                                                    <p className="text-sm font-medium text-gray-800">{user.fullName}</p>
                                                </div>
                                            </div>
                                        </td>
                                        {isStudents && (
                                            <td className={`${bodyCell} text-xs font-mono text-gray-600`}>
                                                {user.admissionNumber || '-'}
                                            </td>
                                        )}
                                        {!isStudents && (
                                            <td className={`${bodyCell} text-xs font-mono text-gray-600`}>
                                                {user.employeeId || '-'}
                                            </td>
                                        )}
                                        {isStudents && (
                                            <td className={`${bodyCell} text-sm text-gray-700`}>
                                                {user.classroom || '-'}
                                            </td>
                                        )}
                                        <td className={`${bodyCell} text-sm text-gray-600`}>{user.email}</td>
                                        <td className={bodyCell}>
                                            <span className={roleBadge(user.role)}>{roleLabel(user.role)}{user.role === 'STAFF' && user.customRole ? ` (${user.customRole})` : ''}</span>
                                        </td>
                                        <td className={bodyCell}>
                                            {passwordCell(user)}
                                        </td>
                                        <td className={bodyCell}>
                                            {statusBadge(user)}
                                        </td>
                                        <td className={`${bodyCell} text-sm`}>
                                            {rowActions(user)}
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan={colSpan} className="px-6 py-12 text-center">{emptyState}</td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination */}
                {!isLoading && !isError && filteredUsers.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-gray-200">
                        <p className="text-sm text-gray-500">
                            Showing <span className="font-medium">{(currentPage - 1) * ITEMS_PER_PAGE + 1}</span>
                            {" – "}
                            <span className="font-medium">{Math.min(currentPage * ITEMS_PER_PAGE, filteredUsers.length)}</span>
                            {" of "}
                            <span className="font-medium">{filteredUsers.length}</span>
                        </p>
                        <div className="flex flex-wrap items-center gap-1">
                            <button
                                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                disabled={currentPage === 1}
                                className="min-h-10 px-3 py-1.5 text-sm border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                            >
                                Prev
                            </button>
                            {pageItems.map((page, idx) => page === 'gap' ? (
                                <span key={`gap-${idx}`} aria-hidden="true" className="w-10 h-10 flex items-center justify-center text-sm text-gray-500 select-none">…</span>
                            ) : (
                                <button
                                    key={page}
                                    onClick={() => setCurrentPage(page)}
                                    aria-label={`Page ${page}`}
                                    aria-current={currentPage === page ? 'page' : undefined}
                                    className={`w-10 h-10 text-sm rounded-lg transition-colors ${
                                        currentPage === page
                                            ? 'bg-rose-600 text-white'
                                            : 'border border-gray-200 hover:bg-gray-50'
                                    }`}
                                >
                                    {page}
                                </button>
                            ))}
                            <button
                                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                                disabled={currentPage === totalPages}
                                className="min-h-10 px-3 py-1.5 text-sm border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                            >
                                Next
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* Add User Modal */}
            {showAddModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div role="dialog" aria-modal="true" aria-labelledby="add-user-title" className="bg-white rounded-xl shadow-2xl max-w-4xl w-full flex max-h-[90dvh] flex-col overflow-hidden">
                        <div className="shrink-0 bg-white border-b border-gray-200 p-4 sm:p-6 flex items-start justify-between gap-3">
                            <div className="min-w-0">
                                <h2 id="add-user-title" className="text-xl sm:text-2xl font-bold text-gray-800">{staffMode ? "Add Non-Teaching Staff" : "Add New User"}</h2>
                                <p className="text-sm text-gray-500 mt-1">
                                    {staffMode
                                        ? "A staff record without a portal login. No password is set or shown. Employee ID will be auto-generated."
                                        : "Create a new user account. Employee ID will be auto-generated."}
                                </p>
                            </div>
                            <button type="button" aria-label="Close" onClick={closeAdd} className="shrink-0 p-2 hover:bg-gray-100 rounded-lg transition-colors">
                                <X size={24} className="text-gray-600" />
                            </button>
                        </div>

                        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
                            {/* Common Fields — Name, Email, Password, User Type */}
                            <div className="border-b border-gray-200 pb-5">
                                <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                                    <User size={20} className="text-rose-600" />
                                    Account Details
                                </h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="md:col-span-2">
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Full Name <span className="text-red-500">*</span></label>
                                        <input type="text" value={newUser.fullName}
                                            onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Email <span className="text-red-500">*</span></label>
                                        <input type="email" value={newUser.email}
                                            onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                    </div>
                                    {staffMode ? (
                                        <div>
                                            <p className="block text-sm font-semibold text-gray-700 mb-1">User Type</p>
                                            <p className="px-4 py-2 border border-gray-200 rounded-lg bg-gray-50 text-gray-700">Non-teaching staff (no portal login)</p>
                                        </div>
                                    ) : (
                                    <>
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Password <span className="text-red-500">*</span></label>
                                        <div className="relative">
                                            <input type={showPassword ? "text" : "password"} value={newUser.password}
                                                onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                                                className="w-full px-4 py-2 pr-10 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                            <button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword(!showPassword)}
                                                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-600 transition-colors">
                                                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                            </button>
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">User Type <span className="text-red-500">*</span></label>
                                        <select value={newUser.role}
                                            onChange={(e) => setNewUser({ ...newUser, role: e.target.value as NewUserForm['role'], customRole: '', designation: '', department: '' })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none bg-white text-gray-900">
                                            <option value="TEACHER">Teacher</option>
                                            <option value="PRINCIPAL">Principal</option>
                                            <option value="ACCOUNTANT">Accountant</option>
                                        </select>
                                    </div>
                                    </>
                                    )}
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Employee ID</label>
                                        <input type="text" value={newUser.employeeId} readOnly
                                            placeholder="Auto-generated (MLZS/BKP/...)"
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg bg-gray-50 text-gray-500 font-mono cursor-not-allowed" />
                                        <p className="text-xs text-gray-500 mt-1">Auto-generated based on role & joining year.</p>
                                    </div>
                                </div>
                            </div>

                            {/* Personal Details */}
                            <div className="border-b border-gray-200 pb-5">
                                <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                                    <Briefcase size={20} className="text-rose-600" />
                                    Personal Details
                                </h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Date of Birth <span className="text-red-500">*</span></label>
                                        <input type="date" value={newUser.dob}
                                            onChange={(e) => setNewUser({ ...newUser, dob: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Gender</label>
                                        <select value={newUser.gender}
                                            onChange={(e) => setNewUser({ ...newUser, gender: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none bg-white text-gray-900">
                                            <option value="">Select</option>
                                            <option value="Male">Male</option>
                                            <option value="Female">Female</option>
                                            <option value="Other">Other</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Primary Contact</label>
                                        <input type="tel" value={newUser.primaryContact}
                                            onChange={(e) => setNewUser({ ...newUser, primaryContact: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Secondary / Emergency Contact</label>
                                        <input type="tel" value={newUser.secondaryContact}
                                            onChange={(e) => setNewUser({ ...newUser, secondaryContact: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Nationality</label>
                                        <input type="text" value={newUser.nationality}
                                            onChange={(e) => setNewUser({ ...newUser, nationality: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Caste</label>
                                        <input type="text" value={newUser.caste}
                                            onChange={(e) => setNewUser({ ...newUser, caste: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">PWD</label>
                                        <select value={newUser.isPwd ? 'yes' : 'no'}
                                            onChange={(e) => setNewUser({ ...newUser, isPwd: e.target.value === 'yes' })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none bg-white text-gray-900">
                                            <option value="no">No</option>
                                            <option value="yes">Yes</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Aadhar No.</label>
                                        <input type="text" value={newUser.aadharNo}
                                            onChange={(e) => setNewUser({ ...newUser, aadharNo: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Residential Address</label>
                                        <textarea value={newUser.residentialAddress}
                                            onChange={(e) => setNewUser({ ...newUser, residentialAddress: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white"
                                            rows={2}></textarea>
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Identification Mark (if any)</label>
                                        <input type="text" value={newUser.identificationMark}
                                            onChange={(e) => setNewUser({ ...newUser, identificationMark: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                    </div>
                                </div>
                            </div>

                            {/* Professional Details */}
                            <div className="border-b border-gray-200 pb-5">
                                <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                                    <Briefcase size={18} className="text-rose-600" />
                                    {newUser.role === 'TEACHER' ? 'Teacher' : newUser.role === 'PRINCIPAL' ? 'Principal' : 'Staff / Accountant'} Professional Details
                                </h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    {newUser.role === 'STAFF' && (
                                        <div className="md:col-span-2">
                                            <label className="block text-sm font-semibold text-gray-700 mb-1">Designation / Role <span className="text-red-500">*</span></label>
                                            <input type="text" value={newUser.customRole || newUser.designation}
                                                onChange={(e) => setNewUser({ ...newUser, customRole: e.target.value, designation: e.target.value })}
                                                placeholder="e.g. Receptionist, Gardener, Driver"
                                                className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                        </div>
                                    )}
                                    {newUser.role !== 'STAFF' && (
                                        <>
                                            <div>
                                                <label className="block text-sm font-semibold text-gray-700 mb-1">Designation {newUser.role === 'TEACHER' ? <span className="text-red-500">*</span> : null}</label>
                                                <input type="text" value={newUser.designation}
                                                    onChange={(e) => setNewUser({ ...newUser, designation: e.target.value })}
                                                    placeholder={newUser.role === 'TEACHER' ? "e.g. Subject Teacher, Class Teacher" : "e.g. Principal"}
                                                    className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                            </div>
                                            <div>
                                                <label className="block text-sm font-semibold text-gray-700 mb-1">Department / Subject(s)</label>
                                                <input type="text" value={newUser.department}
                                                    onChange={(e) => setNewUser({ ...newUser, department: e.target.value })}
                                                    placeholder={newUser.role === 'TEACHER' ? "e.g. Mathematics, Science" : "e.g. Administration, Academics"}
                                                    className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                            </div>
                                        </>
                                    )}
                                    {newUser.role === 'STAFF' && (
                                        <div>
                                            <label className="block text-sm font-semibold text-gray-700 mb-1">Department / Category</label>
                                            <input type="text" value={newUser.department}
                                                onChange={(e) => setNewUser({ ...newUser, department: e.target.value })}
                                                placeholder="e.g. Teaching, Administrative, Support"
                                                className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                        </div>
                                    )}
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Date of Joining <span className="text-red-500">*</span></label>
                                        <input type="date" value={newUser.joiningDate}
                                            onChange={(e) => setNewUser({ ...newUser, joiningDate: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Current Salary (₹) {newUser.role === 'TEACHER' || newUser.role === 'PRINCIPAL' ? <span className="text-red-500">*</span> : null}</label>
                                        <input type="number" value={newUser.salary}
                                            onChange={(e) => setNewUser({ ...newUser, salary: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                    </div>
                                    {(newUser.role === 'TEACHER' || newUser.role === 'PRINCIPAL') && (
                                        <div>
                                            <label className="block text-sm font-semibold text-gray-700 mb-1">Qualification <span className="text-red-500">*</span></label>
                                            <input type="text" value={newUser.highestQualification}
                                                onChange={(e) => setNewUser({ ...newUser, highestQualification: e.target.value })}
                                                placeholder="e.g., M.Sc., B.Ed., Ph.D."
                                                className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                        </div>
                                    )}
                                    {(newUser.role === 'ACCOUNTANT' || newUser.role === 'STAFF') && (
                                        <div>
                                            <label className="block text-sm font-semibold text-gray-700 mb-1">Employment Type</label>
                                            <select value={newUser.employmentType}
                                                onChange={(e) => setNewUser({ ...newUser, employmentType: e.target.value })}
                                                className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none bg-white text-gray-900">
                                                {EMPLOYMENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                                            </select>
                                        </div>
                                    )}
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Status</label>
                                        <select value={newUser.status}
                                            onChange={(e) => setNewUser({ ...newUser, status: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none bg-white text-gray-900">
                                            {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                                        </select>
                                    </div>
                                </div>
                            </div>

                            {/* Official Document */}
                            <div>
                                <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                                    <Briefcase size={18} className="text-rose-600" />
                                    Official Document
                                </h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Document Type <span className="text-red-500">*</span></label>
                                        <select value={newUser.officialDocType}
                                            onChange={(e) => setNewUser({ ...newUser, officialDocType: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none bg-white text-gray-900">
                                            {DOC_TYPES.map((d) => <option key={d} value={d}>{d}</option>)}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Document Number <span className="text-red-500">*</span></label>
                                        <input type="text" value={newUser.officialDocNumber}
                                            onChange={(e) => setNewUser({ ...newUser, officialDocNumber: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="shrink-0 bg-gray-50 border-t border-gray-200 p-4 sm:p-6 flex flex-wrap items-center justify-end gap-3">
                            <button onClick={closeAdd}
                                className="min-h-10 px-6 py-2 border-2 border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 transition-colors font-medium">
                                Cancel
                            </button>
                            <button
                                onClick={handleAddUser}
                                disabled={isAdding || !newUser.fullName || !newUser.email || (!staffMode && !newUser.password) || !newUser.dob || !newUser.joiningDate || (newUser.role === 'STAFF' && !newUser.customRole) || (newUser.role === 'TEACHER' && (!newUser.highestQualification || !newUser.salary)) || !newUser.officialDocNumber}
                                className="flex items-center space-x-2 px-6 py-2 bg-rose-600 text-white rounded-lg hover:bg-rose-700 disabled:opacity-50 transition-colors font-medium"
                            >
                                <UserPlus size={18} />
                                {isAdding ? "Adding..." : staffMode ? "Add Staff" : "Add User"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Edit User Modal */}
            {showEditModal && selectedUser && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div role="dialog" aria-modal="true" aria-labelledby="edit-user-title" className="bg-white rounded-xl shadow-2xl max-w-4xl w-full flex max-h-[90dvh] flex-col overflow-hidden">
                        <div className="shrink-0 bg-white border-b border-gray-200 p-4 sm:p-6 flex items-start justify-between gap-3">
                            <div className="min-w-0">
                                <h2 id="edit-user-title" className="text-xl sm:text-2xl font-bold text-gray-800 flex items-center gap-2">
                                    <Edit2 size={20} className="text-blue-600" />
                                    Edit User
                                </h2>
                                <p className="text-sm text-gray-500 mt-1">{roleLabel(selectedUser.role)} — {selectedUser.fullName} {selectedUser.employeeId ? `(ID: ${selectedUser.employeeId})` : ''}</p>
                            </div>
                            <button type="button" aria-label="Close" onClick={() => { setShowEditModal(false); setSelectedUser(null); }}
                                className="shrink-0 p-2 hover:bg-gray-100 rounded-lg transition-colors">
                                <X size={20} className="text-gray-600" />
                            </button>
                        </div>

                        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
                            <PhotoUpload
                                name={selectedUser.fullName}
                                image={selectedUser.profileImage}
                                accent="rose"
                                note={selectedUser.role === "STUDENT" ? "Saved as soon as you choose it. Printed on the admit card and report card." : "Saved as soon as you choose it."}
                                onUpload={async (imageUrl) => {
                                    const saved = await uploadPhoto({ userId: selectedUser.userId, imageUrl }).unwrap();
                                    refetch();
                                    return saved.imageUrl;
                                }}
                            />
                            <div className="border-b border-gray-200 pb-5">
                                <h3 className="text-lg font-bold text-gray-800 mb-4">Account Details</h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Full Name <span className="text-red-500">*</span></label>
                                        <input type="text" value={editForm.fullName}
                                            onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Email <span className="text-red-500">*</span></label>
                                        <input type="email" value={editForm.email}
                                            onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Employee ID</label>
                                        <input type="text" value={editForm.employeeId} readOnly
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg bg-gray-50 text-gray-500 font-mono cursor-not-allowed" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Primary Contact</label>
                                        <input type="tel" value={editForm.primaryContact}
                                            onChange={(e) => setEditForm({ ...editForm, primaryContact: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Secondary / Emergency Contact</label>
                                        <input type="tel" value={editForm.secondaryContact}
                                            onChange={(e) => setEditForm({ ...editForm, secondaryContact: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                    </div>
                                </div>
                            </div>

                            <div className="border-b border-gray-200 pb-5">
                                <h3 className="text-lg font-bold text-gray-800 mb-4">Personal Details</h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Date of Birth</label>
                                        <input type="date" value={editForm.dob}
                                            onChange={(e) => setEditForm({ ...editForm, dob: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Gender</label>
                                        <select value={editForm.gender}
                                            onChange={(e) => setEditForm({ ...editForm, gender: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none bg-white text-gray-900">
                                            <option value="">Select</option>
                                            <option value="Male">Male</option>
                                            <option value="Female">Female</option>
                                            <option value="Other">Other</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Nationality</label>
                                        <input type="text" value={editForm.nationality}
                                            onChange={(e) => setEditForm({ ...editForm, nationality: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Caste</label>
                                        <input type="text" value={editForm.caste}
                                            onChange={(e) => setEditForm({ ...editForm, caste: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">PWD</label>
                                        <select value={editForm.isPwd ? 'yes' : 'no'}
                                            onChange={(e) => setEditForm({ ...editForm, isPwd: e.target.value === 'yes' })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none bg-white text-gray-900">
                                            <option value="no">No</option>
                                            <option value="yes">Yes</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Aadhar No.</label>
                                        <input type="text" value={editForm.aadharNo}
                                            onChange={(e) => setEditForm({ ...editForm, aadharNo: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Residential Address</label>
                                        <textarea value={editForm.residentialAddress}
                                            onChange={(e) => setEditForm({ ...editForm, residentialAddress: e.target.value })}
                                            rows={2}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white"></textarea>
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Identification Mark (if any)</label>
                                        <input type="text" value={editForm.identificationMark}
                                            onChange={(e) => setEditForm({ ...editForm, identificationMark: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                    </div>
                                </div>
                            </div>

                            {/* Professional Details */}
                            <div className="border-b border-gray-200 pb-5">
                                <h3 className="text-lg font-bold text-gray-800 mb-4">Professional Details</h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Designation / Role</label>
                                        <input type="text" value={editForm.designation || editForm.customRole}
                                            onChange={(e) => setEditForm({ ...editForm, designation: e.target.value, customRole: e.target.value })}
                                            placeholder={selectedUser.role === 'TEACHER' ? "e.g. Subject Teacher, Class Teacher" : selectedUser.role === 'PRINCIPAL' ? "e.g. Principal" : "e.g. Receptionist, Gardener"}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Department / Subject(s)</label>
                                        <input type="text" value={editForm.department}
                                            onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                                            placeholder={selectedUser.role === 'TEACHER' ? "e.g. Mathematics, Science" : selectedUser.role === 'PRINCIPAL' ? "e.g. Administration, Academics" : "e.g. Teaching, Administrative, Support"}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Date of Joining</label>
                                        <input type="date" value={editForm.joiningDate}
                                            onChange={(e) => setEditForm({ ...editForm, joiningDate: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Current Salary (₹)</label>
                                        <input type="number" value={editForm.salary}
                                            onChange={(e) => setEditForm({ ...editForm, salary: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                    </div>
                                    {(selectedUser.role === 'TEACHER' || selectedUser.role === 'PRINCIPAL') && (
                                        <div className="md:col-span-2">
                                            <label className="block text-sm font-semibold text-gray-700 mb-1">Qualification</label>
                                            <input type="text" value={editForm.highestQualification}
                                                onChange={(e) => setEditForm({ ...editForm, highestQualification: e.target.value })}
                                                placeholder="e.g., M.Sc., B.Ed., Ph.D."
                                                className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                        </div>
                                    )}
                                    {(selectedUser.role === 'ACCOUNTANT' || selectedUser.role === 'STAFF') && (
                                        <div>
                                            <label className="block text-sm font-semibold text-gray-700 mb-1">Employment Type</label>
                                            <select value={editForm.employmentType}
                                                onChange={(e) => setEditForm({ ...editForm, employmentType: e.target.value })}
                                                className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none bg-white text-gray-900">
                                                {EMPLOYMENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                                            </select>
                                        </div>
                                    )}
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Status</label>
                                        <select value={editForm.status}
                                            onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none bg-white text-gray-900">
                                            {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                                        </select>
                                    </div>
                                </div>
                            </div>

                            {/* Official Document */}
                            <div>
                                <h3 className="text-lg font-bold text-gray-800 mb-4">Official Document</h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Document Type</label>
                                        <select value={editForm.officialDocType}
                                            onChange={(e) => setEditForm({ ...editForm, officialDocType: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none bg-white text-gray-900">
                                            {DOC_TYPES.map((d) => <option key={d} value={d}>{d}</option>)}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1">Document Number</label>
                                        <input type="text" value={editForm.officialDocNumber}
                                            onChange={(e) => setEditForm({ ...editForm, officialDocNumber: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="shrink-0 bg-gray-50 border-t border-gray-200 p-4 sm:p-6 flex flex-wrap items-center justify-end gap-3">
                            <button type="button" onClick={() => { setShowEditModal(false); setSelectedUser(null); }}
                                className="min-h-10 px-6 py-2 border-2 border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 transition-colors font-medium">
                                Cancel
                            </button>
                            <button
                                onClick={handleUpdateUser}
                                disabled={isUpdating || !editForm.fullName || !editForm.email}
                                className="flex items-center space-x-2 px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors font-medium"
                            >
                                <Edit2 size={16} />
                                {isUpdating ? "Saving..." : "Save Changes"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Change Password Modal */}
            {showPasswordModal && selectedUser && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div role="dialog" aria-modal="true" aria-labelledby="password-title" className="bg-white rounded-xl shadow-2xl max-w-md w-full flex max-h-[90dvh] flex-col overflow-hidden">
                        <div className="shrink-0 px-6 pt-6">
                            <div className="flex items-center justify-between mb-6">
                                <h2 id="password-title" className="text-xl font-bold text-gray-800 flex items-center gap-2">
                                    <Key size={20} className="text-amber-600" />
                                    Change Password
                                </h2>
                                <button type="button" aria-label="Close" onClick={() => { setShowPasswordModal(false); setSelectedUser(null); }}
                                    className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
                                    <X size={20} className="text-gray-600" />
                                </button>
                            </div>
                        </div>
                        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">

                            <p className="text-sm text-gray-600 mb-4">
                                Changing password for <strong>{selectedUser.fullName}</strong>
                            </p>

                            <div className="space-y-4">
                                <div>
                                    <label className="block text-sm font-semibold text-gray-700 mb-1">Current Password <span className="text-red-500">*</span></label>
                                    <div className="relative">
                                        <input type={showCurrentPassword ? "text" : "password"} value={passwordForm.currentPassword}
                                            onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                                            className="w-full px-4 py-2 pr-10 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                        <button type="button" aria-label={showCurrentPassword ? "Hide current password" : "Show current password"} onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                                            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-600 transition-colors">
                                            {showCurrentPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                        </button>
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-sm font-semibold text-gray-700 mb-1">New Password <span className="text-red-500">*</span></label>
                                    <div className="relative">
                                        <input type={showNewPassword ? "text" : "password"} value={passwordForm.newPassword}
                                            onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                                            className="w-full px-4 py-2 pr-10 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none text-gray-900 bg-white" />
                                        <button type="button" aria-label={showNewPassword ? "Hide new password" : "Show new password"} onClick={() => setShowNewPassword(!showNewPassword)}
                                            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-600 transition-colors">
                                            {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                        </button>
                                    </div>
                                </div>
                            </div>

                        </div>
                        <div className="shrink-0 flex flex-wrap justify-end gap-3 px-6 pb-6 pt-2">
                                <button type="button" onClick={() => { setShowPasswordModal(false); setSelectedUser(null); }}
                                    className="min-h-10 px-6 py-2 border-2 border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 transition-colors font-medium">
                                    Cancel
                                </button>
                                <button
                                    onClick={handleChangePassword}
                                    disabled={isChangingPassword || !passwordForm.currentPassword || !passwordForm.newPassword}
                                    className="flex items-center space-x-2 px-6 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 disabled:opacity-50 transition-colors font-medium"
                                >
                                    <Key size={16} />
                                    {isChangingPassword ? "Changing..." : "Change Password"}
                                </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Principal Activation Warning Modal */}
            {showPrincipalWarningModal && pendingPrincipalActivation && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div role="dialog" aria-modal="true" aria-labelledby="principal-warning-title" className="bg-white rounded-xl shadow-2xl max-w-md w-full flex max-h-[90dvh] flex-col overflow-hidden">
                        <div className="shrink-0 px-6 pt-6">
                            <div className="flex items-center justify-between mb-4">
                                <h2 id="principal-warning-title" className="text-xl font-bold text-amber-700 flex items-center gap-2">
                                    <AlertCircle size={22} className="text-amber-500" />
                                    Principal Activation Warning
                                </h2>
                                <button type="button" aria-label="Close" onClick={() => { setShowPrincipalWarningModal(false); setPendingPrincipalActivation(null); }}
                                    className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
                                    <X size={20} className="text-gray-600" />
                                </button>
                            </div>
                        </div>
                        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
                            <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-4">
                                {pendingPrincipalActivation.action === 'add' ? (
                                    <>
                                        <p className="text-sm text-amber-900">
                                            Creating <strong>{pendingPrincipalActivation.userName}</strong> as Principal will automatically deactivate the existing active principal account. The previous principal will no longer be able to log in.
                                        </p>
                                        <p className="text-xs text-amber-700 mt-2 font-medium">
                                            Only one principal can be active at a time. Do you want to proceed?
                                        </p>
                                    </>
                                ) : (
                                    <>
                                        <p className="text-sm text-amber-900">
                                            Activating <strong>{pendingPrincipalActivation.userName}</strong> as Principal will automatically deactivate the existing active principal account. The previous principal will no longer be able to log in.
                                        </p>
                                        <p className="text-xs text-amber-700 mt-2 font-medium">
                                            Only one principal can be active at a time. Do you want to proceed?
                                        </p>
                                    </>
                                )}
                            </div>
                        </div>
                        <div className="shrink-0 flex flex-wrap justify-end gap-3 px-6 pb-6 pt-2">
                                <button type="button" onClick={() => { setShowPrincipalWarningModal(false); setPendingPrincipalActivation(null); }}
                                    className="min-h-10 px-6 py-2 border-2 border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 transition-colors font-medium">
                                    Cancel
                                </button>
                                {pendingPrincipalActivation.action === 'add' ? (
                                    <button
                                        onClick={confirmPrincipalAdd}
                                        disabled={isAdding}
                                        className="flex items-center space-x-2 px-6 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 disabled:opacity-50 transition-colors font-medium"
                                    >
                                        <CheckCircle2 size={16} />
                                        {isAdding ? "Creating..." : "Yes, Create & Deactivate Current"}
                                    </button>
                                ) : (
                                    <button
                                        onClick={() => confirmToggleStatus(pendingPrincipalActivation.userId, true)}
                                        disabled={isUpdating}
                                        className="flex items-center space-x-2 px-6 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 disabled:opacity-50 transition-colors font-medium"
                                    >
                                        <CheckCircle2 size={16} />
                                        {isUpdating ? "Activating..." : "Yes, Activate"}
                                    </button>
                                )}
                        </div>
                    </div>
                </div>
            )}

            {/* Delete Confirmation Modal */}
            {showDeleteModal && selectedUser && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div role="dialog" aria-modal="true" aria-labelledby="delete-user-title" className="bg-white rounded-xl shadow-2xl max-w-md w-full flex max-h-[90dvh] flex-col overflow-hidden">
                        <div className="shrink-0 px-6 pt-6">
                            <div className="flex items-start justify-between gap-3">
                                <h2 id="delete-user-title" className="text-xl font-bold text-gray-800 break-words">Delete {selectedUser.fullName}?</h2>
                                <button type="button" aria-label="Close" onClick={() => { setShowDeleteModal(false); setSelectedUser(null); }}
                                    className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
                                    <X size={20} className="text-gray-600" />
                                </button>
                            </div>
                        </div>
                        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
                            <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
                                <p className="text-sm text-red-800">
                                    <strong>{selectedUser.fullName}</strong> · {roleLabel(selectedUser.role)}{selectedUser.email ? ` · ${selectedUser.email}` : ""}.
                                    {hasLogin(selectedUser) ? " Their portal login stops working straight away." : ""}
                                </p>
                                <p className="text-xs text-red-700 mt-2">
                                    The school&apos;s server keeps the record and marks it inactive; it does not erase it. Use On in the list to restore it.
                                </p>
                            </div>
                        </div>
                        <div className="shrink-0 flex flex-wrap justify-end gap-3 px-6 pb-6 pt-2">
                                <button type="button" onClick={() => { setShowDeleteModal(false); setSelectedUser(null); }}
                                    className="min-h-10 px-6 py-2 border-2 border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 transition-colors font-medium">
                                    Cancel
                                </button>
                                <button
                                    onClick={handleDeleteUser}
                                    disabled={isDeleting}
                                    className="flex items-center space-x-2 px-6 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors font-medium"
                                >
                                    <Trash2 size={16} />
                                    {isDeleting ? "Deleting..." : "Delete"}
                                </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
