"use client";

import { useEffect, useRef, useState } from "react";
import { Bell, Filter, Link2, Plus, Edit2, Search, Trash2, X } from "lucide-react";
import toast from 'react-hot-toast';
import { apiErrorMessage } from "@/lib/apiError";
import { useGetNoticesQuery, useCreateNoticeMutation, useUpdateNoticeMutation, useDeleteNoticeMutation, NoticeTag, Notice } from "@/redux/api/operationsApi";

const TAG_TO_LABEL: Record<NoticeTag, string> = {
    ALL_NOTICES: "All Notices",
    GENERAL: "General",
    HOLIDAYS: "Holidays",
    EVENTS: "Events",
    EXAMS: "Exams",
    EMERGENCY: "Emergency",
};

const LABEL_TO_TAG: Record<string, NoticeTag> = {
    "All Notices": "ALL_NOTICES",
    General: "GENERAL",
    Holidays: "HOLIDAYS",
    Events: "EVENTS",
    Exams: "EXAMS",
    Emergency: "EMERGENCY",
};

// Keyed by the notice tag, which is what getCategoryColor looks up.
const TAG_COLORS: Record<NoticeTag, string> = {
    HOLIDAYS: "bg-emerald-50 text-emerald-700 border border-emerald-100",
    EXAMS: "bg-purple-50 text-purple-700 border border-purple-100",
    EVENTS: "bg-orange-50 text-orange-700 border border-orange-100",
    EMERGENCY: "bg-red-50 text-red-700 border border-red-100",
    GENERAL: "bg-blue-50 text-blue-700 border border-blue-100",
    ALL_NOTICES: "bg-rose-50 text-rose-700 border border-rose-100",
};

const TAG_LIST: NoticeTag[] = ["ALL_NOTICES", "GENERAL", "HOLIDAYS", "EVENTS", "EXAMS", "EMERGENCY"];

// A coloured left edge per category, so the kinds of notice are easy to tell apart at a glance.
const TAG_EDGE: Record<NoticeTag, string> = {
    HOLIDAYS: "border-l-emerald-500",
    EXAMS: "border-l-purple-500",
    EVENTS: "border-l-orange-500",
    EMERGENCY: "border-l-red-500",
    GENERAL: "border-l-blue-500",
    ALL_NOTICES: "border-l-blue-500",
};

// Older notices may carry the legacy ALL_NOTICES tag; they are shown and filtered as General.
const categoryOf = (tag: NoticeTag): NoticeTag => (tag === "ALL_NOTICES" ? "GENERAL" : tag);

function isValidUrl(value: string) {
    try {
        const u = new URL(value);
        return u.protocol === "http:" || u.protocol === "https:";
    } catch {
        return false;
    }
}

function formatDate(dateStr: string) {
    try {
        return new Date(dateStr).toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
        });
    } catch {
        return dateStr;
    }
}

function formatTime(dateStr: string) {
    try {
        return new Date(dateStr).toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: true,
        });
    } catch {
        return "";
    }
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

// "Today", "Yesterday", or the full date, used to group the list by day.
function dayLabel(dateStr: string) {
    const d = new Date(dateStr);
    const now = new Date();
    const diff = Math.round((startOfDay(now) - startOfDay(d)) / 86_400_000);
    if (diff === 0) return "Today";
    if (diff === 1) return "Yesterday";
    return d.toLocaleDateString("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "long",
        ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}),
    });
}

type NoticeForm = {
    title: string;
    tag: NoticeTag;
    content: string;
    link: string;
};

const emptyForm: NoticeForm = { title: "", tag: "GENERAL", content: "", link: "" };

const getCategoryColor = (tag: NoticeTag) => TAG_COLORS[categoryOf(tag)] ?? "bg-blue-50 text-blue-700 border border-blue-100";

