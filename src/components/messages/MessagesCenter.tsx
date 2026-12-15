"use client";

import { useMemo, useState } from "react";
import { Search, Send, UserRound, X, ArrowLeft, Reply, Users, Check } from "lucide-react";
import toast from "react-hot-toast";
import { apiErrorMessage } from "@/lib/apiError";
import { AttachmentPicker, MessageAttachmentView, useSendMessageWithAttachment } from "@/components/messages/attachments";
import {
    useGetConversationQuery,
    useGetConversationsQuery,
    BULK_MESSAGE_LIMIT,
    useSendBulkMessageMutation,
    useUploadMessageAttachmentMutation,
    type MessageItem,
} from "@/redux/api/operationsApi";

/**
 * `group` makes tabs (e.g. Teachers / Students); `className` + `section` add class filters inside a group.
 * `readOnly` keeps a person in the list (and their messages readable) but out of the compose picker and with replies turned off.
 */
export type MessageRecipient = { id: string; name: string; role: string; group?: string; className?: string; section?: string; readOnly?: boolean };

type Props = {
    title?: string;
    recipients: MessageRecipient[];
    backHref?: string;
    readOnlyRoles?: string[];
    /** Show the "Send Message" button. Off for students: they write by opening a contact. */
    canCompose?: boolean;
    /** The "New Message" button picks many people (whole school, whole groups, classes or individuals) and sends each one a separate message. */
    massMessaging?: boolean;
};

const ROLE_LABEL: Record<string, string> = { TEACHER: "Teacher", "Class Teacher": "Class Teacher", PRINCIPAL: "Principal", ACCOUNTANT: "Accountant", SUPER_ADMIN: "Super Admin", STUDENT: "Student", STAFF: "Staff" };
const PAGE_SIZE = 30;
const PICK_PAGE = 50;
/** The longest message the server accepts. */
const MAX_MESSAGE_LENGTH = 5000;
const OTHER_GROUP = "Other senders";

/** School order: Nursery, LKG, UKG/KG, then Class 1, 2 … 12. */
function classRank(name: string) {
    if (/nursery/i.test(name)) return -4;
    if (/lkg/i.test(name)) return -3;
    if (/ukg/i.test(name)) return -2;
    if (/\bkg\b/i.test(name)) return -1;
    const n = name.match(/\d+/);
    return n ? Number(n[0]) : 100;
}
const byClass = (a: string, b: string) => classRank(a) - classRank(b) || a.localeCompare(b, undefined, { numeric: true });
const natural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });
const uniq = (values: (string | undefined)[]) => [...new Set(values.filter((v): v is string => !!v))];

const pill = (on: boolean) => `rounded-full px-4 py-1.5 text-sm font-semibold ring-1 transition ${on ? "bg-blue-600 text-white ring-blue-600" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`;
const selectCls = "rounded-xl border bg-white px-3 py-2 text-sm font-normal text-slate-700 outline-none focus:border-blue-500";
const fieldCls = "mt-1 w-full rounded-xl border px-3 py-2.5 font-normal outline-none focus:border-blue-500";
const labelCls = "block text-sm font-semibold text-slate-700";

