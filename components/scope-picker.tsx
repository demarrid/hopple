"use client";

import type { ReactNode } from "react";

import { Select } from "@/components/ui";
import type { ScopeChoices } from "@/lib/hopkillion/subjects";

/**
 * Pick what Hopkillion questions come from. Subjects are the main choice, laid
 * out as buttons; a single course is there too, but quietly, in a small
 * dropdown underneath. `value` is "" (everything), "subject:<id>" or a course id.
 */
export function ScopePicker({
    value,
    choices,
    onChange,
    children,
}: {
    value: string;
    choices: ScopeChoices;
    onChange: (value: string) => void;
    /** Shown on the left of the quiet row under the subjects (a score, sort links). */
    children?: ReactNode;
}) {
    const course = value && !value.startsWith("subject:") ? value : "";
    const parent = course ? choices.courseSubject[course] : undefined;
    const chip = (v: string, label: string, count?: number, extra = "") => (
        <button
            key={v || "all"}
            type="button"
            aria-pressed={value === v}
            className={`chip ${value === v ? "on" : ""} ${extra}`}
            onClick={() => onChange(v)}
        >
            {label}
            {count !== undefined && <small>{count}</small>}
        </button>
    );

    return (
        <div className="scope-picker">
            <div className="subject-chips" role="group" aria-label="Subject">
                {chip("", "All")}
                {choices.subjects.map((s) => chip(`subject:${s.id}`, s.name, s.count, parent === s.id ? "parent" : ""))}
            </div>
            <div className="spread scope-quiet">
                <div className="row">{children}</div>
                {choices.courses.length > 0 && (
                    <div className="course-pick">
                        <Select value={course} onChange={onChange} label="Or one course" width="100%" placeholder="Any course" options={choices.courses} />
                    </div>
                )}
            </div>
        </div>
    );
}
