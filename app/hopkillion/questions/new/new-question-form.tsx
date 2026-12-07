"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button, Select, TextArea, TextField } from "@/components/ui";
import { api } from "@/lib/client";

export function NewQuestionForm({ courses }: { courses: { id: string; name: string; code: string }[] }) {
    const router = useRouter();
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
        if (!r.ok) {
            setBusy(false);
            return setError(r.error ?? "Could not save.");
        }
        router.push(`/hopkillion/questions/${r.id}`);
    }

    return (
        <form className="card stack" onSubmit={submit}>
            <Select
                label="Course"
                value={courseId}
                onChange={setCourseId}
                options={[
                    ...courses.map((c) => ({ value: c.id, label: c.name, hint: c.code || undefined })),
                    { value: "__new", label: "A course that isn't listed…" },
                ]}
            />
            {courseId === "__new" && (
                <div className="row" style={{ alignItems: "flex-start" }}>
                    <TextField
                        label="Course name"
                        value={newCourseName}
                        onChange={(e) => setNewCourseName(e.target.value)}
                        placeholder="Introduction to Psychology"
                        className="grow-2"
                    />
                    <TextField label="Code (optional)" value={newCourseCode} onChange={(e) => setNewCourseCode(e.target.value)} placeholder="AS.200.101" className="grow-1" />
                </div>
            )}
            <TextField label="Prompt" value={prompt} onChange={(e) => setPrompt(e.target.value)} maxLength={160} />
            <TextArea
                label={`Accepted answers — one per line (${count})`}
                value={answers}
                onChange={(e) => setAnswers(e.target.value)}
                placeholder={"Quicksort; quick sort\nMerge sort; mergesort\nHeapsort; heap sort\n…"}
                hint="Put other accepted spellings after semicolons on the same line. Capitalisation, punctuation and small typos are forgiven automatically."
            />
            {error && <p className="error">{error}</p>}
            <Button type="submit" size="lg" loading={busy}>
                Submit question
            </Button>
        </form>
    );
}