export default function MessagesCenter({ title = "Messages", recipients, backHref, readOnlyRoles = [], canCompose = true, massMessaging = false }: Props) {
    // Portal layouts render their pages only after the localStorage auth check, so reading it here is safe.
    const [currentUserId] = useState(() => { try { return JSON.parse(localStorage.getItem("authUser") || "{}").id || ""; } catch { return ""; } });
    // `?to=<userId>` opens that person's conversation (used by the "Message" links on class and teacher lists).
    const [deepLink] = useState(() => { try { const q = new URLSearchParams(window.location.search); return { to: q.get("to"), className: q.get("class") || "", section: q.get("section") || "" }; } catch { return { to: null, className: "", section: "" }; } });
    const [selectedId, setSelectedId] = useState<string | null>(deepLink.to);
    const [search, setSearch] = useState("");
    const [tab, setTab] = useState<string | null>(null);
    const [classFilter, setClassFilter] = useState(deepLink.className);
    const [sectionFilter, setSectionFilter] = useState(deepLink.section);
    const [recentOnly, setRecentOnly] = useState(false);
    const [shown, setShown] = useState(PAGE_SIZE);
    const [detail, setDetail] = useState<MessageItem | null>(null);
    const [reply, setReply] = useState("");
    const [replyFile, setReplyFile] = useState<File | null>(null);

    // Compose dialog (single recipient, or many when `massMessaging`).
    const [sendOpen, setSendOpen] = useState(false);
    const [composeGroup, setComposeGroup] = useState<string | null>(null);
    const [composeClass, setComposeClass] = useState("");
    const [composeSection, setComposeSection] = useState("");
    const [composeTo, setComposeTo] = useState("");
    const [pickSearch, setPickSearch] = useState("");
    const [pickShown, setPickShown] = useState(PICK_PAGE);
    const [picked, setPicked] = useState<Set<string>>(() => new Set());
    const [draft, setDraft] = useState("");
    const [draftFile, setDraftFile] = useState<File | null>(null);
    const [massBusy, setMassBusy] = useState(false);
    // Shown in place of the form when some of the picked people could not be written to.
    const [massResult, setMassResult] = useState<{ sent: number; skipped: { id: string; reason: string; person?: MessageRecipient }[] } | null>(null);

    const { send: sendWithAttachment, busy: sendingOne, uploading } = useSendMessageWithAttachment();
    const [sendBulk] = useSendBulkMessageMutation();
    const [uploadAttachment, { isLoading: uploadingMass }] = useUploadMessageAttachmentMutation();
    const sending = sendingOne || massBusy;
    const draftTooLong = draft.trim().length > MAX_MESSAGE_LENGTH;

    // Refresh in the background, but not while the tab is hidden.
    const { data: conversations = [] } = useGetConversationsQuery(currentUserId, { skip: !currentUserId, pollingInterval: 30000, skipPollingIfUnfocused: true });
    const { data: messages = [] } = useGetConversationQuery({ userId: currentUserId, otherUserId: selectedId || "" }, { skip: !currentUserId || !selectedId, pollingInterval: 5000, skipPollingIfUnfocused: true });

    // People who have written to you but aren't in the allowed list still get a row, so no message is hidden.
    const people = useMemo(() => {
        const known = new Set(recipients.map(r => r.id));
        const hasGroups = recipients.some(r => r.group);
        const others = conversations.filter(c => !known.has(c.otherUserId)).map(c => ({
            id: c.otherUserId,
            name: c.otherUserName || ROLE_LABEL[c.otherUserRole] || c.otherUserRole,
            role: ROLE_LABEL[c.otherUserRole] || c.otherUserRole,
            rawRole: c.otherUserRole as string | undefined,
            group: hasGroups ? OTHER_GROUP : undefined,
            className: undefined as string | undefined,
            section: undefined as string | undefined,
            readOnly: undefined as boolean | undefined,
        }));
        return [...recipients.map(r => ({ ...r, rawRole: undefined as string | undefined })), ...others];
    }, [recipients, conversations]);

    const groups = useMemo(() => uniq(people.map(p => p.group)), [people]);
    const deepGroup = people.find(p => p.id === deepLink.to)?.group ?? (deepLink.className ? people.find(p => p.className === deepLink.className)?.group : undefined);
    const activeGroup = groups.length > 1 ? (tab && groups.includes(tab) ? tab : deepGroup && groups.includes(deepGroup) ? deepGroup : groups[0]) : null;
    const inGroup = useMemo(() => people.filter(p => !activeGroup || p.group === activeGroup), [people, activeGroup]);
    const classes = useMemo(() => uniq(inGroup.map(p => p.className)).sort(byClass), [inGroup]);
    const sections = useMemo(() => uniq(inGroup.filter(p => !classFilter || p.className === classFilter).map(p => p.section)).sort(natural), [inGroup, classFilter]);
    const rows = useMemo(() => {
        const q = search.toLowerCase();
        return inGroup
            .filter(p => (!classFilter || p.className === classFilter) && (!sectionFilter || p.section === sectionFilter))
            .map(r => { const c = conversations.find(x => x.otherUserId === r.id); return { ...r, lastMessage: c?.lastMessage || "No messages yet", lastMessageAt: c?.lastMessageAt || "" }; })
            .filter(r => (!recentOnly || r.lastMessageAt) && `${r.name} ${r.role} ${r.className ?? ""}`.toLowerCase().includes(q))
            .sort((a, b) => (recentOnly ? b.lastMessageAt.localeCompare(a.lastMessageAt) : 0));
    }, [inGroup, conversations, search, classFilter, sectionFilter, recentOnly]);
    const selected = people.find(r => r.id === selectedId);
    const replyDisabled = !!selected?.readOnly || readOnlyRoles.includes(selected?.role || "") || readOnlyRoles.includes(selected?.rawRole || "");

    // Who may be written to: group, then class and section, then the person.
    const writable = useMemo(() => recipients.filter(r => !r.readOnly), [recipients]);
    const sendGroups = useMemo(() => uniq(writable.map(r => r.group)), [writable]);
    // "" means "All groups" (mass picker only).
    const sendGroup = sendGroups.length > 1 ? (composeGroup !== null && (composeGroup === "" || sendGroups.includes(composeGroup)) ? composeGroup : (activeGroup && sendGroups.includes(activeGroup) ? activeGroup : sendGroups[0])) : null;
    const sendPool = writable.filter(r => !sendGroup || r.group === sendGroup);
    const sendClasses = uniq(sendPool.map(r => r.className)).sort(byClass);
    const sendSections = uniq(sendPool.filter(r => !composeClass || r.className === composeClass).map(r => r.section)).sort(natural);
    const sendChoices = sendPool.filter(r => (!composeClass || r.className === composeClass) && (!composeSection || r.section === composeSection));
    const pickChoices = sendChoices.filter(r => `${r.name} ${r.role} ${r.className ?? ""}`.toLowerCase().includes(pickSearch.toLowerCase()));

    const openCompose = () => {
        setComposeTo(selectedId && writable.some(r => r.id === selectedId) ? selectedId : "");
        setComposeGroup(massMessaging && sendGroups.length > 1 ? "" : activeGroup);
        setComposeClass(""); setComposeSection(""); setPickSearch(""); setPickShown(PICK_PAGE);
        setPicked(new Set());
        setMassResult(null);
        setSendOpen(true);
    };
    const togglePick = (ids: string[], on: boolean) => setPicked(prev => { const next = new Set(prev); ids.forEach(id => (on ? next.add(id) : next.delete(id))); return next; });
    const allPicked = (ids: string[]) => ids.length > 0 && ids.every(id => picked.has(id));

    const sendOne = async (receiverId: string, content: string, file: File | null) => {
        if (!content.trim() && !file) return;
        try {
            await sendWithAttachment(receiverId, content.trim(), file);
            toast.success("Message sent");
            const wasCompose = sendOpen;
            setDraft(""); setReply(""); setDraftFile(null); setReplyFile(null); setSendOpen(false);
            if (wasCompose) setSelectedId(receiverId);
        } catch (err) { toast.error(apiErrorMessage(err, "Failed to send message")); }
    };

    // Same message to each picked person as a separate conversation (never a group chat). The file is uploaded once.
    const sendMass = async () => {
        const ids = [...picked];
        const content = draft.trim();
        if (ids.length === 0 || (!content && !draftFile) || draftTooLong) return;
        setMassBusy(true);
        try {
            let attachment;
            try {
                attachment = draftFile ? await uploadAttachment(draftFile).unwrap() : undefined;
            } catch (err) { toast.error(apiErrorMessage(err, "The attachment could not be uploaded. Try again.")); return; }
            let sent = 0;
            const skipped: { id: string; reason: string }[] = [];
            for (let from = 0; from < ids.length; from += BULK_MESSAGE_LIMIT) {
                const batch = ids.slice(from, from + BULK_MESSAGE_LIMIT);
                try {
                    const result = await sendBulk({ receiverIds: batch, content, ...(attachment && { attachment }) }).unwrap();
                    sent += result.sent;
                    skipped.push(...result.failed.map(f => ({ id: f.receiverId, reason: f.reason })));
                } catch (err) {
                    // Keep only the people not reached yet, so pressing Send again never repeats a copy that went out.
                    setPicked(new Set(ids.slice(from)));
                    const before = sent > 0 ? `Sent to ${sent} people so far. ` : "";
                    // A dropped connection says nothing about whether the server finished the job.
                    toast.error(before + ((err as { status?: unknown })?.status === "FETCH_ERROR"
                        ? "The connection dropped, so the message may or may not have gone out. Check Recent before sending again."
                        : apiErrorMessage(err, "The message could not be sent. Try again.")), { duration: 8000 });
                    return;
                }
            }
            setDraft(""); setDraftFile(null); setPicked(new Set());
            if (skipped.length === 0) {
                toast.success(sent === 1 ? "Message sent" : `Message sent to ${sent} people`);
                setSendOpen(false);
            } else {
                setMassResult({ sent, skipped: skipped.map(f => ({ ...f, person: writable.find(r => r.id === f.id) })) });
            }
        } finally { setMassBusy(false); }
    };

    const close = () => { if (!massBusy) setSendOpen(false); };

    return (
        <div className="min-h-full bg-slate-50 px-3 py-5 sm:px-6 sm:py-8">
            <div className="mx-auto w-full max-w-7xl">
                <div className="mb-6 flex items-center justify-between gap-3">
                    {backHref && <a href={backHref} className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-blue-600"><ArrowLeft size={18} /> Back</a>}
                    <h1 className="mr-auto text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">{title}</h1>
                    {canCompose && (
                        <button onClick={openCompose} className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-blue-600 px-3 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-blue-700">
                            {massMessaging ? <Users size={16} /> : <Send size={16} />}
                            <span className="hidden sm:inline">{massMessaging ? "New Message" : "Send Message"}</span>
                            <span className="sm:hidden">{massMessaging ? "New" : "Send"}</span>
                        </button>
                    )}
                </div>

                {activeGroup && (
                    <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="People">
                        {groups.map(g => (
                            <button key={g} role="tab" aria-selected={g === activeGroup} onClick={() => { setTab(g); setClassFilter(""); setSectionFilter(""); setShown(PAGE_SIZE); }} className={pill(g === activeGroup)}>
                                {g} <span className="ml-1 text-xs opacity-70">{people.filter(p => p.group === g).length}</span>
                            </button>
                        ))}
                    </div>
                )}
                <div className="mb-4 flex items-center justify-between">
                    <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">Messages received</h2>
                    <span className="text-xs text-slate-400">{rows.length} people</span>
                </div>
                <div className="mb-4 flex items-center gap-3 rounded-xl bg-white px-4 py-3 ring-1 ring-slate-200">
                    <Search size={18} className="text-slate-400" />
                    <input value={search} onChange={e => { setSearch(e.target.value); setShown(PAGE_SIZE); }} placeholder="Search sender or role..." aria-label="Search people" className="w-full bg-transparent text-sm outline-none" />
                </div>
                {(classes.length > 0 || conversations.length > 0) && (
                    <div className="mb-4 flex flex-wrap items-center gap-2">
                        {classes.length > 0 && (
                            <select aria-label="Filter by class" value={classFilter} onChange={e => { setClassFilter(e.target.value); setSectionFilter(""); setShown(PAGE_SIZE); }} className={selectCls}>
                                <option value="">All classes</option>
                                {classes.map(c => <option key={c} value={c}>{c}</option>)}
                            </select>
                        )}
                        {sections.length > 0 && (
                            <select aria-label="Filter by section" value={sectionFilter} onChange={e => { setSectionFilter(e.target.value); setShown(PAGE_SIZE); }} className={selectCls}>
                                <option value="">All sections</option>
                                {sections.map(c => <option key={c} value={c}>Section {c}</option>)}
                            </select>
                        )}
                        <button onClick={() => { setRecentOnly(v => !v); setShown(PAGE_SIZE); }} aria-pressed={recentOnly} className={pill(recentOnly)}>Recent</button>
                    </div>
                )}
                <div className="space-y-3">
                    {rows.slice(0, shown).map(row => (
                        <button key={row.id} onClick={() => setSelectedId(row.id)} className="group flex w-full items-center gap-3 rounded-2xl bg-white p-4 text-left shadow-sm ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:shadow-md sm:gap-4">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600"><UserRound size={20} /></span>
                            <span className="min-w-0 flex-1">
                                <span className="block truncate font-bold text-slate-800">{row.name}</span>
                                <span className="mt-1 inline-block max-w-full truncate rounded-full bg-slate-100 px-2 py-0.5 align-top text-[11px] font-semibold text-slate-500">{row.role}{row.className ? ` · ${row.className}${row.section ? ` ${row.section}` : ""}` : ""}</span>
                                <span className="mt-1 block truncate text-xs text-slate-400">{row.lastMessage}</span>
                            </span>
                            <span className="hidden text-xs text-slate-400 sm:block">{row.lastMessageAt ? new Date(row.lastMessageAt).toLocaleDateString("en-IN") : ""}</span>
                        </button>
                    ))}
                    {rows.length === 0 && <div className="rounded-2xl bg-white p-12 text-center text-sm text-slate-400 ring-1 ring-slate-200">No senders found.</div>}
                    {rows.length > shown && <button onClick={() => setShown(n => n + PAGE_SIZE)} className="w-full rounded-2xl bg-white py-3 text-sm font-semibold text-blue-600 ring-1 ring-slate-200 hover:bg-slate-50">Show more ({rows.length - shown} remaining)</button>}
                </div>
            </div>

            {/* Conversation: header and reply box stay put, only the thread scrolls. */}
            {selectedId && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 sm:p-4" onClick={() => setSelectedId(null)}>
                    <div role="dialog" aria-modal="true" aria-label={`Conversation with ${selected?.name ?? ""}`} className="flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl" onClick={e => e.stopPropagation()}>
                        <div className="flex shrink-0 items-center justify-between gap-3 border-b p-4 sm:p-5">
                            <div className="min-w-0"><h3 className="truncate font-bold text-slate-900">Conversation with {selected?.name}</h3><p className="text-xs text-slate-500">{selected?.role}</p></div>
                            <button onClick={() => setSelectedId(null)} aria-label="Close conversation"><X className="text-slate-400" /></button>
                        </div>
                        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4 sm:p-5">
                            {messages.length === 0 && <p className="py-6 text-center text-sm text-slate-400">No messages yet.</p>}
                            {messages.map(m => (
                                <button key={m.id} onClick={() => setDetail(m)} className={`block max-w-[90%] break-words rounded-2xl p-3 text-left text-sm ${m.senderId === currentUserId ? "ml-auto bg-blue-600 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200"}`}>
                                    <MessageAttachmentView message={m} onDark={m.senderId === currentUserId} />
                                    {m.content}
                                    <span className="mt-1 block text-[10px] opacity-60">{new Date(m.createdAt).toLocaleString("en-IN")}</span>
                                </button>
                            ))}
                        </div>
                        <div className="shrink-0 border-t p-3 sm:p-4">
                            <div className="flex gap-2">
                                <input value={reply} onChange={e => setReply(e.target.value)} placeholder={replyDisabled ? "Replies are disabled" : "Write a reply..."} disabled={replyDisabled} aria-label="Reply" className="min-w-0 flex-1 rounded-xl border px-3 py-2 text-sm outline-none focus:border-blue-500" />
                                <button disabled={sending || (!reply.trim() && !replyFile) || replyDisabled} onClick={() => sendOne(selectedId, reply, replyFile)} aria-label={uploading ? "Uploading" : "Send reply"} className="rounded-xl bg-blue-600 px-4 text-white disabled:opacity-40"><Reply size={17} /></button>
                            </div>
                            {!replyDisabled && <div className="mt-2"><AttachmentPicker id="reply-attachment" accent="blue" file={replyFile} onChange={setReplyFile} disabled={sending} /></div>}
                        </div>
                    </div>
                </div>
            )}

            {/* Compose: header and Send button stay put, only the form scrolls. */}
            {sendOpen && massResult && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 sm:p-4" onClick={close}>
                    <div role="dialog" aria-modal="true" aria-label="Send result" className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl" onClick={e => e.stopPropagation()}>
                        <div className="flex shrink-0 items-start justify-between gap-3 border-b p-4 sm:p-5">
                            <div>
                                <h3 className="text-xl font-bold text-slate-900">{massResult.sent > 0 ? `Sent to ${massResult.sent} ${massResult.sent === 1 ? "person" : "people"}` : "Message not sent"}</h3>
                                <p className="mt-0.5 text-sm text-slate-600">{massResult.skipped.length} {massResult.skipped.length === 1 ? "person did" : "people did"} not get it. The reason is next to each name.</p>
                            </div>
                            <button onClick={close} aria-label="Close" className="flex h-10 w-10 shrink-0 items-center justify-center"><X className="text-slate-400" /></button>
                        </div>
                        <ul className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto px-4 sm:px-5">
                            {massResult.skipped.map(f => (
                                <li key={f.id} className="py-3">
                                    <p className="text-sm font-semibold text-slate-800">{f.person?.name ?? "Unknown person"}{f.person && <span className="font-normal text-slate-500"> · {f.person.className ? `${f.person.className}${f.person.section ? ` ${f.person.section}` : ""}` : f.person.role}</span>}</p>
                                    <p className="mt-0.5 text-sm text-slate-600">{f.reason}</p>
                                </li>
                            ))}
                        </ul>
                        <div className="shrink-0 border-t bg-white p-4 sm:p-5">
                            <button onClick={close} className="w-full rounded-xl bg-blue-600 py-3 text-sm font-bold text-white">Done</button>
                        </div>
                    </div>
                </div>
            )}
            {sendOpen && !massResult && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 sm:p-4" onClick={close}>
                    <div role="dialog" aria-modal="true" aria-label={massMessaging ? "New message" : "Send a message"} className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl" onClick={e => e.stopPropagation()}>
                        <div className="flex shrink-0 items-center justify-between border-b p-4 sm:p-5">
                            <div>
                                <h3 className="text-xl font-bold text-slate-900">{massMessaging ? "New message" : "Send a message"}</h3>
                                {massMessaging && <p className="mt-0.5 text-xs text-slate-500">Each person gets their own copy, not a group chat.</p>}
                            </div>
                            <button onClick={close} aria-label="Close"><X className="text-slate-400" /></button>
                        </div>
                        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
                            {massMessaging ? (
                                <>
                                    {/* Quick picks: everyone, or a whole group. */}
                                    <div>
                                        <p className={labelCls}>Quick select</p>
                                        <div className="mt-2 flex flex-wrap gap-2">
                                            <button type="button" onClick={() => togglePick(writable.map(r => r.id), !allPicked(writable.map(r => r.id)))} aria-pressed={allPicked(writable.map(r => r.id))} className={pill(allPicked(writable.map(r => r.id)))}>Everyone ({writable.length})</button>
                                            {sendGroups.map(g => {
                                                const ids = writable.filter(r => r.group === g).map(r => r.id);
                                                return <button key={g} type="button" onClick={() => togglePick(ids, !allPicked(ids))} aria-pressed={allPicked(ids)} className={pill(allPicked(ids))}>All {g} ({ids.length})</button>;
                                            })}
                                        </div>
                                    </div>
                                    {/* Narrow down, then tick people (or a whole class). */}
                                    <div className="space-y-2 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
                                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                                            {sendGroups.length > 1 && (
                                                <select aria-label="Group" value={sendGroup ?? ""} onChange={e => { setComposeGroup(e.target.value); setComposeClass(""); setComposeSection(""); setPickShown(PICK_PAGE); }} className={selectCls}>
                                                    <option value="">All groups</option>
                                                    {sendGroups.map(g => <option key={g} value={g}>{g}</option>)}
                                                </select>
                                            )}
                                            {sendClasses.length > 0 && (
                                                <select aria-label="Class" value={composeClass} onChange={e => { setComposeClass(e.target.value); setComposeSection(""); setPickShown(PICK_PAGE); }} className={selectCls}>
                                                    <option value="">All classes</option>
                                                    {sendClasses.map(c => <option key={c} value={c}>{c}</option>)}
                                                </select>
                                            )}
                                            {sendSections.length > 0 && (
                                                <select aria-label="Section" value={composeSection} onChange={e => { setComposeSection(e.target.value); setPickShown(PICK_PAGE); }} className={selectCls}>
                                                    <option value="">All sections</option>
                                                    {sendSections.map(c => <option key={c} value={c}>Section {c}</option>)}
                                                </select>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 ring-1 ring-slate-200">
                                            <Search size={16} className="text-slate-400" />
                                            <input value={pickSearch} onChange={e => { setPickSearch(e.target.value); setPickShown(PICK_PAGE); }} placeholder="Search people..." aria-label="Search people to add" className="w-full bg-transparent text-sm outline-none" />
                                        </div>
                                        <div className="flex items-center justify-between gap-2 text-xs">
                                            <span className="text-slate-500">{pickChoices.length} shown</span>
                                            <button type="button" disabled={pickChoices.length === 0} onClick={() => togglePick(pickChoices.map(r => r.id), !allPicked(pickChoices.map(r => r.id)))} className="font-semibold text-blue-600 hover:underline disabled:opacity-40">
                                                {allPicked(pickChoices.map(r => r.id)) ? "Untick all shown" : "Tick all shown"}
                                            </button>
                                        </div>
                                        <ul className="max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-xl bg-white ring-1 ring-slate-200">
                                            {pickChoices.slice(0, pickShown).map(r => (
                                                <li key={r.id}>
                                                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-slate-50">
                                                        <input type="checkbox" checked={picked.has(r.id)} onChange={e => togglePick([r.id], e.target.checked)} className="h-4 w-4 shrink-0 accent-blue-600" />
                                                        <span className="min-w-0 flex-1 truncate font-medium text-slate-800">{r.name}</span>
                                                        <span className="shrink-0 text-xs text-slate-400">{r.className ? `${r.className}${r.section ? ` ${r.section}` : ""}` : r.role}</span>
                                                    </label>
                                                </li>
                                            ))}
                                            {pickChoices.length === 0 && <li className="px-3 py-6 text-center text-sm text-slate-400">No one matches.</li>}
                                            {pickChoices.length > pickShown && <li><button type="button" onClick={() => setPickShown(n => n + PICK_PAGE)} className="w-full py-2 text-sm font-semibold text-blue-600 hover:bg-slate-50">Show more ({pickChoices.length - pickShown})</button></li>}
                                        </ul>
                                    </div>
                                    <div className="flex items-center justify-between gap-2 rounded-xl bg-blue-50 px-3 py-2 text-sm text-blue-800">
                                        <span className="inline-flex items-center gap-1.5 font-semibold"><Check size={16} /> {picked.size} {picked.size === 1 ? "person" : "people"} selected</span>
                                        {picked.size > 0 && <button type="button" onClick={() => setPicked(new Set())} className="text-xs font-semibold hover:underline">Clear</button>}
                                    </div>
                                </>
                            ) : (
                                <>
                                    {sendGroup && (
                                        <label className={labelCls}>Send to
                                            <select value={sendGroup} onChange={e => { setComposeGroup(e.target.value); setComposeClass(""); setComposeSection(""); setComposeTo(""); }} className={fieldCls}>
                                                {sendGroups.map(g => <option key={g} value={g}>{g}</option>)}
                                            </select>
                                        </label>
                                    )}
                                    {sendClasses.length > 0 && (
                                        <div className="grid grid-cols-2 gap-3">
                                            <label className={labelCls}>Class
                                                <select value={composeClass} onChange={e => { setComposeClass(e.target.value); setComposeSection(""); setComposeTo(""); }} className={fieldCls}>
                                                    <option value="">All classes</option>
                                                    {sendClasses.map(c => <option key={c} value={c}>{c}</option>)}
                                                </select>
                                            </label>
                                            <label className={labelCls}>Section
                                                <select value={composeSection} onChange={e => { setComposeSection(e.target.value); setComposeTo(""); }} className={fieldCls}>
                                                    <option value="">All sections</option>
                                                    {sendSections.map(c => <option key={c} value={c}>Section {c}</option>)}
                                                </select>
                                            </label>
                                        </div>
                                    )}
                                    <label className={labelCls}>{sendGroup ? "Person" : "Send message to"}
                                        <select value={composeTo} onChange={e => setComposeTo(e.target.value)} className={fieldCls}>
                                            <option value="">Choose a person</option>
                                            {sendChoices.map(r => <option key={r.id} value={r.id}>{r.name} ({r.role})</option>)}
                                        </select>
                                    </label>
                                </>
                            )}
                            <label className={labelCls}>Message
                                <textarea value={draft} onChange={e => setDraft(e.target.value)} rows={5} placeholder="Type your message here..." className={`${fieldCls} resize-none`} />
                                {draftTooLong && <span role="alert" className="mt-1 block text-sm font-medium text-red-600">This is {draft.trim().length.toLocaleString("en-IN")} characters. Shorten it to {MAX_MESSAGE_LENGTH.toLocaleString("en-IN")} or fewer.</span>}
                            </label>
                            <div>
                                <p className={labelCls}>Attachment <span className="font-normal text-slate-500">(optional, up to 10 MB)</span></p>
                                <div className="mt-1"><AttachmentPicker id="compose-attachment" accent="blue" file={draftFile} onChange={setDraftFile} disabled={sending} /></div>
                            </div>
                        </div>
                        <div className="shrink-0 border-t bg-white p-4 sm:p-5">
                            {massMessaging ? (
                                <button disabled={picked.size === 0 || (!draft.trim() && !draftFile) || draftTooLong || sending} onClick={sendMass} className="w-full rounded-xl bg-blue-600 py-3 text-sm font-bold text-white disabled:opacity-40">
                                    {uploadingMass ? "Uploading..." : massBusy ? `Sending to ${picked.size} ${picked.size === 1 ? "person" : "people"}...` : picked.size > 0 ? `Send to ${picked.size} ${picked.size === 1 ? "person" : "people"}` : "Send"}
                                </button>
                            ) : (
                                <button disabled={!composeTo || (!draft.trim() && !draftFile) || draftTooLong || sending} onClick={() => composeTo && sendOne(composeTo, draft, draftFile)} className="w-full rounded-xl bg-blue-600 py-3 text-sm font-bold text-white disabled:opacity-40">
                                    {uploading ? "Uploading..." : sending ? "Sending..." : "Send Message"}
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {detail && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-3 sm:p-4" onClick={() => setDetail(null)}>
                    <div role="dialog" aria-modal="true" aria-label="Message details" className="flex max-h-[85dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-2xl" onClick={e => e.stopPropagation()}>
                        <div className="flex shrink-0 items-center justify-between p-5 pb-0"><h3 className="font-bold">Message details</h3><button onClick={() => setDetail(null)} aria-label="Close"><X size={18} /></button></div>
                        <div className="min-h-0 flex-1 overflow-y-auto p-5">
                            <MessageAttachmentView message={detail} onDark={false} />
                            {detail.content && <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">{detail.content}</p>}
                            {!replyDisabled && <button onClick={() => { setDetail(null); setReply(""); }} className="mt-6 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white"><Reply size={16} /> Reply</button>}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
