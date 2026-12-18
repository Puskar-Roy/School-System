"use client";

import { useState, use } from "react";
import { Bell, Send, Paperclip, X, Info } from "lucide-react";
import toast from 'react-hot-toast';
import { useGetAnnouncementsQuery, useCreateAnnouncementMutation } from "@/redux/api/operationsApi";
import { useGetTeacherClassesQuery } from "@/redux/api/teacherApi";
import { apiErrorMessage } from "@/lib/apiError";
import { clock, groupByDay, paginate } from "@/components/teacher/helpers";
import { OldPager, OldSearch } from "@/components/teacher/OldControls";

const TITLE_MAX = 120;

function validUrl(value: string) {
    try {
        const u = new URL(value);
        return u.protocol === "http:" || u.protocol === "https:";
    } catch {
        return false;
    }
}

type Item = { title: string; content: string; fileUrl: string | null; createdAt: string; teacher?: { fullName: string } };

/** One announcement as it appears on the board (also used for the live preview). */
function AnnouncementCard({ a }: { a: Item }) {
    return (
        <div className="p-6 hover:bg-gray-50 transition-colors group">
            <div className="flex justify-between items-start mb-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="px-2.5 py-0.5 rounded text-xs font-bold border flex items-center gap-1.5 bg-emerald-100 text-emerald-700 border-emerald-200">
                        <Info size={14} />
                        Announcement
                    </span>
                    <span className="text-sm text-gray-500 font-medium">{clock(a.createdAt)}</span>
                </div>
            </div>

            <h3 className="text-lg font-bold text-gray-800 mb-1 break-words">{a.title || "Untitled announcement"}</h3>
            {a.teacher?.fullName && <p className="text-xs text-gray-500 mb-2">Posted by {a.teacher.fullName}</p>}
            <p className="text-gray-600 text-sm leading-relaxed whitespace-pre-wrap break-words">{a.content}</p>

            {a.fileUrl && (
                <div className="mt-4 flex items-center space-x-2 text-sm text-emerald-600 bg-emerald-50 w-fit max-w-full px-3 py-1.5 rounded-md">
                    <Paperclip size={14} className="shrink-0" />
                    <a href={a.fileUrl} target="_blank" rel="noopener noreferrer" className="font-medium hover:underline">
                        View Attachment<span className="sr-only"> (opens in a new tab)</span>
                    </a>
                </div>
            )}
        </div>
    );
}

