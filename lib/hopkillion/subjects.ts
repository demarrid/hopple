import { eq, or, sql, type SQL } from "drizzle-orm";

import { courses, questions } from "@/lib/schema";

/**
 * The broad subjects practice is organised by. A course belongs to the
 * subject its department names; a subject's own general question bank is a
 * course with the subject's id (data/hopkillion/biology.json and so on), so
 * pickers list it as the subject rather than as a course of its own.
 */
export const SUBJECTS = [
    { id: "biology", name: "Biology" },
    { id: "mathematics", name: "Mathematics" },
    { id: "philosophy", name: "Philosophy" },
    { id: "statistics", name: "Statistics" },
    { id: "psychology", name: "Psychology" },
    { id: "physics", name: "Physics" },
    { id: "computer-science", name: "Computer Science" },
    { id: "world-history", name: "World History" },
    { id: "geography", name: "Geography" },
    { id: "literature", name: "Literature" },
    { id: "law", name: "Law" },
] as const;

export type Subject = (typeof SUBJECTS)[number];

const SUBJECT_IDS = new Set<string>(SUBJECTS.map((s) => s.id));

/** The subject a course's department puts it in, if any. */
export function subjectOf(department: string): Subject | undefined {
    const d = department.trim().toLowerCase();
    return SUBJECTS.find((s) => s.name.toLowerCase() === d);
}

/** A subject's general bank: listed as the subject, never as a separate course. */
export function isSubjectBank(courseId: string): boolean {
    return SUBJECT_IDS.has(courseId);
}

/**
 * What a practice filter value means: "subject:<id>" for a subject, any other
 * non-empty value for one course, empty for everything.
 */
export function parseScope(value: string | null | undefined): { subject: Subject } | { courseId: string } | null {
    if (!value) return null;
    if (value.startsWith("subject:")) {
        const subject = SUBJECTS.find((s) => s.id === value.slice("subject:".length));
        return subject ? { subject } : null;
    }
    return { courseId: value };
}

/** The WHERE condition for a practice filter value (see parseScope), or undefined for everything. */
export function scopeFilter(value: string | null | undefined): SQL | undefined {
    const scope = parseScope(value);
    if (!scope) return undefined;
    if ("courseId" in scope) return eq(questions.courseId, scope.courseId);
    return or(eq(courses.id, scope.subject.id), sql`lower(trim(${courses.department})) = ${scope.subject.name.toLowerCase()}`);
}

/** Where a department's subject sits in SUBJECTS; courses with none go last. */
function subjectRank(department: string): number {
    const subject = subjectOf(department);
    return subject ? SUBJECTS.indexOf(subject) : SUBJECTS.length;
}

export type PickerCourse = { id: string; name: string; code: string; department: string; questionCount?: number };

/** What a subject-or-course picker shows: the subjects up front, single courses tucked away. Plain data, so it can go to the client. */
export type ScopeChoices = {
    subjects: { id: string; name: string; count: number }[];
    courses: { value: string; label: string; hint?: string }[];
    /** Course id → the id of the subject it sits under. */
    courseSubject: Record<string, string>;
};

export function scopeChoices(list: PickerCourse[]): ScopeChoices {
    const count = (s: Subject) =>
        list.filter((c) => c.id === s.id || subjectOf(c.department)?.id === s.id).reduce((n, c) => n + (c.questionCount ?? 0), 0);
    const courses = list.filter((c) => !isSubjectBank(c.id));
    return {
        subjects: SUBJECTS.map((s) => ({ id: s.id, name: s.name, count: count(s) })),
        courses: courses
            .sort((a, b) => subjectRank(a.department) - subjectRank(b.department) || a.name.localeCompare(b.name))
            .map((c) => ({ value: c.id, label: c.name, hint: c.code || subjectOf(c.department)?.name || undefined })),
        courseSubject: Object.fromEntries(courses.flatMap((c) => (subjectOf(c.department) ? [[c.id, subjectOf(c.department)!.id]] : []))),
    };
}
