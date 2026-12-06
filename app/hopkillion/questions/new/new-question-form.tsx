"use client";

import { useState } from "react";

import { api } from "@/lib/client";

export function NewQuestionForm({ courses }: { courses: { id: string; name: string; code: string }[] }) {
    const [courseId, setCourseId] = useState(courses[0]?.id ?? "__new");
    const [newCourseName, setNewCourseName] = useState("");
    const [newCourseCode, setNewCourseCode] = useState("");
    const [prompt, setPrompt] = useState("Name a ");
    const [answers, setAnswers] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const count = answers.split("\n").filter((l) => l.trim()).length;

    async function submit(event: React.FormEvent) {
        event.preventDefault();
        setBusy(true);
        setError(null);
        const r = await api<{ ok: boolean; id: string }>("/api/hopkillion/questions", {
            body: {
                courseId: courseId === "__new" ? "" : courseId,
                newCourseName,
                newCourseCode,
                prompt,
                answers,
            },
        });
        setBusy(false);
        if (!r.ok) return setError(r.error ?? "Could not save.");
        window.location.href = `/hopkillion/questions/${r.id}`;
    }

    return (
        <form className="card stack" onSubmit={submit}>
            <div className="field">
                <label htmlFor="course">Course</label>
                <select id="course" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
                    {courses.map((c) => (
                        <option key={c.id} value={c.id}>
                            {c.name} {c.code ? `(${c.code})` : ""}
                        </option>
                    ))}
                    <option value="__new">A course that isn&apos;t listed…</option>
                </select>
            </div>
            {courseId === "__new" && (
                <div className="row" style={{ alignItems: "flex-start" }}>
                    <div style={{ flex: 2, minWidth: 200 }}>
                        <label htmlFor="cname">Course name</label>
                        <input id="cname" type="text" value={newCourseName} onChange={(e) => setNewCourseName(e.target.value)} placeholder="Introduction to Psychology" />
                    </div>
                    <div style={{ flex: 1, minWidth: 140 }}>
                        <label htmlFor="ccode">Code (optional)</label>
                        <input id="ccode" type="text" value={newCourseCode} onChange={(e) => setNewCourseCode(e.target.value)} placeholder="AS.200.101" />
                    </div>
                </div>
            )}
            <div className="field">
                <label htmlFor="prompt">Prompt</label>
                <input id="prompt" type="text" value={prompt} onChange={(e) => setPrompt(e.target.value)} maxLength={160} />
            </div>
            <div className="field">
                <label htmlFor="answers">Accepted answers — one per line ({count})</label>
                <textarea
                    id="answers"
                    value={answers}
                    onChange={(e) => setAnswers(e.target.value)}
                    placeholder={"Quicksort; quick sort\nMerge sort; mergesort\nHeapsort; heap sort\n…"}
                />
                <small>
                    Put other accepted spellings after semicolons on the same line. Capitalisation, punctuation and small
                    typos are forgiven automatically.
                </small>
            </div>
            {error && <p className="error">{error}</p>}
            <button className="big" disabled={busy}>
                {busy ? "Saving…" : "Submit question"}
            </button>
        </form>
    );
}