export default function TeacherAnnouncementsPage({ params }: { params: Promise<{ id: string }> }) {
    const { id: classroomId } = use(params);

    const [isCreating, setIsCreating] = useState(false);
    const [title, setTitle] = useState("");
    const [content, setContent] = useState("");
    const [fileUrl, setFileUrl] = useState("");
    const [touched, setTouched] = useState(false);
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    // Portal layouts render pages only after their auth check, so localStorage is readable here.
    const [teacherId] = useState<string | null>(() => {
        try {
            return JSON.parse(localStorage.getItem("authUser") || "{}").teacher?.id ?? null;
        } catch {
            return null;
        }
    });

    const { data: myClasses = [] } = useGetTeacherClassesQuery();
    const className = myClasses.find((c) => c.id === classroomId)?.name ?? "this class";
    const { data: announcements = [], isLoading, isError, refetch } = useGetAnnouncementsQuery(classroomId);
    const [createAnnouncement, { isLoading: isCreating_ }] = useCreateAnnouncementMutation();

    const sorted = [...announcements].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const q = search.trim().toLowerCase();
    const visible = sorted.filter((a) => !q || [a.title, a.content, a.teacher?.fullName ?? ""].some((v) => v.toLowerCase().includes(q)));
    const { pageCount, current, pageRows } = paginate(visible, page);
    const groups = groupByDay(pageRows, (a) => a.createdAt);

    const titleMissing = touched && !title.trim();
    const contentMissing = touched && !content.trim();
    const linkError = fileUrl.trim() && !validUrl(fileUrl.trim()) ? "Enter a full link that starts with https://" : null;

    const resetForm = () => {
        setTitle("");
        setContent("");
        setFileUrl("");
        setTouched(false);
        setIsCreating(false);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setTouched(true);
        if (!title.trim() || !content.trim() || linkError) return;

        if (!teacherId) {
            toast.error("Your teacher record wasn't found. Log out, log in again, then post.");
            return;
        }

        try {
            await createAnnouncement({
                title: title.trim(),
                content: content.trim(),
                fileUrl: fileUrl.trim() || undefined,
                teacherId,
                classroomId,
            }).unwrap();

            resetForm();
            setPage(1);
            toast.success(`Announcement posted to ${className}.`);
            refetch();
        } catch (err) {
            toast.error(apiErrorMessage(err, "Announcement not posted. Check your connection and try again."));
        }
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="text-3xl font-bold text-slate-800">Classroom Announcements</h1>

                {!isCreating && (
                    <button
                        onClick={() => setIsCreating(true)}
                        className="bg-emerald-600 text-white px-5 py-2.5 rounded-lg font-semibold hover:bg-emerald-700 transition-all flex items-center space-x-2 shadow-md hover:shadow-lg"
                    >
                        <Bell size={20} />
                        <span>New Announcement</span>
                    </button>
                )}
            </div>

            {/* Create Announcement Form */}
            {isCreating && (
                <div className="bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden">
                    <div className="bg-slate-50 px-6 py-4 border-b border-gray-100 flex justify-between items-center">
                        <h2 className="font-bold text-lg text-gray-800 flex items-center gap-2">
                            <Send size={18} className="text-emerald-500" />
                            Compose Announcement
                        </h2>
                        <button onClick={resetForm} aria-label="Close" className="text-gray-500 hover:text-gray-600">
                            <X size={20} />
                        </button>
                    </div>

                    <form onSubmit={handleSubmit} noValidate className="p-6 grid gap-6 lg:grid-cols-2">
                        <div className="space-y-5 min-w-0">
                            <div className="space-y-1.5">
                                <label htmlFor="ann-title" className="text-sm font-semibold text-gray-700">Title</label>
                                <input
                                    id="ann-title"
                                    type="text"
                                    required
                                    value={title}
                                    maxLength={TITLE_MAX}
                                    onChange={(e) => setTitle(e.target.value)}
                                    placeholder="e.g., Assignment Due Date Change"
                                    aria-invalid={titleMissing}
                                    className={`w-full px-4 py-2 rounded-lg border focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none transition-all text-gray-800 ${titleMissing ? "border-red-400" : "border-gray-300"}`}
                                />
                                <div className="flex justify-between text-xs">
                                    <span className={titleMissing ? "text-red-600" : "text-gray-500"}>{titleMissing ? "Add a title." : "Keep it short and specific."}</span>
                                    <span className="text-gray-500">{title.length}/{TITLE_MAX}</span>
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <label htmlFor="ann-message" className="text-sm font-semibold text-gray-700">Message</label>
                                <textarea
                                    id="ann-message"
                                    required
                                    value={content}
                                    onChange={(e) => setContent(e.target.value)}
                                    rows={4}
                                    placeholder="Type your announcement content here..."
                                    aria-invalid={contentMissing}
                                    className={`w-full px-3 py-2 rounded-lg border focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none transition-all resize-none text-gray-800 ${contentMissing ? "border-red-400" : "border-gray-300"}`}
                                />
                                {contentMissing && <p className="text-xs text-red-600">Write the message.</p>}
                                <p className="text-xs text-gray-500 text-right">Visible to all students in this classroom.</p>
                            </div>

                            <div className="space-y-1.5">
                                <label htmlFor="ann-url" className="text-sm font-semibold text-gray-700">Attachment URL (optional)</label>
                                <input
                                    id="ann-url"
                                    type="url"
                                    value={fileUrl}
                                    onChange={(e) => setFileUrl(e.target.value)}
                                    placeholder="https://drive.google.com/..."
                                    aria-invalid={!!linkError}
                                    className={`w-full px-4 py-2 rounded-lg border focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none transition-all text-gray-800 ${linkError ? "border-red-400" : "border-gray-300"}`}
                                />
                                <p className={`text-xs ${linkError ? "text-red-600" : "text-gray-500"}`}>
                                    {linkError ?? "A worksheet, a slide deck or a form. Students open it in a new tab."}
                                </p>
                            </div>
                        </div>

                        {/* Live preview of what students will see */}
                        <div className="min-w-0">
                            <p className="text-sm font-semibold text-gray-700">Preview</p>
                            <div className="mt-1.5 overflow-hidden rounded-lg border border-dashed border-gray-300 bg-gray-50">
                                {title.trim() || content.trim() ? (
                                    <AnnouncementCard a={{ title: title.trim(), content: content.trim() || "Your message appears here.", fileUrl: !linkError && fileUrl.trim() ? fileUrl.trim() : null, createdAt: new Date().toISOString() }} />
                                ) : (
                                    <p className="px-6 py-12 text-center text-sm text-gray-500">Start typing to see how students will see it.</p>
                                )}
                            </div>
                        </div>

                        <div className="flex justify-end pt-2 border-t border-gray-100 lg:col-span-2">
                            <div className="flex space-x-3">
                                <button
                                    type="button"
                                    onClick={resetForm}
                                    className="px-5 py-2 rounded-lg font-medium text-gray-600 hover:bg-gray-100 transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={isCreating_}
                                    className="bg-emerald-600 text-white px-6 py-2 rounded-lg font-semibold hover:bg-emerald-700 disabled:opacity-50 transition-colors shadow-sm"
                                >
                                    {isCreating_ ? "Posting..." : "Post Announcement"}
                                </button>
                            </div>
                        </div>
                    </form>
                </div>
            )}

            {/* Announcements History */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="p-5 border-b border-gray-100 bg-gray-50 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3">
                        <h2 className="font-bold text-slate-800 text-lg">Posted Announcements</h2>
                        <span className="text-sm text-gray-500 bg-white px-3 py-1 rounded-full border border-gray-200 shadow-sm">
                            Total: {isLoading ? "…" : announcements.length}
                        </span>
                    </div>
                    <OldSearch label="Search announcements" value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search announcements..." className="sm:w-72" />
                </div>

                <div>
                    {isLoading ? (
                        <div className="p-10 text-center">
                            <div className="w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                            <p className="text-slate-500">Loading announcements...</p>
                        </div>
                    ) : isError ? (
                        <div className="p-10 text-center text-gray-500">
                            <p>Announcements couldn&apos;t be loaded. It might be a temporary problem — try again in a moment.</p>
                            <button onClick={() => refetch()} className="mt-3 px-4 py-2 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">
                                Try again
                            </button>
                        </div>
                    ) : announcements.length === 0 ? (
                        <div className="p-10 text-center text-gray-500">
                            <Bell size={48} className="mx-auto text-gray-300 mb-4" />
                            <p>No announcements posted yet.</p>
                            {!isCreating && (
                                <button onClick={() => setIsCreating(true)} className="text-emerald-600 font-medium hover:underline mt-2">
                                    Create your first post
                                </button>
                            )}
                        </div>
                    ) : visible.length === 0 ? (
                        <div className="p-10 text-center text-gray-500">
                            <p>No announcements match &ldquo;{search.trim()}&rdquo;.</p>
                            <button onClick={() => { setSearch(""); setPage(1); }} className="mt-3 px-4 py-2 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">
                                Clear search
                            </button>
                        </div>
                    ) : (
                        <>
                            {groups.map((g) => (
                                <section key={g.label} aria-label={g.label}>
                                    <h3 className="px-6 py-2 text-xs font-semibold text-gray-600 uppercase tracking-wider bg-gray-50 border-y border-gray-100">{g.label}</h3>
                                    <div className="divide-y divide-gray-100">
                                        {g.items.map((announcement) => (
                                            <AnnouncementCard key={announcement.id} a={{ ...announcement, fileUrl: announcement.fileUrl ?? null }} />
                                        ))}
                                    </div>
                                </section>
                            ))}
                            <OldPager total={visible.length} page={current} pageCount={pageCount} onPage={setPage} />
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
