"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { Button, Combobox, ConfirmButton, LoadingBar } from "@/components/ui";
import { api } from "@/lib/client";
import { sfx } from "@/lib/sfx";

type Guess = { name: string; rank: number; kind: string; hint?: boolean };
type Answer = { name: string; kind: string; description: string; campus: string; closest: Guess[] };
type Saved = { guesses: Guess[]; solved: boolean; gaveUp: boolean; answer: Answer | null };

const KIND_LABEL: Record<string, string> = { building: "building", place: "place", organization: "group", body: "body" };

function fold(s: string) {
    return s.normalize("NFKD").replace(/\p{M}+/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

function tone(rank: number, total: number) {
    if (rank <= Math.max(10, total * 0.025)) return "hot";
    if (rank <= Math.max(50, total * 0.12)) return "warm";
    return "cold";
}

/** 0 (far) to 1 (the answer), on a log scale so 3 vs 12 matters as much as 100 vs 400. */
function closeness(rank: number, total: number) {
    return 1 - Math.log(rank) / Math.log(total + 1);
}

function barWidth(rank: number, total: number) {
    return Math.max(4, 100 * closeness(rank, total));
}

export function HoppleGame({
    day,
    total,
    vocabulary,
    signedIn,
}: {
    day: string;
    total: number;
    vocabulary: { name: string; aliases: string[]; kind: string }[];
    signedIn: boolean;
}) {
    const storageKey = `hopple:${day}`;
    const [saved, setSaved] = useState<Saved>({ guesses: [], solved: false, gaveUp: false, answer: null });
    const [loaded, setLoaded] = useState(false);
    const [input, setInput] = useState("");
    const [latest, setLatest] = useState<string | null>(null);
    const [message, setMessage] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);
    const router = useRouter();

    useEffect(() => {
        (async () => {
            if (signedIn) {
                type State = { guesses: Guess[]; hints: Guess[]; solved: boolean; gaveUp: boolean; answer: Answer | null };
                // A game this browser played signed out goes to the account,
                // so it shows up on every device signed in to it.
                let guest: Saved | null = null;
                try {
                    const local = localStorage.getItem(storageKey);
                    if (local) guest = JSON.parse(local) as Saved;
                } catch {}
                let r: { state?: State | null; error?: string };
                if (guest && (guest.guesses?.length || guest.gaveUp)) {
                    r = await api<{ state: State }>("/api/hopple", {
                        body: {
                            action: "import",
                            day,
                            guesses: guest.guesses.filter((g) => !g.hint).map((g) => g.name),
                            hints: guest.guesses.filter((g) => g.hint).map((g) => g.name),
                            gaveUp: Boolean(guest.gaveUp),
                        },
                    });
                    if (!r.error) {
                        localStorage.removeItem(storageKey);
                        // The solvers table was drawn before this game reached the account.
                        if (r.state?.solved) router.refresh();
                    } else r = await api<{ state: State | null }>("/api/hopple");
                } else if (guest) {
                    localStorage.removeItem(storageKey);
                    r = await api<{ state: State | null }>("/api/hopple");
                } else {
                    r = await api<{ state: State | null }>("/api/hopple");
                }
                if (r.state) {
                    setSaved({
                        guesses: [...r.state.guesses, ...r.state.hints.map((h) => ({ ...h, hint: true }))],
                        solved: r.state.solved,
                        gaveUp: r.state.gaveUp,
                        answer: r.state.answer,
                    });
                }
            } else {
                try {
                    const local = localStorage.getItem(storageKey);
                    if (local) setSaved(JSON.parse(local));
                } catch {}
            }
            setLoaded(true);
        })();
    }, [signedIn, storageKey, day, router]);

    useEffect(() => {
        if (loaded && !signedIn) localStorage.setItem(storageKey, JSON.stringify(saved));
    }, [saved, loaded, signedIn, storageKey]);

    const done = saved.solved || saved.gaveUp;
    const sorted = useMemo(() => [...saved.guesses].sort((a, b) => a.rank - b.rank), [saved.guesses]);
    const guessCount = saved.guesses.filter((g) => !g.hint).length;
    const hintCount = saved.guesses.filter((g) => g.hint).length;

    const suggestions = useMemo(() => {
        const q = fold(input);
        if (q.length < 2) return [];
        const out: { name: string; kind: string; via?: string }[] = [];
        for (const v of vocabulary) {
            if (fold(v.name).includes(q)) out.push({ name: v.name, kind: v.kind });
            else {
                const alias = v.aliases.find((a) => fold(a).includes(q));
                if (alias) out.push({ name: v.name, kind: v.kind, via: alias });
            }
            if (out.length >= 8) break;
        }
        return out;
    }, [input, vocabulary]);

    async function submit(raw: string) {
        const text = raw.trim();
        if (!text || busy || done) return;
        setBusy(true);
        setMessage(null);
        const r = await api<{ result: Guess; solved: boolean; stale?: boolean }>("/api/hopple", { body: { action: "guess", guess: text, day } });
        setBusy(false);
        inputRef.current?.focus();
        if (r.error) {
            sfx.wrong();
            setMessage(r.error);
            return;
        }
        setInput("");
        setLatest(r.result.name);
        if (saved.guesses.some((g) => g.name === r.result.name)) {
            sfx.used();
            setMessage(`Already guessed ${r.result.name}.`);
            return;
        }
        if (r.solved) sfx.win();
        else sfx.guess(closeness(r.result.rank, total));
        let answer: Answer | null = null;
        if (r.solved) {
            const a = await api<{ answer: Answer }>("/api/hopple", { body: { action: "giveup", day } });
            answer = a.answer ?? null;
        }
        setSaved((s) => ({ ...s, guesses: [...s.guesses, r.result], solved: r.solved || s.solved, answer: answer ?? s.answer }));
        if (r.solved) router.refresh();
        inputRef.current?.focus();
    }

    async function hint() {
        const best = sorted.length ? sorted[0]!.rank : null;
        const r = await api<{ result: Guess }>("/api/hopple", { body: { action: "hint", best, seen: saved.guesses.map((g) => g.name), day } });
        if (r.error) {
            sfx.wrong();
            return setMessage(r.error);
        }
        sfx.reveal();
        setLatest(r.result.name);
        setSaved((s) => ({ ...s, guesses: [...s.guesses, { ...r.result, hint: true }] }));
    }

    async function giveUp() {
        const r = await api<{ answer: Answer }>("/api/hopple", { body: { action: "giveup", day } });
        if (r.answer) {
            sfx.timeUp();
            setSaved((s) => ({ ...s, gaveUp: !s.solved, answer: r.answer }));
        }
    }

    if (!loaded) return <div className="card"><LoadingBar label="Loading today's puzzle…" /></div>;

    const latestGuess = saved.guesses.find((g) => g.name === latest);

    return (
        <div className="card stack">
            {done && saved.answer ? (
                <div className={`result-flash ${saved.solved ? "hit" : "miss"}`}>
                    <div className="eyebrow">{saved.solved ? `Solved in ${guessCount} ${guessCount === 1 ? "guess" : "guesses"}${hintCount ? ` + ${hintCount} hints` : ""}` : "The answer was"}</div>
                    <h2 style={{ margin: "4px 0" }}>{saved.answer.name}</h2>
                    <p style={{ margin: 0 }}>{saved.answer.description}</p>
                    <p style={{ margin: "8px 0 0" }}>
                        <small>Closest: {saved.answer.closest.map((c) => c.name).join(" · ")}</small>
                    </p>
                    {!signedIn && (
                        <p style={{ margin: "8px 0 0" }}>
                            <small>
                                You&apos;re not signed in, so this game is only saved in this browser.{" "}
                                <Link href="/signin?next=/hopple">Sign in</Link> to keep it on your account and get on the leaderboard.
                            </small>
                        </p>
                    )}
                </div>
            ) : (
                <Combobox
                    inputRef={inputRef}
                    big
                    autoFocus
                    busy={busy}
                    placeholder="Type a Hopkins place, group or body"
                    value={input}
                    onChange={setInput}
                    onSubmit={(text) => void submit(text)}
                    error={message}
                    options={suggestions.map((s) => ({
                        value: s.name,
                        label: (
                            <>
                                {s.name}
                                {s.via && <small> · “{s.via}”</small>}
                            </>
                        ),
                        hint: KIND_LABEL[s.kind] ?? s.kind,
                    }))}
                />
            )}
            {done && message && <p className="error" style={{ margin: 0 }}>{message}</p>}

            {latestGuess && !done && (
                <GuessRow guess={latestGuess} total={total} latest />
            )}

            <div className="spread">
                <span className="depth">
                    {guessCount} {guessCount === 1 ? "guess" : "guesses"}
                    {hintCount ? ` · ${hintCount} hints` : ""}
                </span>
                {!done && (
                    <div className="row">
                        <Button variant="secondary" size="sm" onClick={hint}>
                            Hint
                        </Button>
                        <ConfirmButton size="sm" question="See the answer?" confirmLabel="Give up" cancelLabel="Keep going" onConfirm={giveUp}>
                            Give up
                        </ConfirmButton>
                    </div>
                )}
            </div>

            <div className="guess-list">
                {sorted.map((g) => (
                    <GuessRow key={g.name} guess={g} total={total} latest={g.name === latest && done} />
                ))}
            </div>
        </div>
    );
}

function GuessRow({ guess, total, latest }: { guess: Guess; total: number; latest?: boolean }) {
    return (
        <div className={`guess-row ${latest ? "latest" : ""}`}>
            <span className={`bar ${tone(guess.rank, total)}`} style={{ width: `${barWidth(guess.rank, total)}%` }} />
            <span>
                {guess.name} {guess.hint && <small>(hint)</small>}
            </span>
            <span className="rank">{guess.rank}</span>
        </div>
    );
}
