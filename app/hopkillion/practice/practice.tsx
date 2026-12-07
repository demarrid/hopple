"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button, LoadingBar, Select, noAutofill } from "@/components/ui";
import { api } from "@/lib/client";
import { sfx } from "@/lib/sfx";

type Question = { id: string; prompt: string; courseName: string; courseCode: string };
type Reveal = {
    typed: string;
    matched: string | null;
    points: number;
    percent: number;
    answers: { text: string; percent: number; points: number; count: number }[];
};

const SECONDS = 25;

export function Practice({ courses, initialCourse }: { courses: { id: string; name: string; code: string }[]; initialCourse: string }) {
    const [course, setCourse] = useState(initialCourse);
    const [question, setQuestion] = useState<Question | null>(null);
    const [answer, setAnswer] = useState("");
    const [reveal, setReveal] = useState<Reveal | null>(null);
    const [remaining, setRemaining] = useState(SECONDS * 1000);
    const [seen, setSeen] = useState<string[]>([]);
    const [empty, setEmpty] = useState(false);
    const [total, setTotal] = useState({ points: 0, count: 0 });
    const [miss, setMiss] = useState<string | null>(null);
    const [shake, setShake] = useState(0);
    const deadline = useRef(0);
    const lastTick = useRef(0);
    const answerRef = useRef("");
    answerRef.current = answer;
    const questionRef = useRef<Question | null>(null);
    questionRef.current = question;
    const busy = useRef(false);

    const load = useCallback(
        async (courseId: string, exclude: string[]) => {
            const params = new URLSearchParams({ course: courseId, exclude: exclude.slice(-150).join(",") });
            const r = await api<{ question: Question | null }>(`/api/hopkillion/practice?${params}`);
            setReveal(null);
            setAnswer("");
            setMiss(null);
            setShake(0);
            if (!r.question) {
                setQuestion(null);
                setEmpty(true);
                return;
            }
            setEmpty(false);
            setQuestion(r.question);
            setSeen((s) => [...s, r.question!.id]);
            deadline.current = Date.now() + SECONDS * 1000;
            setRemaining(SECONDS * 1000);
            busy.current = false;
        },
        [],
    );

    useEffect(() => {
        void load(course, []);
    }, [course, load]);

    const submit = useCallback(async (final = false) => {
        const q = questionRef.current;
        if (!q || busy.current) return;
        busy.current = true;
        const r = await api<Reveal & { retry?: boolean }>("/api/hopkillion/practice", {
            body: { questionId: q.id, answer: answerRef.current, final },
        });
        if (r.error) {
            busy.current = false;
            return;
        }
        if (r.retry) {
            sfx.wrong();
            setShake((n) => n + 1);
            setMiss(`“${r.typed}” isn’t on the list. Try another.`);
            setAnswer("");
            busy.current = false;
            return;
        }
        if (r.matched) sfx.correct(Math.min(5, 1 + Math.floor(r.points / 220)));
        else sfx.timeUp();
        setReveal(r);
        setTotal((t) => ({ points: t.points + r.points, count: t.count + 1 }));
    }, []);

    useEffect(() => {
        if (!question || reveal) return;
        const timer = setInterval(() => {
            const left = deadline.current - Date.now();
            setRemaining(Math.max(0, left));
            const secs = Math.ceil(left / 1000);
            if (secs <= 5 && secs > 0 && secs !== lastTick.current) {
                lastTick.current = secs;
                sfx.tick(1 - secs / 5);
            }
            if (left <= 0) {
                clearInterval(timer);
                void submit(true);
            }
        }, 100);
        return () => clearInterval(timer);
    }, [question, reveal, submit]);

    return (
        <div className="card stack">
            <div className="spread">
                <Select
                    value={course}
                    onChange={setCourse}
                    width={360}
                    options={[{ value: "", label: "All courses" }, ...courses.map((c) => ({ value: c.id, label: c.name, hint: c.code || undefined }))]}
                />
                <span className="depth">
                    {total.count} answered · {total.points.toLocaleString()} pts
                </span>
            </div>

            {empty && (
                <p className="muted">
                    No practice questions here yet. <Link href="/hopkillion/questions/new">Write one?</Link>
                </p>
            )}

            {!question && !empty && <LoadingBar label="Finding a prompt…" />}

            {question && (
                <div className="dive descend-in" key={question.id}>
                    <div className="spread">
                        <span className="pill">{question.courseCode || question.courseName}</span>
                        {!reveal && <span className="depth">{Math.ceil(remaining / 1000)}s</span>}
                    </div>
                    <p className="prompt">{question.prompt}</p>
                    {!reveal ? (
                        <form
                            className="stack"
                            onSubmit={(e) => {
                                e.preventDefault();
                                void submit();
                            }}
                        >
                            <input
                                key={shake}
                                className={`input answer-input ${shake ? "shake miss" : ""}`}
                                type="text"
                                autoFocus
                                {...noAutofill}
                                spellCheck={false}
                                value={answer}
                                onChange={(e) => setAnswer(e.target.value)}
                                placeholder="Your answer"
                            />
                            <div className={`timer ${remaining < SECONDS * 250 ? "low" : ""}`}>
                                <div style={{ width: `${(remaining / (SECONDS * 1000)) * 100}%` }} />
                            </div>
                            <p className="miss-hint" aria-live="polite">{miss}</p>
                            <Button type="submit" size="lg" disabled={!answer.trim()}>
                                Lock it in
                            </Button>
                        </form>
                    ) : (
                        <div className="stack" style={{ textAlign: "left" }}>
                            <div className={`result-flash ${reveal.matched ? "hit" : "miss"}`}>
                                {reveal.matched ? (
                                    <>
                                        <span className="points">+{reveal.points}</span> <strong>{reveal.matched}</strong> — {reveal.percent}% of all answers
                                    </>
                                ) : (
                                    <>
                                        <span className="points">0</span> {reveal.typed ? `“${reveal.typed}” isn't on the list.` : "Out of time."}
                                    </>
                                )}
                            </div>
                            <details>
                                <summary>All {reveal.answers.length} accepted answers</summary>
                                <div className="answer-bars">
                                    {reveal.answers.map((a) => (
                                        <div key={a.text} className={`answer-bar ${a.count ? "" : "unsaid"} ${reveal.matched === a.text ? "mine" : ""}`}>
                                            <span className="fill" style={{ width: `${a.percent}%` }} />
                                            <span>{a.text}</span>
                                            <span className="depth">{a.points}</span>
                                        </div>
                                    ))}
                                </div>
                            </details>
                            <Button size="lg" autoFocus onClick={() => load(course, seen)}>
                                Next prompt
                            </Button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