/** One notice. `preview` is the read-only copy shown beside the composer. */
function NoticeCard({
    notice,
    highlight = false,
    preview = false,
    onEdit,
    onDelete,
}: {
    notice: Pick<Notice, "title" | "content" | "senderName" | "link" | "tag" | "createdAt">;
    highlight?: boolean;
    preview?: boolean;
    onEdit?: () => void;
    onDelete?: () => void;
}) {
    const title = notice.title.trim();
    const content = notice.content.trim();
    return (
        <div className={`group border border-l-4 ${TAG_EDGE[categoryOf(notice.tag)]} rounded-xl p-4 sm:p-5 transition-all duration-700 hover:shadow-sm relative ${highlight ? "border-rose-200 bg-rose-50" : preview ? "border-gray-100 bg-white" : "border-gray-100 hover:bg-gray-50"}`}>
            <div className="flex items-start justify-between mb-3">
                <div className={`space-y-1 flex-1 min-w-0 ${preview ? "" : "pr-24 sm:pr-16"}`}>
                    <div className="flex items-center space-x-3 flex-wrap gap-1">
                        <h3 className="font-bold text-gray-800">{notice.senderName}</h3>
                        <span className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${getCategoryColor(notice.tag)}`}>
                            {TAG_TO_LABEL[categoryOf(notice.tag)] ?? notice.tag}
                        </span>
                    </div>
                    <p className={`text-sm font-medium break-words ${title ? "text-gray-600" : "text-gray-500"}`}>{title || "Untitled notice"}</p>
                </div>
            </div>
            <p className={`text-sm leading-relaxed mb-4 break-words ${content ? "text-gray-600" : "text-gray-500"}`}>{content || "Your message will appear here."}</p>

            {notice.link && (
                <a
                    href={notice.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex max-w-full items-center gap-2 break-all text-sm text-blue-600 hover:text-blue-800 font-medium mb-3"
                >
                    <Link2 size={14} className="shrink-0" />
                    {notice.link}
                </a>
            )}
            <div className="flex flex-col">
                <div className="text-right ml-4 shrink-0">
                    <p className="text-xs text-gray-500 font-medium">{formatDate(notice.createdAt)}</p>
                    <p className="text-xs text-gray-500">{formatTime(notice.createdAt)}</p>
                </div>
                {!preview && (
                    <div className="absolute top-3 right-3 sm:top-5 sm:right-5 flex items-center gap-2">
                        <button
                            onClick={onEdit}
                            aria-label={`Edit ${title || "notice"}`}
                            className="inline-flex h-10 w-10 sm:h-auto sm:w-auto items-center justify-center sm:p-1.5 bg-rose-50 text-rose-600 rounded hover:bg-rose-100 transition-colors text-xs"
                        >
                            <Edit2 size={14} />
                        </button>
                        <button
                            onClick={onDelete}
                            aria-label={`Delete ${title || "notice"}`}
                            className="inline-flex h-10 w-10 sm:h-auto sm:w-auto items-center justify-center sm:p-1.5 bg-red-50 text-red-600 rounded hover:bg-red-100 transition-colors text-xs"
                        >
                            <Trash2 size={14} />
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}

export default function SuperAdminNoticeBoardPage() {
    const [selectedCategory, setSelectedCategory] = useState("All Notices");
    const [showForm, setShowForm] = useState(false);
    const [editingNotice, setEditingNotice] = useState<Notice | null>(null);
    const [showDeleteConfirm, setShowDeleteConfirm] = useState<string | null>(null);
    const [form, setForm] = useState<NoticeForm>(emptyForm);
    const [search, setSearch] = useState("");
    // The notice that was just published or edited stays tinted for a moment so it is easy to spot.
    const [highlightId, setHighlightId] = useState<string | null>(null);
    const composerRef = useRef<HTMLDivElement>(null);
    const titleRef = useRef<HTMLInputElement>(null);

    const { data: notices = [], isLoading, isError, refetch } = useGetNoticesQuery();
    const [createNotice, { isLoading: isCreating }] = useCreateNoticeMutation();
    const [updateNotice, { isLoading: isUpdating }] = useUpdateNoticeMutation();
    const [deleteNotice, { isLoading: isDeleting }] = useDeleteNoticeMutation();

    // Escape closes the delete confirmation.
    useEffect(() => {
        if (!showDeleteConfirm) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setShowDeleteConfirm(null); };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [showDeleteConfirm]);

    // Bring the composer into view and focus the title whenever it opens (new or edit).
    useEffect(() => {
        if (!showForm) return;
        composerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        titleRef.current?.focus({ preventScroll: true });
    }, [showForm, editingNotice]);

    // Drop the highlight after a couple of seconds.
    useEffect(() => {
        if (!highlightId) return;
        const t = setTimeout(() => setHighlightId(null), 2600);
        return () => clearTimeout(t);
    }, [highlightId]);

    // Newest first, narrowed by category and by what was typed in the search box.
    const sortedNotices = [...notices].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const q = search.trim().toLowerCase();
    const filteredNotices = sortedNotices.filter(
        (n) =>
            (selectedCategory === "All Notices" || categoryOf(n.tag) === LABEL_TO_TAG[selectedCategory]) &&
            (!q || [n.title, n.content, n.senderName].some((v) => v.toLowerCase().includes(q)))
    );
    const countFor = (tag: NoticeTag) => (tag === "ALL_NOTICES" ? notices.length : notices.filter((n) => categoryOf(n.tag) === tag).length);

    const dayGroups: { label: string; items: Notice[] }[] = [];
    for (const n of filteredNotices) {
        const label = dayLabel(n.createdAt);
        const last = dayGroups[dayGroups.length - 1];
        if (last?.label === label) last.items.push(n);
        else dayGroups.push({ label, items: [n] });
    }

    // The link is optional, but when given it must be a full http(s) address.
    const linkInvalid = form.link.trim() !== "" && !isValidUrl(form.link.trim());
    const canSubmit = form.title.trim() !== "" && form.content.trim() !== "" && !linkInvalid && !isCreating && !isUpdating;

    const openCreate = () => {
        setEditingNotice(null);
        setForm(emptyForm);
        setShowForm(true);
    };

    const openEdit = (notice: Notice) => {
        setEditingNotice(notice);
        setForm({ title: notice.title, tag: categoryOf(notice.tag), content: notice.content, link: notice.link ?? "" });
        setShowForm(true);
    };

    const handleSubmit = async () => {
        if (!canSubmit) return;

        try {
            if (editingNotice) {
                await updateNotice({
                    noticeId: editingNotice.id,
                    data: {
                        title: form.title.trim(),
                        content: form.content.trim(),
                        senderName: editingNotice.senderName,
                        tag: form.tag,
                        link: form.link.trim() || undefined,
                    },
                }).unwrap();
                setHighlightId(editingNotice.id);
                toast.success("Notice updated successfully!");
            } else {
                const created = await createNotice({
                    title: form.title.trim(),
                    content: form.content.trim(),
                    senderName: "Super Admin",
                    tag: form.tag,
                    link: form.link.trim() || undefined,
                }).unwrap();
                // Show the new notice even if a filter or search would have hidden it.
                if (created?.id) setHighlightId(created.id);
                setSelectedCategory("All Notices");
                setSearch("");
                toast.success("Notice broadcasted successfully!");
            }
            setShowForm(false);
            setForm(emptyForm);
            setEditingNotice(null);
        } catch (err) {
            toast.error(apiErrorMessage(err, "Failed to save notice. Please try again."));
        }
    };

    const handleDelete = async (noticeId: string) => {
        try {
            await deleteNotice(noticeId).unwrap();
            setShowDeleteConfirm(null);
            toast.success("Notice deleted successfully!");
        } catch (err) {
            toast.error(apiErrorMessage(err, "Failed to delete notice."));
        }
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-gray-800">Broadcast Notice Board</h1>
                    <p className="text-gray-500 mt-1">Send notices to all portals</p>
                </div>
                <button
                    onClick={openCreate}
                    className="flex shrink-0 items-center space-x-2 whitespace-nowrap bg-rose-600 text-white px-4 py-2 rounded-lg hover:bg-rose-700 transition-colors shadow-md hover:shadow-lg font-medium"
                >
                    <Plus size={20} />
                    <span>Create Notice</span>
                </button>
            </div>

            {/* Create / Edit Notice Form */}
            {showForm && (
                <div ref={composerRef} className="scroll-mt-6 bg-white rounded-xl shadow-md border-t-4 border-rose-600 p-6">
                    <h2 className="text-xl font-bold text-gray-800 mb-4">
                        {editingNotice ? "Edit Notice" : "Create Broadcast Notice"}
                    </h2>
                    <div className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label htmlFor="notice-title" className="block text-sm font-semibold text-gray-700 mb-2">
                                    Notice Title <span className="text-red-500">*</span>
                                </label>
                                <input
                                    ref={titleRef}
                                    id="notice-title"
                                    type="text"
                                    value={form.title}
                                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                                    placeholder="Enter notice title..."
                                    className="w-full border rounded p-2 text-gray-900 placeholder-gray-500 focus:ring focus:ring-rose-500 focus:outline-none"
                                />
                            </div>
                            <div>
                                <label htmlFor="notice-category" className="block text-sm font-semibold text-gray-700 mb-2">
                                    Category <span className="text-red-500">*</span>
                                </label>
                                <select
                                    id="notice-category"
                                    value={form.tag}
                                    onChange={(e) => setForm({ ...form, tag: e.target.value as NoticeTag })}
                                    className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:border-rose-500 focus:outline-none"
                                >
                                    {TAG_LIST.filter(t => t !== "ALL_NOTICES").map((tag) => (
                                        <option key={tag} value={tag}>{TAG_TO_LABEL[tag]}</option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div>
                            <label htmlFor="notice-content" className="block text-sm font-semibold text-gray-700 mb-2">
                                Message <span className="text-red-500">*</span>
                            </label>
                            <textarea
                                id="notice-content"
                                value={form.content}
                                onChange={(e) => setForm({ ...form, content: e.target.value })}
                                placeholder="Enter notice message..."
                                rows={4}
                                className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-500 focus:border-rose-500 focus:outline-none resize-none text-gray-900"
                            />
                        </div>

                        <div>
                            <label htmlFor="notice-link" className="block text-sm font-semibold text-gray-700 mb-2">
                                External Link (Optional)
                            </label>
                            <input
                                id="notice-link"
                                type="url"
                                value={form.link}
                                onChange={(e) => setForm({ ...form, link: e.target.value })}
                                placeholder="https://..."
                                aria-invalid={linkInvalid}
                                aria-describedby={linkInvalid ? "notice-link-error" : undefined}
                                className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:outline-none text-gray-900 placeholder-gray-500 ${linkInvalid ? "border-red-400 focus:ring-red-500 focus:border-red-500" : "border-gray-200 focus:ring-rose-500 focus:border-rose-500"}`}
                            />
                            {linkInvalid && (
                                <p id="notice-link-error" className="mt-1 text-xs text-red-600">
                                    Enter a full link starting with https://
                                </p>
                            )}
                        </div>

                        {/* Live preview of how the notice will appear */}
                        <div>
                            <p className="block text-sm font-semibold text-gray-700 mb-2">Preview</p>
                            <div aria-live="polite" className="rounded-xl bg-gray-50 p-3">
                                <NoticeCard
                                    preview
                                    notice={{
                                        title: form.title,
                                        content: form.content,
                                        senderName: editingNotice?.senderName ?? "Super Admin",
                                        link: form.link.trim() && !linkInvalid ? form.link.trim() : null,
                                        tag: form.tag,
                                        createdAt: editingNotice?.createdAt ?? new Date().toISOString(),
                                    }}
                                />
                            </div>
                        </div>

                        <div className="flex justify-end space-x-3 pt-4 border-t border-gray-200">
                            <button
                                onClick={() => { setShowForm(false); setEditingNotice(null); setForm(emptyForm); }}
                                className="px-6 py-2 border-2 border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors font-medium"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleSubmit}
                                disabled={!canSubmit}
                                className={`px-6 py-2 rounded-lg font-medium transition-colors ${
                                    canSubmit
                                        ? "bg-rose-600 text-white hover:bg-rose-700"
                                        : "bg-gray-200 text-gray-500 cursor-not-allowed"
                                }`}
                            >
                                {editingNotice ? (isUpdating ? "Saving..." : "Save Changes") : (isCreating ? "Broadcasting..." : "Broadcast Notice")}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Delete Confirmation Modal */}
            {showDeleteConfirm && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div role="alertdialog" aria-modal="true" aria-labelledby="delete-notice-heading" aria-describedby="delete-notice-body" className="bg-white rounded-xl shadow-xl w-full max-w-md flex max-h-[90dvh] flex-col overflow-hidden">
                        <h3 id="delete-notice-heading" className="shrink-0 px-6 pt-6 text-lg font-bold text-gray-800">Delete Notice</h3>
                        <p id="delete-notice-body" className="min-h-0 flex-1 overflow-y-auto px-6 py-3 text-gray-600">Are you sure you want to delete this notice? This action cannot be undone.</p>
                        <div className="shrink-0 flex flex-wrap justify-end gap-3 px-6 pb-6 pt-2">
                            <button
                                onClick={() => setShowDeleteConfirm(null)}
                                className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 font-medium"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={() => handleDelete(showDeleteConfirm)}
                                disabled={isDeleting}
                                className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 font-medium disabled:opacity-50"
                            >
                                {isDeleting ? "Deleting..." : "Delete"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Notice Board */}
            <div className="bg-white rounded-xl shadow-md border-t-4 border-rose-600">
                <div className="p-6 border-b border-gray-100 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center space-x-3">
                        <div className="bg-rose-50 p-2 rounded-lg text-rose-600">
                            <Bell size={24} />
                        </div>
                        <h2 className="text-xl font-bold text-gray-800">All Broadcast Notices</h2>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                    <div className="relative">
                        <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
                        <input
                            type="search"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            onKeyDown={(e) => { if (e.key === "Escape") setSearch(""); }}
                            placeholder="Search notices..."
                            aria-label="Search notices"
                            className="w-full min-h-10 sm:w-64 pl-10 pr-9 py-2 bg-white border border-gray-200 rounded-lg text-sm text-gray-700 focus:ring-2 focus:ring-rose-500 focus:border-rose-500 focus:outline-none shadow-sm [&::-webkit-search-cancel-button]:appearance-none"
                        />
                        {search && (
                            <button
                                onClick={() => setSearch("")}
                                aria-label="Clear search"
                                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-500 hover:text-gray-700 rounded"
                            >
                                <X size={14} />
                            </button>
                        )}
                    </div>
                    <div className="relative">
                        <Filter size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
                        <select
                            value={selectedCategory}
                            aria-label="Filter by category"
                            onChange={(e) => setSelectedCategory(e.target.value)}
                            className="min-h-10 pl-10 pr-4 py-2 bg-white border border-gray-200 rounded-lg text-sm text-gray-700 focus:ring-2 focus:ring-rose-500 focus:border-rose-500 focus:outline-none appearance-none transition-all hover:border-rose-300 shadow-sm"
                        >
                            {TAG_LIST.map((tag) => (
                                <option key={tag} value={TAG_TO_LABEL[tag]}>{TAG_TO_LABEL[tag]}{isLoading ? "" : ` (${countFor(tag)})`}</option>
                            ))}
                        </select>
                    </div>
                    </div>
                </div>

                <div className="p-6 space-y-4">
                    {isLoading ? (
                        <div className="flex justify-center py-12">
                            <div className="w-8 h-8 border-4 border-rose-500 border-t-transparent rounded-full animate-spin" />
                        </div>
                    ) : isError ? (
                        <div className="text-center py-12">
                            <p className="text-gray-700 font-medium">Notices couldn&apos;t be loaded.</p>
                            <p className="text-gray-500 text-sm mt-1">It might be a temporary problem — try again in a moment.</p>
                            <button
                                onClick={() => refetch()}
                                className="mt-4 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 font-medium text-sm"
                            >
                                Try again
                            </button>
                        </div>
                    ) : filteredNotices.length > 0 ? (
                        dayGroups.map((group) => (
                            <section key={group.label} aria-label={group.label} className="space-y-3">
                                <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">{group.label}</h3>
                                {group.items.map((notice) => (
                                    <NoticeCard
                                        key={notice.id}
                                        notice={notice}
                                        highlight={highlightId === notice.id}
                                        onEdit={() => openEdit(notice)}
                                        onDelete={() => setShowDeleteConfirm(notice.id)}
                                    />
                                ))}
                            </section>
                        ))
                    ) : (
                        <div className="text-center py-12">
                            <div className="bg-gray-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 text-gray-300">
                                <Bell size={32} />
                            </div>
                            <p className="text-gray-500 font-medium">
                                {q
                                    ? `No notices match "${search.trim()}"${selectedCategory !== "All Notices" ? ` in ${selectedCategory}` : ""}`
                                    : selectedCategory === "All Notices"
                                        ? "No notices broadcasted yet"
                                        : `No notices in ${selectedCategory} category`}
                            </p>
                            {notices.length === 0 ? (
                                <button
                                    onClick={openCreate}
                                    className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-rose-600 text-white rounded-lg hover:bg-rose-700 font-medium text-sm"
                                >
                                    <Plus size={16} />
                                    Create the first notice
                                </button>
                            ) : (
                                <button
                                    onClick={() => { setSearch(""); setSelectedCategory("All Notices"); }}
                                    className="mt-4 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 font-medium text-sm"
                                >
                                    Show all notices
                                </button>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}