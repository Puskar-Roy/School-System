"use client";

import { useState } from "react";
import { useGetNoticesQuery, type NoticeTag } from "@/redux/api/operationsApi";
import { groupByDay, paginate } from "@/components/teacher/helpers";
import { OldPager, OldSearch } from "@/components/teacher/OldControls";
import {
    Bell,
    Filter,
    FileText,
    Image as ImageIcon,
    Link2,
    FileImage,
    Download,
    ExternalLink,
    Megaphone,
} from "lucide-react";

const tagToLabel: Record<string, string> = {
    ALL_NOTICES: 'General',
    GENERAL: 'General',
    HOLIDAYS: 'Holidays',
    EVENTS: 'Events',
    EXAMS: 'Exams',
    EMERGENCY: 'Emergency',
};

// Older notices may carry the legacy ALL_NOTICES tag; they are shown and filtered as General.
const labelOf = (tag: NoticeTag | string) => tagToLabel[tag] ?? tag;

const categories = ["All Notices", "General", "Holidays", "Events", "Exams", "Emergency"];

export default function TeacherNoticeBoardPage() {
    const [selectedCategory, setSelectedCategory] = useState("All Notices");
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const { data: notices = [], isLoading, error, refetch } = useGetNoticesQuery();

    const buildAttachments = (notice: { link: string | null; file: string | null }) => {
        const attachments: { type: string; name: string; url: string }[] = [];
        if (notice.link) {
            attachments.push({ type: 'link', name: 'View Link', url: notice.link });
        }
        if (notice.file) {
            const filename = decodeURIComponent((notice.file.split('?')[0].split('/').pop() ?? 'Attachment') || 'Attachment');
            attachments.push({
                type: filename.toLowerCase().endsWith('.pdf') ? 'pdf' : 'image',
                name: filename,
                url: notice.file,
            });
        }
        return attachments;
    };

    // Newest first.
    const sortedNotices = [...notices].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const q = search.trim().toLowerCase();
    const filteredNotices = sortedNotices.filter(n =>
        (selectedCategory === "All Notices" || labelOf(n.tag) === selectedCategory) &&
        (!q || [n.title, n.content, n.senderName].some((v) => v.toLowerCase().includes(q)))
    );
    const { pageCount, current, pageRows } = paginate(filteredNotices, page);
    const groups = groupByDay(pageRows, (n) => n.createdAt);
    const countFor = (category: string) => category === "All Notices" ? notices.length : notices.filter(n => labelOf(n.tag) === category).length;

    const getFileIcon = (type: string) => {
        switch (type) {
            case "pdf": return <FileText className="text-red-600" size={20} />;
            case "image": return <ImageIcon className="text-green-600" size={20} />;
            case "link": return <Link2 className="text-blue-600" size={20} />;
            case "ppt": return <FileImage className="text-orange-600" size={20} />;
            default: return <FileText className="text-gray-600" size={20} />;
        }
    };

    const getCategoryColor = (category: string) => {
        switch (category) {
            case "Holidays": return "bg-green-100 text-green-800";
            case "Events": return "bg-orange-100 text-orange-800";
            case "Exams": return "bg-purple-100 text-purple-800";
            case "Emergency": return "bg-red-100 text-red-800";
            default: return "bg-blue-100 text-blue-800";
        }
    };

    const formatDate = (dateStr: string) => {
        const d = new Date(dateStr);
        return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
    };

    const formatTime = (dateStr: string) => {
        const d = new Date(dateStr);
        return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
    };

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div className="flex items-center space-x-4">
                    <div className="flex items-center space-x-2">
                        <Megaphone className="text-emerald-500 shrink-0" size={28} />
                        <h1 className="text-3xl font-bold text-gray-800">Staff General Notice Board</h1>
                    </div>
                </div>
            </div>

            {/* Notice Board Section */}
            <div className="bg-white rounded-lg shadow-md p-6 border border-gray-100">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-6 border-b border-gray-200 pb-3">
                    <div className="flex items-center space-x-2">
                        <Bell className="text-emerald-500" size={24} />
                        <h2 className="text-xl font-semibold text-gray-800">Circulars & Announcements</h2>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        <OldSearch label="Search notices" value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search notices..." className="w-full sm:w-64" />
                        <div className="flex items-center space-x-2">
                            <Filter size={18} className="text-gray-500" />
                            <select
                                value={selectedCategory}
                                onChange={(e) => { setSelectedCategory(e.target.value); setPage(1); }}
                                aria-label="Filter notices by category"
                                className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                            >
                                {categories.map((category) => (
                                    <option key={category} value={category}>{isLoading ? category : `${category} (${countFor(category)})`}</option>
                                ))}
                            </select>
                        </div>
                    </div>
                </div>

                <div className="space-y-4">
                    {isLoading ? (
                        <div className="text-center py-8">
                            <div className="w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                            <p className="text-gray-500">Loading notices...</p>
                        </div>
                    ) : error ? (
                        <div className="text-center py-8 text-red-500">
                            <p>Notices couldn&apos;t be loaded. It might be a temporary problem — try again in a moment.</p>
                            <button onClick={() => refetch()} className="mt-3 px-4 py-2 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">
                                Try again
                            </button>
                        </div>
                    ) : filteredNotices.length > 0 ? (
                        <>
                            {groups.map((g) => (
                                <section key={g.label} aria-label={g.label}>
                                    <h3 className="text-xs font-semibold text-gray-600 uppercase tracking-wider bg-gray-50 border border-gray-100 rounded-md px-3 py-1.5">{g.label}</h3>
                                    {g.items.map((notice) => {
                                        const attachments = buildAttachments(notice);
                                        const dateLabel = labelOf(notice.tag);
                                        const emergency = dateLabel === "Emergency";
                                        return (
                                            <div key={notice.id} className={`py-4 border-b border-gray-100 last:border-b-0 ${emergency ? "border-l-4 border-l-red-500 pl-3" : ""}`}>
                                                <div className="flex items-start justify-between gap-3 mb-2">
                                                <div className="space-y-1 min-w-0">
                                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                                        <h3 className="font-semibold text-gray-800">{notice.senderName}</h3>
                                                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${getCategoryColor(dateLabel)}`}>
                                                            {dateLabel}
                                                        </span>
                                                    </div>
                                                    <p className="text-sm font-medium text-gray-700 break-words">{notice.title}</p>
                                                </div>
                                                <div className="text-right shrink-0">
                                                    <p className="text-xs text-gray-500">{formatDate(notice.createdAt)}</p>
                                                    <p className="text-xs text-gray-500">{formatTime(notice.createdAt)}</p>
                                                </div>
                                            </div>
                                            <p className="text-gray-600 text-sm mb-3 mt-2 whitespace-pre-line break-words">{notice.content}</p>
        
                                            {attachments.length > 0 && (
                                                <div className="mt-4 pt-3 border-t border-gray-200">
                                                    <p className="text-xs font-medium text-gray-500 mb-2">Attachments:</p>
                                                    <div className="flex flex-wrap gap-2">
                                                        {attachments.map((attachment, idx) => (
                                                            <a
                                                                key={idx}
                                                                href={attachment.url}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="flex max-w-full items-center space-x-2 bg-gray-50 hover:bg-gray-100 border border-gray-200 rounded-lg px-3 py-1.5 text-xs transition-colors group"
                                                            >
                                                                {getFileIcon(attachment.type)}
                                                                <span className="text-gray-700 font-medium truncate">{attachment.name}</span>
                                                                {attachment.type === "link" ? (
                                                                    <ExternalLink size={14} className="shrink-0 text-gray-400 group-hover:text-emerald-500" />
                                                                ) : (
                                                                    <Download size={14} className="shrink-0 text-gray-400 group-hover:text-emerald-500" />
                                                                )}
                                                            </a>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}
        
                                            </div>
                                        );
                                    })}
                                </section>
                            ))}
                            <div className="-mx-6 -mb-6 mt-2">
                                <OldPager total={filteredNotices.length} page={current} pageCount={pageCount} onPage={setPage} />
                            </div>
                        </>
                    ) : notices.length === 0 ? (
                        <p className="text-gray-500 text-center py-8">No notices yet. When the school publishes a notice, it appears here.</p>
                    ) : (
                        <p className="text-gray-500 text-center py-8">
                            {q ? `No notices match "${search.trim()}"${selectedCategory !== "All Notices" ? ` in the ${selectedCategory} category` : ""}.` : `No notices in ${selectedCategory} category`}
                        </p>
                    )}
                </div>
            </div>
        </div>
    );
}
