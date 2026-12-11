"use client";

import { useEffect, useRef, useState } from "react";
import { Bell, Filter, Link2, Paperclip, Plus, X, Edit2, Trash2, Search } from "lucide-react";
import toast from 'react-hot-toast';
import {
    useGetNoticesQuery,
    useCreateNoticeMutation,
    useUpdateNoticeMutation,
    useDeleteNoticeMutation,
    NoticeTag,
    Notice,
} from "@/redux/api/operationsApi";
import { Tooltip } from "@/components/ui/tooltip";
import { apiErrorMessage } from "@/lib/apiError";
import ModalShell from "@/components/principal/ModalShell";
import { Pager, groupByDay, paginate } from "@/components/principal/helpers";

type Category = Exclude<NoticeTag, "ALL_NOTICES">;

// One map for every category's label and colour, so the tag shown always matches the tag saved.
const CATEGORIES: { tag: Category; label: string; color: string }[] = [
    { tag: "GENERAL", label: "General", color: "bg-blue-50 text-blue-700 border border-blue-100" },
    { tag: "HOLIDAYS", label: "Holidays", color: "bg-emerald-50 text-emerald-700 border border-emerald-100" },
    { tag: "EVENTS", label: "Events", color: "bg-orange-50 text-orange-700 border border-orange-100" },
    { tag: "EXAMS", label: "Exams", color: "bg-purple-50 text-purple-700 border border-purple-100" },
    { tag: "EMERGENCY", label: "Emergency", color: "bg-red-50 text-red-700 border border-red-100" },
];

// Older notices may carry the legacy ALL_NOTICES tag; they are shown and filtered as General.
const categoryOf = (tag: NoticeTag): Category => (tag === "ALL_NOTICES" ? "GENERAL" : tag);
const categoryMeta = (tag: NoticeTag) => CATEGORIES.find((c) => c.tag === categoryOf(tag)) ?? CATEGORIES[0];

const FILTER_ALL = "All Notices";

function isValidUrl(value: string) {
    try {
        const u = new URL(value);
        return u.protocol === "http:" || u.protocol === "https:";
    } catch {
        return false;
    }
}

const fileName = (url: string) => decodeURIComponent(url.split("?")[0].split("/").pop() || "Attachment");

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

type NoticeLike = Pick<Notice, "title" | "content" | "senderName" | "link" | "file" | "tag" | "createdAt">;

