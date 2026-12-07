"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { ScoreHistogram } from "@/components/score-histogram";
import { api } from "@/lib/client";
import { sfx } from "@/lib/sfx";
import { Button, ButtonLink, LoadingBar } from "@/components/ui";

type Prompt = { position: number; prompt: string; course: string; courseCode: string; remainingMs: number };
type Result = { position: number; typed: string; matched: string | null; points: number; percent: number; late: boolean; finished: boolean };
type DiveState = { day: string; length: number; available: boolean; position: number; finished: boolean; answered: Result[]; prompt: Prompt | null; signedIn: boolean };

const SECONDS = 25;

export function DiveGame() {
    const [state, setState] = useState<DiveState | null>(null);
    const [phase, setPhase] = useState<"loading" | "intro" | "prompt" | "feedback" | "done">("loading");
    const [prompt, setPrompt] = useState<Prompt | null>(null);
    const [answer, setAnswer] = useState("");
    const [results, setResults] = useState<Result[]>([]);
    const [last, setLast] = useState<Result | null>(null);
    const [remaining, setRemaining] = useState(SECONDS * 1000);
    const [error, setError] = useState<string | null>(null);
    const [miss, setMiss] = useState<string | null>(null);
    const [shake, setShake] = useState(0);
    const deadline = useRef(0);
    const lastTick = useRef(0);
    const submitting = useRef(false);
    const answerRef = useRef("");
    answerRef.current = answer;

    useEffect(() => {
        api<DiveState>("/api/hopkillion/daily").then((s) => {
            if (s.error) return setError(s.error);
            setState(s);
            setResults(s.answered);
            if (s.finished) setPhase("done");
            else if (s.prompt) showPrompt(s.prompt);
            else setPhase("intro");
        });
    }, []);

    function showPrompt(p: Prompt) {
        setPrompt(p);
        setAnswer("");
        setMiss(null);
        setShake(0);
        if (p.position > 0) sfx.descend();
        deadline.current = Date.now() + p.remainingMs;
        setRemaining(p.remainingMs);
        submitting.current = false;
        setPhase("prompt");
    }

    async function next() {
        setError(null);
        const r = await api<{ ok: boolean; prompt: Prompt | null; skipped: Result | null }>("/api/hopkillion/daily/next", { body: {} });
        if (!r.ok) return setError(r.error ?? "Could not load the next prompt.");
        if (r.skipped) setResults((prev) => [...prev, r.skipped!]);
        if (!r.prompt) return setPhase("done");
        showPrompt(r.prompt);
    }

    /** `final` is set when the clock runs out: whatever is typed is recorded as is. */
    const submit = useCallback(async (final = false) => {
        if (submitting.current) return;
        submitting.current = true;
        const r = await api<{ ok: boolean; result?: Result; retry?: boolean; typed?: string }>("/api/hopkillion/daily/answer", {
            body: { answer: answerRef.current, final },
        });
        if (!r.ok) {
            setError(r.error ?? "Could not submit.");
            submitting.current = false;
            return;
        }
        if (r.retry || !r.result) {
            // Not on the list: shake, keep the clock running, try again.
            sfx.wrong();
            setShake((n) => n + 1);
            setMiss(`“${r.typed ?? answerRef.current}” isn’t on the list. Try another.`);
            setAnswer("");
            submitting.current = false;
            return;
        }
        const result = r.result;
        if (result.matched) sfx.correct(Math.min(5, 1 + Math.floor(result.points / 220)));
        else sfx.timeUp();
        setResults((prev) => [...prev.filter((x) => x.position !== result.position), result]);
        setLast(result);
        setPhase("feedback");
    }, []);

    useEffect(() => {
        if (phase !== "prompt") return;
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
    }, [phase, submit]);

    const [spread, setSpread] = useState<{ scores: number[]; mine: number | null } | null>(null);
    useEffect(() => {
        if (phase !== "done") return;
        api<{ scores: number[]; mine: number | null }>("/api/hopkillion/daily/distribution").then((d) => {
            if (!d.error) setSpread({ scores: d.scores, mine: d.mine });
        });
    }, [phase]);

    const total = results.reduce((s, r) => s + r.points, 0);
    const length = state?.length ?? 7;

    if (error && !state) return <p className="error">{error}</p>;
    if (phase === "loading" || !state) return <LoadingBar label="Loading today's dive…" />;

    if (!state.available) {
        return <p className="center muted">There are no questions in the pool yet. Write some!</p>;
    }

    if (!state.signedIn) {
        return (
            <div className="center stack">
                <p>The daily dive counts toward a leaderboard, so it needs your Hopkins sign-in. One code, then you stay signed in.</p>
                <ButtonLink size="lg" href="/signin?next=/hopkillion/dive">
                    Sign in to dive
                </ButtonLink>
                <p>
                    <Link href="/hopkillion/practice">Or practice without signing in →</Link>
                </p>
            </div>
        );
    }

    const pips = (
        <div className="pips" aria-label={`Prompt ${(prompt?.position ?? results.length) + 1} of ${length}`}>
            {Array.from({ length }, (_, i) => (
                <span key={i} className={`pip ${i < results.length ? "done" : ""} ${phase === "prompt" && i === prompt?.position ? "now" : ""}`} />
            ))}
        </div>
    );

    const depth = phase === "done" ? length : results.length;
    const ocean = (node: React.ReactNode) => (
        <Ocean depth={depth} length={length}>
            {node}
        </Ocean>
    );

    if (phase === "intro") {
        return ocean(
            <div className="dive stack">
                {pips}
                <p className="prompt">{results.length ? "Pick up where you left off." : "Ready to dive?"}</p>
                <p className="muted">
                    {length} prompts · {SECONDS} seconds each · one correct answer per prompt. Any correct answer scores; rarer answers
                    score more (up to 1,000). Not on the list? Keep trying until the clock runs out. Once a prompt is on screen its clock
                    runs even if you leave.
                </p>
                <div>
                    <Button size="lg" onClick={next}>
                        {results.length ? `Continue (${results.length}/${length})` : "Start today's dive"}
                    </Button>
                </div>
                {error && <p className="error">{error}</p>}
            </div>
        );
    }

    if (phase === "prompt" && prompt) {
        const fraction = remaining / (SECONDS * 1000);
        return ocean(
            <div className="dive descend-in" key={prompt.position}>
                {pips}
                <div className="spread" style={{ marginTop: 18 }}>
                    <span className="pill">{prompt.courseCode || prompt.course}</span>
                    <span className="depth">{Math.ceil(remaining / 1000)}s · {total.toLocaleString()} pts</span>
                </div>
                <div className="muted" style={{ textAlign: "left", marginTop: 6 }}>{prompt.course}</div>
                <p className="prompt">{prompt.prompt}</p>
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        void submit();
                    }}
                    className="stack"
                >
                    <input
                        key={shake}
                        className={`input answer-input ${shake ? "shake miss" : ""}`}
                        type="text"
                        autoFocus
                        autoComplete="off"
                        autoCapitalize="off"
                        spellCheck={false}
                        value={answer}
                        onChange={(e) => setAnswer(e.target.value)}
                        placeholder="Your answer"
                        maxLength={120}
                    />
                    <div className={`timer ${fraction < 0.25 ? "low" : ""}`}>
                        <div style={{ width: `${fraction * 100}%` }} />
                    </div>
                    <p className="miss-hint" aria-live="polite">{miss}</p>
                    <Button size="lg" type="submit" disabled={!answer.trim()}>
                        Lock it in
                    </Button>
                </form>
                {error && <p className="error">{error}</p>}
            </div>
        );
    }

    if (phase === "feedback" && last) {
        return ocean(
            <div className="dive stack">
                {pips}
                <div className={`result-flash ${last.matched ? "hit" : "miss"}`}>
                    {last.matched ? (
                        <>
                            <div className="points">+{last.points}</div>
                            <div>
                                <strong>{last.matched}</strong> — {last.percent === 0 ? "nobody else has said that yet" : `${last.percent}% of today's divers said it`}
                            </div>
                        </>
                    ) : (
                        <>
                            <div className="points">0</div>
                            <div>
                                {last.late
                                    ? "Out of time."
                                    : last.typed
                                      ? <>“{last.typed}” isn&apos;t on the list.</>
                                      : "No answer."}
                            </div>
                        </>
                    )}
                </div>
                <p className="depth">Running total: {total.toLocaleString()} pts · press Enter</p>
                <div>
                    {last.finished ? (
                        <Button size="lg" onClick={() => setPhase("done")} autoFocus>
                            See how you did
                        </Button>
                    ) : (
                        <Button size="lg" onClick={next} autoFocus>
                            Next prompt
                        </Button>
                    )}
                </div>
                {error && <p className="error">{error}</p>}
            </div>
        );
    }

    return ocean(
        <div className="dive stack descend-in">
            {pips}
            <p className="prompt">Dive complete.</p>
            <div className="points">{(spread?.mine ?? total).toLocaleString()} pts</div>
            {spread ? <ScoreHistogram scores={spread.scores} mine={spread.mine} /> : <LoadingBar label="Counting today's divers…" />}
            <p className="muted">
                Scores are provisional: they&apos;re recomputed from everyone&apos;s answers, so a rare answer stays rare only if it
                stays rare. Check back tonight.
            </p>
            <div className="row" style={{ justifyContent: "center" }}>
                <ButtonLink size="lg" href={`/hopkillion/results?day=${state.day}`}>
                    Answers &amp; leaderboard
                </ButtonLink>
                <ButtonLink variant="secondary" size="lg" href="/hopkillion/practice">
                    Practice more
                </ButtonLink>
            </div>
        </div>
    );
}

