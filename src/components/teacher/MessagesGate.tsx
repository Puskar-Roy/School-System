"use client";

import { useState } from "react";
import { AlertCircle } from "lucide-react";
import MessagesCenter from "@/components/messages/MessagesCenter";
import { readAuthUser } from "@/components/teacher/helpers";
import type { RecipientState } from "@/components/teacher/messageRecipients";

/** Neutral stand-in while the signed-in user and the recipient list load, so no other UI flashes first. */
function MessagesPlaceholder({ title }: { title: string }) {
    return (
        <div className="min-h-full bg-slate-50 px-3 py-5 sm:px-6 sm:py-8" aria-busy="true">
            <div className="mx-auto max-w-5xl">
                <h1 className="mb-6 text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">{title}</h1>
                <div className="space-y-3">
                    {[0, 1, 2].map((i) => (
                        <div key={i} className="h-[74px] animate-pulse rounded-2xl bg-white ring-1 ring-slate-200" />
                    ))}
                </div>
            </div>
        </div>
    );
}

/** Both Teacher message pages: MessagesCenter once the user id and the recipients are known. */
export default function MessagesGate({ title, backHref, state }: { title: string; backHref?: string; state: RecipientState }) {
    // Portal layouts render pages only after their auth check, so localStorage is readable here.
    const [userId] = useState(() => readAuthUser().id);

    if (!userId || state.loading) return <MessagesPlaceholder title={title} />;

    if (state.failed && state.recipients.length === 0) {
        return (
            <div className="min-h-full bg-slate-50 px-3 py-5 sm:px-6 sm:py-8">
                <div className="mx-auto max-w-5xl">
                    <h1 className="mb-6 text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">{title}</h1>
                    <div className="rounded-2xl bg-white p-12 text-center ring-1 ring-slate-200">
                        <AlertCircle size={40} className="mx-auto mb-3 text-slate-300" />
                        <p className="font-bold text-slate-800">Your contacts couldn&apos;t be loaded.</p>
                        <p className="mt-1 text-sm text-slate-500">It might be a temporary problem — try again in a moment.</p>
                        <button onClick={state.retry} className="mt-4 rounded-xl border border-slate-300 px-5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                            Try again
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <>
            {state.failed && (
                <div role="status" className="mx-3 mt-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:mx-6 sm:mt-8">
                    <span>Some students couldn&apos;t be loaded, so they are missing from this list.</span>
                    <button onClick={state.retry} className="font-semibold underline underline-offset-2">Try again</button>
                </div>
            )}
            <MessagesCenter title={title} backHref={backHref} recipients={state.recipients} readOnlyRoles={state.readOnlyRoles} massMessaging />
        </>
    );
}
