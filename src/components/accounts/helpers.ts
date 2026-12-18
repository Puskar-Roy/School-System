// Pure helpers for the Accounts portal pages (no styling, no React).

/** Rupees in the Indian grouping; negative amounts get a proper minus sign. */
export const inr = (n: number) => `${n < 0 ? "−" : ""}₹${Math.abs(Math.round(n)).toLocaleString("en-IN")}`;

export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export const monthLabel = (month: number, year: number) => `${MONTH_NAMES[month - 1]} ${year}`;

export const initials = (name: string) =>
    name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase())
        .join("");

/** Parses a rupee field. Empty means 0; anything else must be a number of at least 0. */
export function parseMoney(value: string): number | null {
    if (value.trim() === "") return 0;
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? n : null;
}

/** The first ten characters of an ISO date ("2026-11-02"), or "" when there is none. */
export const dateOnly = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : "");

/** "2 November 2026" from an ISO date, read as a calendar day (no time-zone shift). */
export const longDate = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

/** The signed-in user's id and display name from localStorage. Portal layouts render pages only after their auth check. */
export function readAuthUser(): { id: string; name: string } {
    try {
        const user = JSON.parse(localStorage.getItem("authUser") || "{}");
        return { id: user.id ?? "", name: (user.name ?? user.fullName ?? "Accounts office") as string };
    } catch {
        return { id: "", name: "Accounts office" };
    }
}

/** Downloads rows as a CSV. A leading BOM lets Excel read the rupee sign and Indian names correctly. */
export function downloadCsv(rows: (string | number)[][], filename: string) {
    const escape = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const blob = new Blob(["﻿" + rows.map((r) => r.map(escape).join(",")).join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
}
