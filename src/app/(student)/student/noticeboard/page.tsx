"use client";

import { useState } from "react";
import { useGetNoticesQuery } from "@/redux/api/operationsApi";
import {
    Bell,
    Filter,
    FileText,
    Image as ImageIcon,
    Link2,
    FileImage,
    Download,
    ExternalLink,
    Search,
    X,
} from "lucide-react";
import { clock, groupByDay, paginate } from "@/components/student/helpers";
import Pagination from "@/components/student/Pagination";

// Map API tag to display label. Older notices may carry the legacy ALL_NOTICES tag;
// they are shown and filtered as General.
const tagToLabel: Record<string, string> = {
    ALL_NOTICES: 'General',
    GENERAL: 'General',
    HOLIDAYS: 'Holidays',
    EVENTS: 'Events',
    EXAMS: 'Exams',
    EMERGENCY: 'Emergency',
};

const categories = ["All Notices", "General", "Holidays", "Events", "Exams", "Emergency"];

export default function NoticeBoardPage() {
    const [selectedCategory, setSelectedCategory] = useState("All Notices");
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const { data: noticeData, isLoading, error, refetch } = useGetNoticesQuery();
    // Newest first.
    const notices = [...(noticeData ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    // Build attachment list from link + file fields
    const buildAttachments = (notice: { link: string | null; file: string | null }) => {
        const attachments: { type: string; name: string; url: string }[] = [];
        if (notice.link) {
            attachments.push({ type: 'link', name: 'View Link', url: notice.link });
        }
        if (notice.file) {
            const filename = notice.file.split('/').pop() ?? 'Attachment';
            attachments.push({
                type: filename.endsWith('.pdf') ? 'pdf' : 'image',
                name: filename,
                url: notice.file,
            });
        }
        return attachments;
    };

    const countFor = (category: string) => category === "All Notices" ? notices.length : notices.filter(n => tagToLabel[n.tag] === category).length;

    // Filter notices by selected category and search text
    const q = search.trim().toLowerCase();
    const filteredNotices = notices.filter(n =>
        (selectedCategory === "All Notices" || tagToLabel[n.tag] === selectedCategory) &&
        (!q || [n.title, n.content, n.senderName].some(v => v.toLowerCase().includes(q)))
    );
    const { pageCount, current, pageRows } = paginate(filteredNotices, page);
    const groups = groupByDay(pageRows, n => n.createdAt);

    const pickCategory = (category: string) => {
        setSelectedCategory(category);
        setPage(1);
    };
    const updateSearch = (value: string) => {
        setSearch(value);
        setPage(1);
    };

    const getFileIcon = (type: string) => {
        switch (type) {
            case "pdf": return <FileText className="text-red-500" size={20} />;
            case "image": return <ImageIcon className="text-emerald-500" size={20} />;
            case "link": return <Link2 className="text-blue-500" size={20} />;
            case "ppt": return <FileImage className="text-orange-500" size={20} />;
            default: return <FileText className="text-slate-500" size={20} />;
        }
    };

    const getCategoryColor = (category: string) => {
        switch (category) {
            case "Holidays": return "bg-emerald-50 text-emerald-700 border border-emerald-100";
            case "Exams": return "bg-purple-50 text-purple-700 border border-purple-100";
            case "Events": return "bg-orange-50 text-orange-700 border border-orange-100";
            case "Emergency": return "bg-red-50 text-red-700 border border-red-100";
            default: return "bg-blue-50 text-blue-700 border border-blue-100";
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div className="flex items-center space-x-4">
                    <h1 className="text-3xl font-bold text-gray-800">School Notice Board</h1>
                </div>
            </div>

            {/* Notice Board Section */}
            <div className="bg-white rounded-xl shadow-md border-t-4 border-blue-500">
                <div className="p-6 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center space-x-3">
                        <div className="bg-blue-50 p-2 rounded-lg text-blue-600">
                            <Bell size={24} />
                        </div>
                        <h2 className="text-xl font-bold text-gray-800">All Notices</h2>
                    </div>
                    <div className="flex min-w-0 max-w-full flex-wrap items-center gap-3">
                        <div className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
                            <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                            <label htmlFor="notice-search" className="sr-only">Search notices</label>
                            <input
                                id="notice-search"
                                type="search"
                                value={search}
                                onChange={(e) => updateSearch(e.target.value)}
                                onKeyDown={(e) => { if (e.key === "Escape") updateSearch(""); }}
                                placeholder="Search notices"
                                className="w-full bg-white border border-gray-200 rounded-lg py-2.5 pl-9 pr-8 text-sm text-gray-700 placeholder:text-gray-500 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 focus:outline-none transition-all hover:border-blue-300 shadow-sm [&::-webkit-search-cancel-button]:appearance-none"
                            />
                            {search && (
                                <button
                                    type="button"
                                    onClick={() => updateSearch("")}
                                    aria-label="Clear search"
                                    className="absolute right-1 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded text-gray-500 hover:bg-gray-100 hover:text-gray-700"
                                >
                                    <X size={14} aria-hidden="true" />
                                </button>
                            )}
                        </div>
                        <div className="relative min-w-0">
                            <Filter size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
                            <label htmlFor="notice-category" className="sr-only">Filter by category</label>
                            <select
                                id="notice-category"
                                value={selectedCategory}
                                onChange={(e) => pickCategory(e.target.value)}
                                className="max-w-full pl-10 pr-4 py-2.5 bg-white border border-gray-200 rounded-lg text-sm text-gray-700 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 focus:outline-none appearance-none transition-all hover:border-blue-300 shadow-sm"
                            >
                                {categories.map((category) => (
                                    <option key={category} value={category}>{category}{isLoading ? "" : ` (${countFor(category)})`}</option>
                                ))}
                            </select>
                        </div>
                    </div>
                </div>

                <div className="p-6 space-y-4">
                    {isLoading ? (
                        <div className="text-center py-12">
                            <div className="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                            <p className="text-gray-500">Loading notices...</p>
                        </div>
                    ) : error ? (
                        <div className="text-center py-12 text-red-500">
                            <p>Failed to load notices. It might be a temporary problem — try again in a moment.</p>
                            <button
                                onClick={() => refetch()}
                                className="min-h-10 mt-4 bg-white border border-gray-200 hover:border-blue-300 hover:bg-blue-50 rounded-lg px-4 py-2 text-sm font-medium text-gray-700 transition-colors"
                            >
                                Try again
                            </button>
                        </div>
                    ) : filteredNotices.length > 0 ? (
                        groups.map((group) => (
                            <section key={group.label} aria-label={group.label} className="space-y-4">
                                <h3 className="rounded-lg bg-gray-50 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-gray-500">{group.label}</h3>
                                {group.items.map((notice) => {
                                    const attachments = buildAttachments(notice);
                                    const dateLabel = tagToLabel[notice.tag] ?? notice.tag;
                                    return (
                                        <div key={notice.id} className="group border border-gray-100 rounded-xl p-5 hover:bg-gray-50 transition-all duration-200 hover:shadow-sm">
                                            <div className="flex items-start justify-between gap-3 mb-3">
                                                <div className="min-w-0 space-y-1">
                                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                                        <h4 className="font-bold text-gray-800">{notice.senderName}</h4>
                                                        <span className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${getCategoryColor(dateLabel)}`}>
                                                            {dateLabel}
                                                        </span>
                                                    </div>
                                                    <p className="text-sm font-medium text-gray-600">{notice.title}</p>
                                                </div>
                                                <time dateTime={notice.createdAt} className="shrink-0 text-xs text-gray-500 font-medium">{clock(notice.createdAt)}</time>
                                            </div>
                                            <p className="text-gray-600 text-sm leading-relaxed mb-4 whitespace-pre-line">{notice.content}</p>

                                            {attachments.length > 0 && (
                                                <div className="flex flex-wrap gap-3">
                                                    {attachments.map((attachment, idx) => (
                                                        <a
                                                            key={idx}
                                                            href={attachment.url}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="flex min-h-10 min-w-0 max-w-full items-center space-x-2 bg-white border border-gray-200 hover:border-blue-300 hover:bg-blue-50 rounded-lg px-3 py-2 text-xs transition-colors group/att"
                                                        >
                                                            {getFileIcon(attachment.type)}
                                                            <span className="truncate text-gray-600 font-medium group-hover/att:text-blue-700">{attachment.name}</span>
                                                            {attachment.type === "link" ? (
                                                                <ExternalLink size={14} className="shrink-0 text-gray-500 group-hover/att:text-blue-500" />
                                                            ) : (
                                                                <Download size={14} className="shrink-0 text-gray-500 group-hover/att:text-blue-500" />
                                                            )}
                                                        </a>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </section>
                        ))
                    ) : (
                        <div className="text-center py-12">
                            <div className="bg-gray-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 text-gray-300">
                                <Bell size={32} />
                            </div>
                            <p className="text-gray-500 font-medium">
                                {notices.length === 0
                                    ? "No notices yet."
                                    : q
                                      ? `No notices match “${search.trim()}”${selectedCategory !== "All Notices" ? ` in ${selectedCategory}` : ""}.`
                                      : `No notices in ${selectedCategory} category`}
                            </p>
                            {notices.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => { updateSearch(""); pickCategory("All Notices"); }}
                                    className="min-h-10 mt-4 bg-white border border-gray-200 hover:border-blue-300 hover:bg-blue-50 rounded-lg px-4 py-2 text-sm font-medium text-gray-700 transition-colors"
                                >
                                    Show all notices
                                </button>
                            )}
                        </div>
                    )}
                </div>
                {!isLoading && !error && <Pagination total={filteredNotices.length} page={current} pageCount={pageCount} onPage={setPage} />}
            </div>
        </div>
    );
}