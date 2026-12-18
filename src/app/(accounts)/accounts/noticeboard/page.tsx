"use client";

import { Fragment, useState } from "react";
import { useGetNoticesQuery, type Notice, type NoticeTag } from "@/redux/api/operationsApi";
import { Pager, groupByDay, paginate } from "@/components/accounts/controls";
import {
    Bell,
    Filter,
    FileText,
    Image as ImageIcon,
    Link2,
    Download,
    ExternalLink,
    Megaphone,
    Search,
} from "lucide-react";

const tagToLabel: Record<string, string> = {
    GENERAL: 'General',
    HOLIDAYS: 'Holidays',
    EVENTS: 'Events',
    EXAMS: 'Exams',
    EMERGENCY: 'Emergency',
};

const categories = ["All Notices", "General", "Holidays", "Events", "Exams", "Emergency"];

// Older notices may carry the legacy ALL_NOTICES tag; they are shown and filtered as General.
const labelOf = (tag: NoticeTag) => tagToLabel[tag] ?? "General";

const buildAttachments = (notice: Notice) => {
    const attachments: { type: string; name: string; url: string }[] = [];
    if (notice.link) {
        attachments.push({ type: 'link', name: 'View Link', url: notice.link });
    }
    if (notice.file) {
        const filename = decodeURIComponent(notice.file.split('?')[0].split('/').pop() || 'Attachment');
        attachments.push({
            type: /\.pdf$/i.test(filename) ? 'pdf' : 'image',
            name: filename,
            url: notice.file,
        });
    }
    return attachments;
};

const getFileIcon = (type: string) => {
    switch (type) {
        case "pdf": return <FileText className="text-red-600" size={20} />;
        case "image": return <ImageIcon className="text-green-600" size={20} />;
        case "link": return <Link2 className="text-blue-600" size={20} />;
        default: return <FileText className="text-gray-600" size={20} />;
    }
};

const getCategoryColor = (category: string) => {
    switch (category) {
        case "Holidays": return "bg-green-100 text-green-800";
        case "Events": return "bg-orange-100 text-orange-800";
        case "Emergency": return "bg-red-100 text-red-800";
        default: return "bg-blue-100 text-blue-800";
    }
};

const formatDate = (dateStr: string) => new Date(dateStr).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
const formatTime = (dateStr: string) => new Date(dateStr).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });

export default function AccountsNoticeBoardPage() {
    const [selectedCategory, setSelectedCategory] = useState("All Notices");
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const { data: notices = [], isLoading, isError, refetch } = useGetNoticesQuery();

    const q = search.trim().toLowerCase();
    const filteredNotices = [...notices]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .filter((n) => selectedCategory === "All Notices" || labelOf(n.tag) === selectedCategory)
        .filter((n) => !q || [n.title, n.content, n.senderName].some((v) => v.toLowerCase().includes(q)));
    const countFor = (category: string) => (category === "All Notices" ? notices.length : notices.filter((n) => labelOf(n.tag) === category).length);
    const { pageCount, current, pageRows } = paginate(filteredNotices, page);
    const groups = groupByDay(pageRows, (n) => n.createdAt);

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div className="flex items-center space-x-4">
                    <div className="flex items-center space-x-2">
                        <Megaphone className="text-amber-500" size={28} />
                        <h1 className="text-3xl font-bold text-gray-800">Notice Board</h1>
                    </div>
                </div>
            </div>

            {/* Notice Board Section */}
            <div className="bg-white rounded-lg shadow-md p-6 border border-gray-100">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-6 border-b pb-3">
                    <div className="flex items-center space-x-2">
                        <Bell className="text-amber-500" size={24} />
                        <h2 className="text-xl font-semibold text-gray-800">Circulars & Announcements</h2>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        <div className="relative">
                            <Search size={16} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                            <label htmlFor="notice-search" className="sr-only">Search notices</label>
                            <input
                                id="notice-search"
                                type="text"
                                value={search}
                                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                                placeholder="Search notices"
                                className="border border-gray-300 rounded-lg pl-9 pr-3 py-2 text-sm w-48 focus:ring-2 focus:ring-amber-500 focus:outline-none"
                            />
                        </div>
                        <div className="flex items-center space-x-2">
                            <Filter size={18} aria-hidden="true" className="text-gray-500" />
                            <label htmlFor="notice-category" className="sr-only">Category</label>
                            <select
                                id="notice-category"
                                value={selectedCategory}
                                onChange={(e) => { setSelectedCategory(e.target.value); setPage(1); }}
                                className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-amber-500 focus:outline-none"
                            >
                                {categories.map((category) => (
                                    <option key={category} value={category}>{category}{isLoading ? "" : ` (${countFor(category)})`}</option>
                                ))}
                            </select>
                        </div>
                    </div>
                </div>

                <div className="space-y-4">
                    {isLoading ? (
                        <div className="text-center py-8">
                            <div className="w-10 h-10 border-4 border-amber-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                            <p className="text-gray-500">Loading notices...</p>
                        </div>
                    ) : isError ? (
                        <div className="text-center py-8">
                            <p className="font-medium text-red-600">Notices couldn&apos;t be loaded.</p>
                            <p className="text-sm text-gray-500 mt-1">It might be a temporary problem — try again in a moment.</p>
                            <button type="button" onClick={() => refetch()} className="mt-4 px-5 py-2 bg-amber-500 text-white rounded-lg hover:bg-amber-600 transition-colors font-medium shadow-md">
                                Try again
                            </button>
                        </div>
                    ) : filteredNotices.length > 0 ? (
                        groups.map((g) => (
                        <Fragment key={g.label}>
                        <h3 className="pt-2 text-xs font-semibold uppercase tracking-wide text-gray-500 first:pt-0">{g.label}</h3>
                        {g.items.map((notice) => {
                            const attachments = buildAttachments(notice);
                            const categoryLabel = labelOf(notice.tag);
                            return (
                                <div key={notice.id} className={`border border-gray-200 rounded-lg p-4 hover:bg-gray-50 transition-colors ${categoryLabel === "Emergency" ? "border-l-4 border-l-red-500" : ""}`}>
                                    <div className="flex items-start justify-between gap-3 mb-2">
                                        <div className="space-y-1 min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <h3 className="font-semibold text-gray-800">{notice.senderName}</h3>
                                                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${getCategoryColor(categoryLabel)}`}>
                                                    {categoryLabel}
                                                </span>
                                            </div>
                                            <p className="text-sm font-medium text-gray-700">{notice.title}</p>
                                        </div>
                                        <div className="text-right shrink-0">
                                            <p className="text-xs text-gray-500">{formatDate(notice.createdAt)}</p>
                                            <p className="text-xs text-gray-500">{formatTime(notice.createdAt)}</p>
                                        </div>
                                    </div>
                                    <p className="text-gray-600 text-sm mb-3 mt-2 whitespace-pre-line">{notice.content}</p>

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
                                                        className="flex items-center space-x-2 max-w-full bg-gray-50 hover:bg-gray-100 border border-gray-200 rounded-lg px-3 py-1.5 text-xs transition-colors group"
                                                    >
                                                        {getFileIcon(attachment.type)}
                                                        <span className="text-gray-700 font-medium truncate">{attachment.name}</span>
                                                        {attachment.type === "link" ? (
                                                            <ExternalLink size={14} className="shrink-0 text-gray-400 group-hover:text-amber-500" />
                                                        ) : (
                                                            <Download size={14} className="shrink-0 text-gray-400 group-hover:text-amber-500" />
                                                        )}
                                                        <span className="sr-only">(opens in a new tab)</span>
                                                    </a>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                        </Fragment>
                        ))
                    ) : (
                        <p className="text-gray-500 text-center py-8">
                            {notices.length === 0
                                ? "No notices yet. When the school publishes a notice, it appears here."
                                : q
                                    ? `No notices match “${search.trim()}”${selectedCategory !== "All Notices" ? ` in ${selectedCategory}` : ""}.`
                                    : `No notices in ${selectedCategory} category`}
                        </p>
                    )}
                </div>
                {!isLoading && !isError && filteredNotices.length > 0 && <Pager total={filteredNotices.length} page={current} pageCount={pageCount} onPage={setPage} className="-mx-6 -mb-6 mt-6 rounded-b-lg" />}
            </div>
        </div>
    );
}