const BUBBLES = [
    { left: 8, size: 6, delay: 0, dur: 7 },
    { left: 18, size: 10, delay: 2.5, dur: 9 },
    { left: 31, size: 5, delay: 5, dur: 6 },
    { left: 47, size: 8, delay: 1.2, dur: 8 },
    { left: 63, size: 4, delay: 3.8, dur: 6.5 },
    { left: 76, size: 9, delay: 0.6, dur: 10 },
    { left: 88, size: 6, delay: 4.4, dur: 7.5 },
];

/** The water: darker the deeper you are, a gauge down the side, bubbles rising past. */
function Ocean({ depth, length, children }: { depth: number; length: number; children: React.ReactNode }) {
    const fraction = Math.min(1, depth / Math.max(1, length));
    const metres = depth * 120;
    return (
        <div className="ocean" style={{ "--depth": fraction } as React.CSSProperties}>
            <div className="bubbles" aria-hidden>
                {BUBBLES.map((b, i) => (
                    <span key={i} style={{ left: `${b.left}%`, width: b.size, height: b.size, animationDelay: `${b.delay}s`, animationDuration: `${b.dur}s` }} />
                ))}
            </div>
            <div className="gauge" aria-label={`Depth ${metres} metres`}>
                {Array.from({ length: length + 1 }, (_, i) => (
                    <span key={i} className="gauge-tick" style={{ top: `${(i / length) * 100}%` }} />
                ))}
                <span className="gauge-marker" style={{ top: `${fraction * 100}%` }}>
                    {metres} m
                </span>
            </div>
            <div className="ocean-inner">{children}</div>
        </div>
    );
}
