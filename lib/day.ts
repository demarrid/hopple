/**
 * "Today", for daily games: the calendar date in Baltimore, as YYYY-MM-DD.
 * Everyone shares one puzzle per day, rolling over at midnight Eastern.
 */
export const GAME_TIME_ZONE = "America/New_York";

export function today(now: Date = new Date()): string {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: GAME_TIME_ZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).format(now);
}

export function isDay(value: unknown): value is string {
    return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
}

/** Whole days since 2026-01-01, for numbering puzzles ("Hopple #340"). */
export function dayNumber(day: string): number {
    return Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse("2026-01-01T00:00:00Z")) / 86_400_000) + 1;
}

export function addDays(day: string, delta: number): string {
    const date = new Date(`${day}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() + delta);
    return date.toISOString().slice(0, 10);
}

export function formatDay(day: string): string {
    return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
        timeZone: "UTC",
    });
}