/** One notice, as published. Also used (without actions) for the live preview in the composer. */
function NoticeCard({ notice, onEdit, onDelete }: { notice: NoticeLike; onEdit?: () => void; onDelete?: () => void }) {
    const meta = categoryMeta(notice.tag);
    return (
        <div className="group flex w-full justify-between gap-4 border border-gray-100 rounded-xl p-5 hover:bg-gray-50 transition-all duration-200 hover:shadow-sm relative">
            <div className="flex min-w-0 flex-col">
            <div className="flex items-start justify-between mb-3">
                <div className="space-y-1 flex-1 min-w-0">
                    <div className="flex items-center space-x-3 flex-wrap gap-1">
                        <h3 className="font-bold text-gray-800">{notice.senderName}</h3>
                        <span className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${meta.color}`}>
                            {meta.label}
                        </span>
                    </div>
                    <p className={`text-sm font-medium break-words ${notice.title.trim() ? "text-gray-600" : "text-gray-400"}`}>{notice.title.trim() || "Untitled notice"}</p>
                </div>
            </div>
            <p className={`text-sm leading-relaxed mb-4 whitespace-pre-line break-words ${notice.content.trim() ? "text-gray-600" : "text-gray-400"}`}>{notice.content.trim() || "Your message will appear here."}</p>
            {notice.link && (
                <a
                    href={notice.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-start gap-2 text-sm text-blue-600 hover:text-blue-800 font-medium mb-3 break-all"
                >
                    <Link2 size={14} className="mt-1 shrink-0" />
                    {notice.link}
                    <span className="sr-only">(opens in a new tab)</span>
                </a>
            )}
            {notice.file && (
                <a
                    href={notice.file}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-start gap-2 text-sm text-blue-600 hover:text-blue-800 font-medium mb-3 break-all"
                >
                    <Paperclip size={14} className="mt-1 shrink-0" />
                    {fileName(notice.file)}
                    <span className="sr-only">(opens in a new tab)</span>
                </a>
            )}
            </div>
            <div className="flex shrink-0 flex-col items-center justify-between mt-3 pt-3 border-t border-gray-100">
                <div className="text-left">
                    <p className="text-xs text-gray-500 font-medium">{formatDate(notice.createdAt)}</p>
                    <p className="text-xs text-gray-400">{formatTime(notice.createdAt)}</p>
                </div>
                {onEdit && onDelete && (
                    <div className="flex items-center gap-2">
                    <Tooltip content="Edit Notice" side="top">
                    <button
                        onClick={onEdit}
                        className="flex h-10 w-10 items-center justify-center bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition-colors"
                    >
                        <Edit2 size={16} />
                    </button>
                    </Tooltip>
                    <Tooltip content="Delete Notice" side="top">
                    <button
                        onClick={onDelete}
                        className="flex h-10 w-10 items-center justify-center bg-red-50 text-red-600 rounded-lg hover:bg-red-100 transition-colors"
                    >
                        <Trash2 size={16} />
                    </button>
                    </Tooltip>
                    </div>
                )}
            </div>
        </div>
    );
}

export default function PrincipalNoticeBoardPage() {
    const [selectedCategory, setSelectedCategory] = useState(FILTER_ALL);
    const [showCreateForm, setShowCreateForm] = useState(false);
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const composerRef = useRef<HTMLDivElement>(null);
    const titleRef = useRef<HTMLInputElement>(null);

    const [form, setForm] = useState({
        title: "",
        tag: "GENERAL" as Category,
        content: "",
        link: "",
    });

    const [editingNotice, setEditingNotice] = useState<Notice | null>(null);
    const [editForm, setEditForm] = useState({
        title: "",
        tag: "GENERAL" as Category,
        content: "",
        link: "",
    });

    const [deletingNotice, setDeletingNotice] = useState<Notice | null>(null);

    const { data: notices = [], isLoading, isError, refetch } = useGetNoticesQuery();
    const [createNotice, { isLoading: isCreating }] = useCreateNoticeMutation();
    const [updateNotice, { isLoading: isUpdating }] = useUpdateNoticeMutation();
    const [deleteNotice, { isLoading: isDeleting }] = useDeleteNoticeMutation();

    const sortedNotices = [...notices].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const countFor = (tag: Category) => notices.filter((n) => categoryOf(n.tag) === tag).length;
    const q = search.trim().toLowerCase();
    const filteredNotices = sortedNotices
        .filter((n) => selectedCategory === FILTER_ALL || categoryOf(n.tag) === CATEGORIES.find((c) => c.label === selectedCategory)?.tag)
        .filter((n) => !q || [n.title, n.content, n.senderName].some((v) => v.toLowerCase().includes(q)));
    const { pageCount, current, pageRows } = paginate(filteredNotices, page);
    const groups = groupByDay(pageRows, (n) => n.createdAt);

    // Bring the composer into view and focus the title whenever it opens.
    useEffect(() => {
        if (!showCreateForm) return;
        composerRef.current?.scrollIntoView({ block: "start" });
        titleRef.current?.focus({ preventScroll: true });
    }, [showCreateForm]);

    const createLinkInvalid = form.link.trim() !== "" && !isValidUrl(form.link.trim());
    const editLinkInvalid = editForm.link.trim() !== "" && !isValidUrl(editForm.link.trim());
    const canPublish = form.title.trim() !== "" && form.content.trim() !== "" && !createLinkInvalid && !isCreating;
    const canSaveEdit = editForm.title.trim() !== "" && editForm.content.trim() !== "" && !editLinkInvalid && !isUpdating;

    const handleCreateNotice = async () => {
        if (!canPublish) return;
        try {
            await createNotice({
                title: form.title.trim(),
                content: form.content.trim(),
                senderName: "Principal's Desk",
                tag: form.tag,
                link: form.link.trim() || undefined,
            }).unwrap();
            toast.success("Notice published.");
            setShowCreateForm(false);
            setSelectedCategory(FILTER_ALL);
            setSearch("");
            setPage(1);
            setForm({ title: "", tag: "GENERAL", content: "", link: "" });
        } catch (err) {
            toast.error(apiErrorMessage(err, "Couldn't publish the notice. Check your connection and try again."));
        }
    };

    const handleOpenEdit = (notice: Notice) => {
        setEditingNotice(notice);
        setEditForm({
            title: notice.title,
            tag: categoryOf(notice.tag),
            content: notice.content,
            link: notice.link ?? "",
        });
    };

    const handleSaveEdit = async () => {
        if (!editingNotice || !canSaveEdit) return;
        try {
            await updateNotice({
                noticeId: editingNotice.id,
                data: {
                    title: editForm.title.trim(),
                    content: editForm.content.trim(),
                    tag: editForm.tag,
                    link: editForm.link.trim() || undefined,
                },
            }).unwrap();
            toast.success("Changes saved.");
            setEditingNotice(null);
        } catch (err) {
            toast.error(apiErrorMessage(err, "Couldn't save your changes. Check your connection and try again."));
        }
    };

    const handleConfirmDelete = async () => {
        if (!deletingNotice) return;
        try {
            await deleteNotice(deletingNotice.id).unwrap();
            toast.success("Notice deleted.");
            setDeletingNotice(null);
        } catch (err) {
            toast.error(apiErrorMessage(err, "Couldn't delete the notice. Check your connection and try again."));
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center space-x-4">

                    <div className="h-6 w-px bg-gray-300"></div>
                    <h1 className="text-3xl font-bold text-gray-800">School Notice Board</h1>
                </div>
                <button
                    onClick={() => setShowCreateForm(!showCreateForm)}
                    aria-expanded={showCreateForm}
                    className="flex items-center space-x-2 bg-purple-600 text-white px-4 py-2 rounded-lg hover:bg-purple-700 transition-colors shadow-md hover:shadow-lg font-medium"
                >
                    {showCreateForm ? <X size={20} /> : <Plus size={20} />}
                    <span>{showCreateForm ? "Cancel" : "Create Notice"}</span>
                </button>
            </div>

            {/* Create Notice Form */}
            {showCreateForm && (
                <div ref={composerRef} className="scroll-mt-6 bg-white rounded-xl shadow-md border-t-4 border-purple-600 p-6">
                    <h2 className="text-xl font-bold text-gray-800 mb-4">Create New Notice</h2>
                    <div className="grid gap-6 lg:grid-cols-2">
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
                                    className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 focus:outline-none text-gray-900"
                                />
                            </div>
                            <div>
                                <label htmlFor="notice-category" className="block text-sm font-semibold text-gray-700 mb-2">
                                    Category <span className="text-red-500">*</span>
                                </label>
                                <select
                                    id="notice-category"
                                    value={form.tag}
                                    onChange={(e) => setForm({ ...form, tag: e.target.value as Category })}
                                    className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 focus:outline-none text-gray-900"
                                >
                                    {CATEGORIES.map((c) => (
                                        <option key={c.tag} value={c.tag}>{c.label}</option>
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
                                className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 focus:outline-none resize-none text-gray-900"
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
                                aria-invalid={createLinkInvalid}
                                aria-describedby={createLinkInvalid ? "notice-link-error" : undefined}
                                className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:outline-none text-gray-900 placeholder-gray-500 ${createLinkInvalid ? "border-red-400 focus:ring-red-500 focus:border-red-500" : "border-gray-200 focus:ring-purple-500 focus:border-purple-500"}`}
                            />
                            {createLinkInvalid && (
                                <p id="notice-link-error" className="mt-1.5 text-xs text-red-700">Enter a full link starting with https://</p>
                            )}
                        </div>

                        <div className="flex justify-end space-x-3 pt-4 border-t border-gray-200">
                            <button
                                onClick={() => setShowCreateForm(false)}
                                className="min-h-10 px-6 py-2 border-2 border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors font-medium"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleCreateNotice}
                                disabled={!canPublish}
                                className={`min-h-10 px-6 py-2 rounded-lg font-medium transition-colors ${
                                    canPublish
                                        ? "bg-purple-600 text-white hover:bg-purple-700"
                                        : "bg-gray-200 text-gray-400 cursor-not-allowed"
                                }`}
                            >
                                {isCreating ? "Publishing..." : "Publish Notice"}
                            </button>
                        </div>
                    </div>
                    <div className="min-w-0">
                        <p className="mb-2 text-sm font-semibold text-gray-700">Preview</p>
                        <div aria-live="polite" className="rounded-xl bg-gray-50 p-3">
                            <NoticeCard
                                notice={{
                                    title: form.title,
                                    content: form.content,
                                    senderName: "Principal's Desk",
                                    link: form.link.trim() && !createLinkInvalid ? form.link.trim() : null,
                                    file: null,
                                    tag: form.tag,
                                    createdAt: new Date().toISOString(),
                                }}
                            />
                        </div>
                    </div>
                    </div>
                </div>
            )}

            {/* Notice Board Section */}
            <div id="published-notices" className="scroll-mt-6 bg-white rounded-xl shadow-md border-t-4 border-purple-600">
                <div className="p-6 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center space-x-3">
                        <div className="bg-purple-50 p-2 rounded-lg text-purple-600">
                            <Bell size={24} />
                        </div>
                        <h2 className="text-xl font-bold text-gray-800">All Notices</h2>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        <div className="relative">
                            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                            <input
                                type="search"
                                aria-label="Search notices"
                                placeholder="Search notices"
                                value={search}
                                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                                className="w-52 pl-10 pr-4 py-2 bg-white border border-gray-200 rounded-lg text-sm text-gray-700 focus:ring-2 focus:ring-purple-500 focus:border-purple-500 focus:outline-none shadow-sm"
                            />
                        </div>
                        <div className="relative">
                            <Filter size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                            <select
                                aria-label="Filter notices by category"
                                value={selectedCategory}
                                onChange={(e) => { setSelectedCategory(e.target.value); setPage(1); }}
                                className="pl-10 pr-4 py-2 bg-white border border-gray-200 rounded-lg text-sm text-gray-700 focus:ring-2 focus:ring-purple-500 focus:border-purple-500 focus:outline-none appearance-none transition-all hover:border-purple-300 shadow-sm"
                            >
                                <option value={FILTER_ALL}>{FILTER_ALL} ({notices.length})</option>
                                {CATEGORIES.map((c) => (
                                    <option key={c.tag} value={c.label}>{c.label} ({countFor(c.tag)})</option>
                                ))}
                            </select>
                        </div>
                    </div>
                </div>

                <div className="p-6 space-y-4">
                    {isLoading ? (
                        <div className="flex justify-center py-12">
                            <div className="w-8 h-8 border-4 border-purple-500 border-t-transparent rounded-full motion-safe:animate-spin" />
                        </div>
                    ) : isError ? (
                        <div className="text-center py-12">
                            <div className="bg-gray-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 text-gray-300">
                                <Bell size={32} />
                            </div>
                            <p className="text-gray-500 font-medium">Notices couldn&apos;t be loaded.</p>
                            <p className="mt-1 text-sm text-gray-500">It might be a temporary problem — try again in a moment.</p>
                            <button onClick={() => refetch()} className="mt-4 px-4 py-2 text-sm font-medium text-purple-600 border border-purple-300 rounded-lg hover:bg-purple-50 transition-colors">Try again</button>
                        </div>
                    ) : filteredNotices.length > 0 ? (
                        groups.map((g) => (
                            <section key={g.label} aria-label={g.label} className="space-y-4">
                                <h3 className="rounded-lg bg-gray-50 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-gray-500">{g.label}</h3>
                                {g.items.map((notice) => (
                                    <NoticeCard key={notice.id} notice={notice} onEdit={() => handleOpenEdit(notice)} onDelete={() => setDeletingNotice(notice)} />
                                ))}
                            </section>
                        ))
                    ) : notices.length === 0 ? (
                        <div className="text-center py-12">
                            <div className="bg-gray-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 text-gray-300">
                                <Bell size={32} />
                            </div>
                            <p className="text-gray-500 font-medium">No notices published yet</p>
                            <p className="mt-1 text-sm text-gray-500">Publish the first one and it will appear in every portal.</p>
                            <button onClick={() => setShowCreateForm(true)} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700 transition-colors"><Plus size={17} /> Create Notice</button>
                        </div>
                    ) : (
                        <div className="text-center py-12">
                            <div className="bg-gray-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 text-gray-300">
                                <Bell size={32} />
                            </div>
                            <p className="text-gray-500 font-medium">
                                {q
                                    ? `No notices match "${search.trim()}"${selectedCategory !== FILTER_ALL ? ` in ${selectedCategory}` : ""}`
                                    : `No notices in ${selectedCategory} category`}
                            </p>
                            <button onClick={() => { setSearch(""); setSelectedCategory(FILTER_ALL); setPage(1); }} className="mt-4 rounded-lg bg-gray-100 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-200 transition-colors">Show all notices</button>
                        </div>
                    )}
                </div>
                <Pager total={filteredNotices.length} page={current} pageCount={pageCount} onPage={(n) => { setPage(n); document.getElementById("published-notices")?.scrollIntoView({ block: "start" }); }} noun="notices" />
            </div>

            {/* Edit Notice Modal */}
            {editingNotice && (
                <ModalShell label="Edit notice" onClose={() => setEditingNotice(null)}>
                    <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full max-h-[90dvh] flex flex-col overflow-hidden">
                        <div className="shrink-0 bg-white border-b border-gray-200 p-4 sm:p-6 flex items-center justify-between gap-3">
                            <h2 className="text-xl font-bold text-gray-800">Edit Notice</h2>
                            <button onClick={() => setEditingNotice(null)} aria-label="Close" className="flex h-10 w-10 shrink-0 items-center justify-center hover:bg-gray-100 rounded-lg transition-colors">
                                <X size={20} className="text-gray-600" />
                            </button>
                        </div>
                        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
                            <div>
                                <label htmlFor="edit-notice-title" className="block text-sm font-semibold text-gray-700 mb-2">
                                    Notice Title <span className="text-red-500">*</span>
                                </label>
                                <input
                                    id="edit-notice-title"
                                    type="text"
                                    value={editForm.title}
                                    onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                                    className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 focus:outline-none text-gray-900"
                                />
                            </div>
                            <div>
                                <label htmlFor="edit-notice-category" className="block text-sm font-semibold text-gray-700 mb-2">
                                    Category <span className="text-red-500">*</span>
                                </label>
                                <select
                                    id="edit-notice-category"
                                    value={editForm.tag}
                                    onChange={(e) => setEditForm({ ...editForm, tag: e.target.value as Category })}
                                    className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 focus:outline-none text-gray-900"
                                >
                                    {CATEGORIES.map((c) => (
                                        <option key={c.tag} value={c.tag}>{c.label}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label htmlFor="edit-notice-content" className="block text-sm font-semibold text-gray-700 mb-2">
                                    Message <span className="text-red-500">*</span>
                                </label>
                                <textarea
                                    id="edit-notice-content"
                                    value={editForm.content}
                                    onChange={(e) => setEditForm({ ...editForm, content: e.target.value })}
                                    rows={4}
                                    className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 focus:outline-none resize-none text-gray-900"
                                />
                            </div>
                            <div>
                                <label htmlFor="edit-notice-link" className="block text-sm font-semibold text-gray-700 mb-2">
                                    External Link (Optional)
                                </label>
                                <input
                                    id="edit-notice-link"
                                    type="url"
                                    value={editForm.link}
                                    onChange={(e) => setEditForm({ ...editForm, link: e.target.value })}
                                    aria-invalid={editLinkInvalid}
                                    aria-describedby={editLinkInvalid ? "edit-notice-link-error" : undefined}
                                    className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:outline-none text-gray-900 ${editLinkInvalid ? "border-red-400 focus:ring-red-500 focus:border-red-500" : "border-gray-200 focus:ring-purple-500 focus:border-purple-500"}`}
                                />
                                {editLinkInvalid && (
                                    <p id="edit-notice-link-error" className="mt-1.5 text-xs text-red-700">Enter a full link starting with https://</p>
                                )}
                            </div>
                        </div>
                            <div className="shrink-0 flex justify-end gap-3 p-4 sm:px-6 border-t border-gray-200 bg-gray-50">
                                <button
                                    onClick={() => setEditingNotice(null)}
                                    className="min-h-10 px-6 py-2 border-2 border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors font-medium"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={handleSaveEdit}
                                    disabled={!canSaveEdit}
                                    className={`min-h-10 px-6 py-2 rounded-lg font-medium transition-colors ${
                                        canSaveEdit
                                            ? "bg-purple-600 text-white hover:bg-purple-700"
                                            : "bg-gray-200 text-gray-400 cursor-not-allowed"
                                    }`}
                                >
                                    {isUpdating ? "Saving..." : "Save Changes"}
                                </button>
                            </div>
                    </div>
                </ModalShell>
            )}

            {/* Delete Confirmation Modal */}
            {deletingNotice && (
                <ModalShell role="alertdialog" label="Delete notice" onClose={() => setDeletingNotice(null)}>
                    <div className="bg-white rounded-xl shadow-2xl max-w-md w-full">
                        <div className="p-6 text-center">
                            <div className="flex items-center justify-center mb-4">
                                <div className="p-3 rounded-full bg-red-100">
                                    <Trash2 size={24} className="text-red-600" />
                                </div>
                            </div>
                            <h3 className="text-xl font-bold text-gray-800 mb-2">Delete Notice</h3>
                            <p className="text-gray-600 mb-6">
                                Are you sure you want to delete the notice <strong>&quot;{deletingNotice.title}&quot;</strong>? It will be removed from every portal. This action cannot be undone.
                            </p>
                            <div className="flex gap-3">
                                <button
                                    onClick={() => setDeletingNotice(null)}
                                    className="flex-1 px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors font-medium"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={handleConfirmDelete}
                                    disabled={isDeleting}
                                    className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors font-medium"
                                >
                                    {isDeleting ? "Deleting..." : "Delete"}
                                </button>
                            </div>
                        </div>
                    </div>
                </ModalShell>
            )}
        </div>
    );
}
