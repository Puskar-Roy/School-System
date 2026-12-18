// Pure helpers for the Student portal pages: pagination, day grouping and date wording.

export const PAGE_SIZE = 10;

export const rupees = (n: number) => `${n < 0 ? "−" : ""}₹${Math.abs(n).toLocaleString("en-IN")}`;

export function getPageItems(current: number, total: number): (number | "gap")[] {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    if (current <= 4) return [1, 2, 3, 4, 5, "gap", total];
    if (current >= total - 3) return [1, "gap", total - 4, total - 3, total - 2, total - 1, total];
    return [1, "gap", current - 1, current, current + 1, "gap", total];
}

/** Slice a list into pages of PAGE_SIZE; the page is clamped when the list shrinks. */
export function paginate<T>(rows: T[], page: number) {
    const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    const current = Math.min(Math.max(1, page), pageCount);
    return { pageCount, current, pageRows: rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE) };
}

export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
export const daysFromToday = (value: string) => Math.round((startOfDay(new Date(value)) - startOfDay(new Date())) / 86_400_000);
export const clock = (value: string) => new Date(value).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });

export function shortDate(value: string) {
    const d = new Date(value);
    return d.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        ...(d.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}),
    });
}

export function longDate(value: string) {
    return new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
}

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

/** "in 3 days", "tomorrow", "today", "2 days ago". */
export function relativeDay(value: string) {
    const diff = daysFromToday(value);
    if (diff === 0) return "today";
    if (diff === 1) return "tomorrow";
    if (diff === -1) return "yesterday";
    return diff > 0 ? `in ${diff} days` : `${-diff} days ago`;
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

export const fileName = (url: string) => {
    try {
        return decodeURIComponent(url.split("?")[0].split("/").pop() || "Attachment");
    } catch {
        return "Attachment";
    }
};
