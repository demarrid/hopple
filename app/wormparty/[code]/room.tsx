"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { api } from "@/lib/client";
import type { RoomView } from "@/lib/wormparty/engine";

type View = RoomView & { suggestedName?: string | null; error?: string | null };

const BONUS = "abcdefghijlmnopqrstuv".split("");
const NAME_KEY = "wormparty:name";

export function Room({ code }: { code: string }) {
    const [view, setView] = useState<View | null>(null);
    const [missing, setMissing] = useState(false);
    const [name, setName] = useState("");
    const [word, setWord] = useState("");
    const [flash, setFlash] = useState<string | null>(null);
    const [shake, setShake] = useState(0);
    const versionRef = useRef(-1);
    const inputRef = useRef<HTMLInputElement>(null);
    const typeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const accept = useCallback((next: View) => {
        if (next.version >= versionRef.current) {
            versionRef.current = next.version;
            setView(next);
        }
    }, []);

    // Long-poll loop.
    useEffect(() => {
        let alive = true;
        const controller = new AbortController();
        (async () => {
            while (alive) {
                try {
                    const since = versionRef.current;
                    const r = await api<View>(`/api/wormparty/rooms/${code}?since=${since}`, { signal: controller.signal });
                    if (!alive) break;
                    if (r.httpStatus === 404) {
                        setMissing(true);
                        break;
                    }
                    if (r.error && r.httpStatus !== 200) await new Promise((res) => setTimeout(res, 1500));
                    else accept(r);
                } catch {
                    break;
                }
            }
        })();
        return () => {
            alive = false;
            controller.abort();
        };
    }, [code, accept]);

    useEffect(() => {
        setName(localStorage.getItem(NAME_KEY) ?? "");
    }, []);
    useEffect(() => {
        if (view?.suggestedName && !name) setName(view.suggestedName);
    }, [view?.suggestedName, name]);

    const me = view?.players.find((p) => p.id === view.you);
    const myTurn = view?.status === "playing" && view.turn?.playerId === view?.you;

    useEffect(() => {
        if (myTurn) {
            setWord("");
            inputRef.current?.focus();
        }
    }, [myTurn, view?.turn?.prompt, view?.turn?.startedAt]);

    // Leave the room when the tab closes, so lobbies don't fill with ghosts.
    useEffect(() => {
        const leave = () => {
            fetch(`/api/wormparty/rooms/${code}`, {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ type: "leave" }),
                keepalive: true,
            });
        };
        window.addEventListener("pagehide", leave);
        return () => window.removeEventListener("pagehide", leave);
    }, [code]);

    async function send(action: Record<string, unknown>) {
        const r = await api<View>(`/api/wormparty/rooms/${code}`, { body: action });
        if (r.httpStatus === 200 || r.version !== undefined) accept(r);
        return r;
    }

    async function join(event: React.FormEvent) {
        event.preventDefault();
        localStorage.setItem(NAME_KEY, name);
        await send({ type: "join", name });
    }

    function onType(text: string) {
        const clean = text.toLowerCase().replace(/[^a-z]/g, "");
        setWord(clean);
        if (typeTimer.current) clearTimeout(typeTimer.current);
        typeTimer.current = setTimeout(() => void send({ type: "type", text: clean }), 90);
    }

    async function submitWord(event: React.FormEvent) {
        event.preventDefault();
        if (!word) return;
        if (typeTimer.current) clearTimeout(typeTimer.current);
        const r = await send({ type: "submit", word });
        if (r.error) {
            setFlash(r.error);
            setShake((s) => s + 1);
        } else {
            setFlash(null);
            setWord("");
        }
    }

    if (missing) {
        return (
            <div className="narrow card center stack">
                <h2>No room called {code}</h2>
                <p className="muted">It may have ended. Rooms are cleared after a few idle hours.</p>
                <Link className="button" href="/wormparty">Back to Wormparty</Link>
            </div>
        );
    }
    if (!view) return <p className="center muted">Finding room {code}…</p>;

    const isHost = view.hostId === view.you;
    const holder = view.players.find((p) => p.id === view.turn?.playerId);
    const lastBoom = [...view.log].reverse().find((e) => e.kind === "boom");
    const recentBoom = Boolean(lastBoom && view.status === "playing" && view.now - lastBoom.at < 2500);

    return (
        <div className="stack">
            <div className="spread">
                <div className="row">
                    <Link href="/wormparty">Wormparty</Link>
                    <span className="code-badge">{code}</span>
                    <button
                        className="ghost"
                        onClick={() => navigator.clipboard?.writeText(window.location.href).then(() => setFlash("Link copied."))}
                    >
                        Copy invite link
                    </button>
                </div>
                <span className="muted">{view.players.length} in room · {view.wordsPlayed} words</span>
            </div>

            {!me && (
                <form className="card row" onSubmit={join}>
                    <label htmlFor="name" style={{ margin: 0 }}>Your name</label>
                    <input id="name" type="text" maxLength={20} value={name} onChange={(e) => setName(e.target.value)} style={{ maxWidth: 260 }} autoFocus />
                    <button disabled={!name.trim()}>{view.status === "playing" ? "Join (next game)" : "Join"}</button>
                </form>
            )}

            <div className="grid room-grid">
                <div className="card">
                    <div className="worm-stage">
                        <div className="seat-ring">
                            {view.players.map((p, i) => {
                                const angle = (i / Math.max(1, view.players.length)) * Math.PI * 2 - Math.PI / 2;
                                const x = 50 + 40 * Math.cos(angle);
                                const y = 50 + 40 * Math.sin(angle);
                                const active = view.turn?.playerId === p.id;
                                const out = view.status !== "lobby" && !p.alive;
                                return (
                                    <div key={p.id} className={`seat ${active ? "active" : ""} ${out ? "out" : ""}`} style={{ left: `${x}%`, top: `${y}%` }}>
                                        <div className="name">
                                            {p.name}
                                            {p.id === view.hostId && " ★"}
                                            {p.id === view.you && " (you)"}
                                        </div>
                                        <div className="hearts">{"♥".repeat(Math.max(0, p.lives))}{out && "💀"}</div>
                                        <div className={`typing ${active && view.turn?.rejected ? "error" : ""}`}>
                                            {active ? (view.turn?.typing || "…") : ""}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                        <div className="center-prompt">
                            {view.status === "lobby" && (
                                <div className="stack">
                                    <div className="worm" aria-hidden>🪱</div>
                                    <p className="muted">
                                        {view.players.length < 2 ? "Waiting for players — share the code." : `${view.players.length} players ready.`}
                                    </p>
                                    {isHost ? (
                                        <button className="big" onClick={() => send({ type: "start" })} disabled={!me}>
                                            {view.players.length === 1 ? "Start solo" : "Start game"}
                                        </button>
                                    ) : (
                                        <p className="muted">The host (★) starts the game.</p>
                                    )}
                                </div>
                            )}
                            {view.status === "playing" && view.turn && (
                                <div className="stack">
                                    <div className={`worm ${myTurn ? "angry" : ""}`} aria-hidden>{recentBoom ? "💥" : "🪱"}</div>
                                    <div className="syllable">{view.turn.prompt.toUpperCase()}</div>
                                    <div className="muted">{myTurn ? "Your turn!" : `${holder?.name ?? "?"}'s turn`}</div>
                                </div>
                            )}
                            {view.status === "over" && (
                                <div className="stack">
                                    <div style={{ fontSize: "3rem" }} aria-hidden>🏆</div>
                                    <h2>
                                        {view.solo
                                            ? `${view.wordsPlayed} ${view.wordsPlayed === 1 ? "word" : "words"} before the worm won`
                                            : `${view.players.find((p) => p.id === view.winnerId)?.name ?? "Nobody"} wins!`}
                                    </h2>
                                    {isHost ? (
                                        <button className="big" onClick={() => send({ type: "again" })}>Play again</button>
                                    ) : (
                                        <p className="muted">Waiting for the host to start another round.</p>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>

                    {myTurn && (
                        <form onSubmit={submitWord} className="stack" style={{ marginTop: 10 }}>
                            <input
                                key={shake}
                                ref={inputRef}
                                className={`answer-input ${shake ? "shake" : ""}`}
                                type="text"
                                autoComplete="off"
                                autoCapitalize="off"
                                spellCheck={false}
                                value={word}
                                onChange={(e) => onType(e.target.value)}
                                placeholder={`A word with “${view.turn!.prompt.toUpperCase()}”`}
                                autoFocus
                            />
                        </form>
                    )}
                    {flash && <p className="center muted" style={{ marginTop: 8 }}>{flash}</p>}

                    {me && view.status !== "lobby" && (
                        <div style={{ marginTop: 14 }}>
                            <div className="eyebrow center">Bonus letters — collect all for a life</div>
                            <div className="letters" style={{ marginTop: 6 }}>
                                {BONUS.map((ch) => (
                                    <span key={ch} className={me.letters.includes(ch) ? "have" : ""}>{ch.toUpperCase()}</span>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                <div className="stack">
                    {isHost && view.status !== "playing" && <Settings view={view} send={send} />}
                    <div className="card">
                        <h3>Feed</h3>
                        <ul className="log" style={{ listStyle: "none", padding: 0, margin: 0 }}>
                            {[...view.log].reverse().map((e, i) => (
                                <li key={i}>{describe(e, view)}</li>
                            ))}
                        </ul>
                    </div>
                </div>
            </div>
        </div>
    );
}

function nameOf(view: View, id: string | null) {
    return view.players.find((p) => p.id === id)?.name ?? "someone";
}

function describe(e: View["log"][number], view: View) {
    switch (e.kind) {
        case "word":
            return (
                <>
                    <strong>{nameOf(view, e.playerId)}</strong>: {e.word}
                    {e.bonusLife && " ❤️ +1 life"}
                </>
            );
        case "boom":
            return (
                <>
                    🪱 got <strong>{nameOf(view, e.playerId)}</strong> on {e.prompt.toUpperCase()}
                    {e.out ? " — out!" : ""}
                    {e.examples.length > 0 && <small> (try: {e.examples.join(", ")})</small>}
                </>
            );
        case "join":
            return <small>{e.name} joined</small>;
        case "leave":
            return <small>{e.name} left</small>;
        case "start":
            return <small>— new game —</small>;
        case "win":
            return <strong>{e.playerId ? `${nameOf(view, e.playerId)} wins!` : "Game over."}</strong>;
    }
}

function Settings({ view, send }: { view: View; send: (a: Record<string, unknown>) => Promise<unknown> }) {
    const s = view.settings;
    const set = (patch: Record<string, number>) => send({ type: "settings", settings: { ...s, ...patch } });
    return (
        <div className="card stack">
            <h3>Room settings</h3>
            <div className="row">
                <label style={{ margin: 0, flex: 1 }}>Starting lives</label>
                <select value={s.startLives} onChange={(e) => set({ startLives: Number(e.target.value) })} style={{ width: 90 }}>
                    {[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}
                </select>
            </div>
            <div className="row">
                <label style={{ margin: 0, flex: 1 }}>Max lives</label>
                <select value={s.maxLives} onChange={(e) => set({ maxLives: Number(e.target.value) })} style={{ width: 90 }}>
                    {[1, 2, 3, 4, 5, 6].map((n) => <option key={n}>{n}</option>)}
                </select>
            </div>
            <div className="row">
                <label style={{ margin: 0, flex: 1 }}>Worm speed</label>
                <select
                    value={`${s.fuseMin}-${s.fuseMax}`}
                    onChange={(e) => {
                        const [fuseMin, fuseMax] = e.target.value.split("-").map(Number);
                        void set({ fuseMin: fuseMin!, fuseMax: fuseMax! });
                    }}
                    style={{ width: 140 }}
                >
                    <option value="20-40">Lazy</option>
                    <option value="12-28">Normal</option>
                    <option value="7-16">Hungry</option>
                    {!["20-40", "12-28", "7-16"].includes(`${s.fuseMin}-${s.fuseMax}`) && <option value={`${s.fuseMin}-${s.fuseMax}`}>Custom</option>}
                </select>
            </div>
        </div>
    );
}
