// Small pure helpers shared by the Teacher portal pages (no markup, no styling).

/** The signed-in user from localStorage. Portal layouts render pages only after their auth check, so this is safe in a lazy useState. */
export function readAuthUser(): { id: string; teacherId: string } {
    try {
        const user = JSON.parse(localStorage.getItem("authUser") || "{}");
        return { id: user.id ?? "", teacherId: user.teacher?.id ?? user.id ?? "" };
    } catch {
        return { id: "", teacherId: "" };
    }
}

/** Classes are named like "Class 7 - Section B"; this gives a short form ("7B"). */
export function shortClass(name: string) {
    const grade = name.match(/class\s+(\w+)/i)?.[1] ?? name.match(/^(\w+)/)?.[1];
    const section = name.match(/section\s+([A-Za-z])\b/i)?.[1];
    if (!grade) return name;
    return section ? (/^\d+$/.test(grade) ? `${grade}${section.toUpperCase()}` : `${grade} ${section.toUpperCase()}`) : grade;
}

/** "YYYY-MM-DD" to local midnight (new Date("YYYY-MM-DD") is UTC midnight, a day off in some hours and zones). */
export function parseDay(key: string) {
    const [y, m, d] = key.slice(0, 10).split("-").map(Number);
    return new Date(y, m - 1, d);
}

/** Day keys are "YYYY-MM-DD"; Sunday is never a school day. Noon avoids the UTC-midnight date shift for IST. */
export const isSunday = (key: string) => new Date(`${key.slice(0, 10)}T12:00:00`).getDay() === 0;

/** Natural sort, so "Class 2" comes before "Class 10". */
export const byNumber = (a: string, b: string) => a.localeCompare(b, "en-IN", { numeric: true });

// ─── Lists ─────────────────────────────────────────────────────────

export const PAGE_SIZE = 10;

/** Slice a list into pages of PAGE_SIZE; the page is clamped when the list shrinks. */
export function paginate<T>(rows: T[], page: number) {
    const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    const current = Math.min(Math.max(1, page), pageCount);
    return { pageCount, current, pageRows: rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE) };
}

/** Page numbers to show: all of them for a short list, otherwise a window with gaps. */
export function getPageItems(current: number, total: number): (number | "gap")[] {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    if (current <= 4) return [1, 2, 3, 4, 5, "gap", total];
    if (current >= total - 3) return [1, "gap", total - 4, total - 3, total - 2, total - 1, total];
    return [1, "gap", current - 1, current, current + 1, "gap", total];
}

// ─── Dates ─────────────────────────────────────────────────────────

export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
export const daysFromToday = (value: string) => Math.round((startOfDay(new Date(value)) - startOfDay(new Date())) / 86_400_000);

/** "Today", "Yesterday", or "Monday 3 November" (year added when it isn't this year). */
export function dayHeading(value: string) {
    const diff = daysFromToday(value);
    if (diff === 0) return "Today";
    if (diff === -1) return "Yesterday";
    if (diff === 1) return "Tomorrow";
    const d = new Date(value);
    return d.toLocaleDateString("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "long",
        ...(d.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}),
    });
}

/** Group an already-sorted list under day headings. */
export function groupByDay<T>(items: T[], dateOf: (item: T) => string) {
    const groups: { label: string; items: T[] }[] = [];
    for (const item of items) {
        const label = dayHeading(dateOf(item));
        const last = groups[groups.length - 1];
        if (last?.label === label) last.items.push(item);
        else groups.push({ label, items: [item] });
    }
    return groups;
}

export const clock = (value: string) => new Date(value).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });

export const shortDate = (value: string) => {
    const d = new Date(value);
    return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", ...(d.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) });
};
