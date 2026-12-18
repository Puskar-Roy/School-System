/** Today's date as "YYYY-MM-DD" in the user's local time zone (for <input type="date"> defaults). */
export function todayLocal(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}


/** A date and time for people: "12 Dec 2026, 10:00 am". */
export function dateTimeText(value: string | Date): string {
    const d = new Date(value);
    return `${d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}, ${d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true })}`;
}

/** A Date as "YYYY-MM-DDTHH:mm" in local time, the format <input type="datetime-local"> uses. */
export function toLocalInput(value: string | Date): string {
    const d = new Date(value);
    const p = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
