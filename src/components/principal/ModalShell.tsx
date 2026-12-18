"use client";

import { useEffect, useRef, type ReactNode } from "react";

// Keyboard behaviour for the Principal portal's inline modals. The look is each modal's own markup;
// this only adds what a keyboard or screen-reader user needs: Escape closes the top-most modal, focus
// moves into it on open, Tab stays inside it, and focus returns to the button that opened it.

const open: symbol[] = [];
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function ModalShell({
    label,
    onClose,
    role = "dialog",
    className = "fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4",
    children,
}: {
    label: string;
    onClose: () => void;
    role?: "dialog" | "alertdialog";
    className?: string;
    children: ReactNode;
}) {
    const ref = useRef<HTMLDivElement>(null);
    const closeRef = useRef(onClose);
    useEffect(() => {
        closeRef.current = onClose;
    });

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const id = Symbol("modal");
        open.push(id);
        const opener = document.activeElement as HTMLElement | null;
        if (!el.contains(document.activeElement)) (el.querySelector<HTMLElement>(FOCUSABLE) ?? el).focus({ preventScroll: true });

        const onKey = (e: KeyboardEvent) => {
            if (open[open.length - 1] !== id) return;
            if (e.key === "Escape") {
                e.stopPropagation();
                closeRef.current();
                return;
            }
            if (e.key !== "Tab") return;
            const items = Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((i) => i.offsetParent !== null);
            if (items.length === 0) {
                e.preventDefault();
                el.focus();
                return;
            }
            const first = items[0];
            const last = items[items.length - 1];
            const active = document.activeElement;
            if (e.shiftKey && (active === first || active === el)) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && active === last) {
                e.preventDefault();
                first.focus();
            }
        };
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("keydown", onKey);
            open.splice(open.indexOf(id), 1);
            if (opener?.isConnected) opener.focus({ preventScroll: true });
        };
    }, []);

    return (
        <div ref={ref} role={role} aria-modal="true" aria-label={label} tabIndex={-1} className={`${className} outline-none`}>
            {children}
        </div>
    );
}
