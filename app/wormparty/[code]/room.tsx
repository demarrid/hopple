"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { BlueJay } from "@/components/blue-jay";
import { PixelWorm } from "@/components/pixel-worm";
import { api } from "@/lib/client";
import { sfx } from "@/lib/sfx";
import type { RoomView } from "@/lib/wormparty/engine";
import { Button, ButtonLink, LoadingBar, LoadingOverlay, Select, TextField, noAutofill } from "@/components/ui";

type View = RoomView & { suggestedName?: string | null; error?: string | null };

const BONUS = "abcdefghijlmnopqrstuv".split("");
const NAME_KEY = "wormparty:name";

export function Room({ code }: { code: string }) {
    const [view, setView] = useState<View | null>(null);
    const [missing, setMissing] = useState(false);
    const [name, setName] = useState("");
    const [word, setWord] = useState("");
    const [flash, setFlash] = useState<{ id: number; text: string } | null>(null);
    const [copied, setCopied] = useState(false);
    const [shake, setShake] = useState(0);
    const [starting, setStarting] = useState(false);
    const versionRef = useRef(-1);
    const inputRef = useRef<HTMLInputElement>(null);
    const typeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    /** Server clock minus ours, so the worm's age is measured on the server's clock. */
    const skew = useRef(0);
    const viewRef = useRef<View | null>(null);
    const [, setFrame] = useState(0);

    const accept = useCallback((next: View) => {
        if (next.version >= versionRef.current) {
            versionRef.current = next.version;
            skew.current = next.now - Date.now();
            viewRef.current = next;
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

    // Sounds for what just happened: words, rejections, the worm striking, the end.
    const heard = useRef<{ logAt: number; rejectedAt: number; status: string } | null>(null);
    useEffect(() => {
        if (!view) return;
        const lastAt = view.log.at(-1)?.at ?? 0;
        const rejectedAt = view.turn?.rejected?.at ?? 0;
        const prev = heard.current;
        heard.current = { logAt: Math.max(prev?.logAt ?? 0, lastAt), rejectedAt: Math.max(prev?.rejectedAt ?? 0, rejectedAt), status: view.status };
        if (!prev) return; // first load: don't replay history
        for (const e of view.log) {
            if (e.at <= prev.logAt) continue;
            if (e.kind === "word") e.bonusLife ? sfx.bonus() : sfx.pop();
            else if (e.kind === "boom") e.out ? (sfx.burrow(), setTimeout(() => sfx.eliminated(), 700)) : sfx.burrow();
            else if (e.kind === "win") sfx.win();
            else if (e.kind === "start") sfx.reveal();
        }
        if (rejectedAt > prev.rejectedAt) sfx.wrong();
    }, [view]);
    useEffect(() => {
        if (myTurn) sfx.yourTurn();
    }, [myTurn, view?.turn?.startedAt]);

    // The bomb clock: ticks while a worm is out, faster the longer it has been burrowing.
    useEffect(() => {
        if (view?.status !== "playing") return;
        let tock = false;
        let timer: ReturnType<typeof setTimeout>;
        const loop = () => {
            const v = viewRef.current;
            const age = v ? wormAge(v, Date.now() + skew.current) : null;
            if (age !== null) {
                tock = !tock;
                sfx.fuseTick(tock, age);
            }
            timer = setTimeout(loop, age === null ? 200 : 900 - age * 620);
        };
        loop();
        // Redraw a few times a second so the worm fades smoothly.
        const frames = setInterval(() => setFrame((f) => f + 1), 150);
        return () => {
            clearTimeout(timer);
            clearInterval(frames);
        };
    }, [view?.status]);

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
        return () => {
            window.removeEventListener("pagehide", leave);
            // Navigating away inside the site unmounts the room without a pagehide.
            leave();
        };
    }, [code]);

    const stageRef = useRef<HTMLDivElement>(null);
    const [stageSize, setStageSize] = useState({ w: 600, h: 360 });
    useEffect(() => {
        const el = stageRef.current;
        if (!el) return;
        const ro = new ResizeObserver(() => setStageSize({ w: el.clientWidth, h: el.clientHeight }));
        ro.observe(el);
        return () => ro.disconnect();
    }, [view !== null]);

    async function send(action: Record<string, unknown>) {
        const r = await api<View>(`/api/wormparty/rooms/${code}`, { body: action });
        if (r.httpStatus === 200 || r.version !== undefined) accept(r);
        return r;
    }

    /** Start (or restart) the game behind a dimmed screen, so a slow server reads as loading, not a dead button. */
    async function start(type: "start" | "again") {
        setStarting(true);
        try {
            const r = await send({ type });
            if (r.error) setFlash({ id: Date.now(), text: r.error });
        } finally {
            setStarting(false);
        }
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
        // Each send is a database write, so let a burst of keys settle first.
        typeTimer.current = setTimeout(() => void send({ type: "type", text: clean }), 150);
    }

    async function submitWord(event: React.FormEvent) {
        event.preventDefault();
        if (!word) return;
        if (typeTimer.current) clearTimeout(typeTimer.current);
        const r = await send({ type: "submit", word });
        if (r.error) {
            setFlash({ id: Date.now(), text: r.error });
            setShake((s) => s + 1);
        } else {
            setFlash(null);
            setWord("");
        }
    }

    // Messages pop up over the input for a moment, then go.
    useEffect(() => {
        if (!flash) return;
        const t = setTimeout(() => setFlash(null), 2600);
        return () => clearTimeout(t);
    }, [flash]);

    function copyInvite() {
        navigator.clipboard?.writeText(window.location.href).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1600);
        });
    }

    if (missing) {
        return (
            <div className="narrow card center stack">
                <h2>No room called {code}</h2>
                <p className="muted">It may have ended. Rooms are cleared after a few idle hours.</p>
                <ButtonLink href="/wormparty">Back to Wormparty</ButtonLink>
            </div>
        );
    }
    if (!view) return <LoadingBar label={`Finding room ${code}…`} />;

    const isHost = view.hostId === view.you;
    const holder = view.players.find((p) => p.id === view.turn?.playerId);
    const lastBoom = [...view.log].reverse().find((e) => e.kind === "boom");
    const recentBoom = Boolean(lastBoom && view.status === "playing" && Date.now() + skew.current - lastBoom.at < BOOM_SHOW_MS);
    const age = wormAge(view, Date.now() + skew.current);
    const seatIndex = view.players.findIndex((p) => p.id === view.turn?.playerId);
    const prompt = view.turn?.prompt ?? "";
    // Each player's last word, shown under them between turns.
    const lastWord = new Map<string, string>();
    for (const e of view.log) if (e.kind === "word" && e.playerId) lastWord.set(e.playerId, e.word);

    let status: React.ReactNode = null;
    if (view.status === "playing") status = myTurn ? null : <>{holder?.name ?? "Someone"} is up…</>;
    else if (view.status === "lobby") status = isHost ? "You're the host: change the settings, then start." : "Waiting for the host (★) to start.";

    return (
        <div className="wp-room">
            {starting && <LoadingOverlay label="Starting the game…" />}
            <section className="wp-game">
                <header className="wp-topbar">
                    <div className="row">
                        <Link href="/wormparty" className="wp-back">
                            ← Wormparty
                        </Link>
                        <span className="code-badge">{code}</span>
                        <Button variant="ghost" size="sm" onClick={copyInvite}>
                            {copied ? "Copied!" : "Copy invite link"}
                        </Button>
                    </div>
                    <span className="muted">
                        {view.players.length} in room · {view.wordsPlayed} words
                    </span>
                </header>

                <div className="worm-stage" ref={stageRef}>
                    {view.status === "playing" && seatIndex >= 0 && <TurnArrow index={seatIndex} count={view.players.length} stage={stageSize} />}
                    <div className="seat-ring">
                        {view.players.map((p, i) => {
                            const angle = (i / Math.max(1, view.players.length)) * Math.PI * 2 - Math.PI / 2;
                            const x = 50 + RING_X * 100 * Math.cos(angle);
                            const y = 50 + RING_Y * 100 * Math.sin(angle);
                            const active = view.turn?.playerId === p.id;
                            const out = view.status !== "lobby" && !p.alive;
                            // Your own letters come straight from the input box, not the server's echo of them.
                            const mine = active && myTurn && p.id === view.you;
                            const said = mine ? word : active ? (view.turn?.typing ?? "") : (lastWord.get(p.id) ?? "");
                            const rejected = active && !!view.turn?.rejected && (!mine || view.turn.rejected.word === word);
                            return (
                                <div key={p.id} className={`seat ${active ? "active" : ""} ${out ? "out" : ""}`} style={{ left: `${x}%`, top: `${y}%` }}>
                                    <div className="avatar" style={{ "--hue": hueFor(p.name) } as React.CSSProperties} aria-hidden>
                                        {p.name.slice(0, 1).toUpperCase()}
                                    </div>
                                    <div className="name">
                                        {p.name}
                                        {p.id === view.hostId && " ★"}
                                        {p.id === view.you && " (you)"}
                                    </div>
                                    <div className="hearts">
                                        {view.status === "lobby" ? "" : "♥".repeat(Math.max(0, p.lives))}
                                        {out && "💀"}
                                    </div>
                                    <div className={`typing ${active ? "" : "last"} ${rejected ? "error" : ""}`}>
                                        <Highlighted text={said} part={active || view.status === "playing" ? prompt : ""} />
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                    <div className="center-prompt">
                        {view.status === "lobby" && (
                            <div className="stack">
                                <div className="worm" aria-hidden>
                                    <PixelWorm size={72} />
                                </div>
                                <p className="muted">{view.players.length < 2 ? "Waiting for players — share the code." : `${view.players.length} players ready.`}</p>
                                {isHost && (
                                    <Button size="lg" onClick={() => start("start")} disabled={!me || starting}>
                                        {view.players.length === 1 ? "Start solo" : "Start game"}
                                    </Button>
                                )}
                            </div>
                        )}
                        {view.status === "playing" && view.turn && (
                            <div className="wp-pit">
                                <div className="wp-burrow">
                                    <div className="wp-burrow-in">
                                        <div
                                            key={recentBoom ? lastBoom?.at : "out"}
                                            className={`worm ${recentBoom ? "gone" : ""}`}
                                            aria-hidden
                                            style={recentBoom ? undefined : { opacity: age === null ? 1 : 1 - 0.82 * age }}
                                        >
                                            <PixelWorm size={60} />
                                        </div>
                                        <div className="syllable">{view.turn.prompt.toUpperCase()}</div>
                                    </div>
                                </div>
                                {/* The worm escapes: a jay swoops for it just as it burrows, and pulls up empty-beaked. */}
                                {recentBoom && (
                                    <div className="jay-swoop" key={lastBoom?.at} aria-hidden>
                                        <BlueJay />
                                    </div>
                                )}
                            </div>
                        )}
                        {view.status === "over" && (
                            <div className="stack">
                                {view.solo ? (
                                    // The last escape, played once: the worm dives and the jay comes up empty.
                                    <div className="wp-pit wp-escape" aria-hidden>
                                        <div className="worm gone">
                                            <PixelWorm size={64} />
                                        </div>
                                        <div className="jay-swoop">
                                            <BlueJay />
                                        </div>
                                    </div>
                                ) : (
                                    <div style={{ fontSize: "3rem" }} aria-hidden>
                                        🏆
                                    </div>
                                )}
                                <h2>
                                    {view.solo
                                        ? `${view.wordsPlayed} ${view.wordsPlayed === 1 ? "word" : "words"} before the worm escaped`
                                        : `${view.players.find((p) => p.id === view.winnerId)?.name ?? "Nobody"} wins!`}
                                </h2>
                                {isHost ? (
                                    <Button size="lg" onClick={() => start("again")} disabled={starting}>
                                        Play again
                                    </Button>
                                ) : (
                                    <p className="muted">Waiting for the host to start another round.</p>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                {/* Fixed height: the input, messages and letters come and go without moving anything. */}
                <footer className="wp-bottom">
                    {flash && (
                        <p key={flash.id} className="wp-flash" role="status">
                            {flash.text}
                        </p>
                    )}
                    {!me ? (
                        <form className="wp-entry" onSubmit={join}>
                            <TextField id="player-name" aria-label="Your name" placeholder="Your name" maxLength={20} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
                            <Button type="submit" disabled={!name.trim()}>
                                {view.status === "playing" ? "Join next game" : "Join"}
                            </Button>
                        </form>
                    ) : myTurn ? (
                        <form className="wp-entry" onSubmit={submitWord}>
                            <input
                                key={shake}
                                ref={inputRef}
                                className={`input answer-input ${shake ? "shake miss" : ""}`}
                                type="text"
                                {...noAutofill}
                                autoCapitalize="off"
                                spellCheck={false}
                                value={word}
                                onChange={(e) => onType(e.target.value)}
                                placeholder={`A word with “${view.turn!.prompt.toUpperCase()}”`}
                                autoFocus
                            />
                        </form>
                    ) : (
                        <p className="wp-status">{status}</p>
                    )}
                    <div className={`letters ${me && view.status !== "lobby" ? "" : "hidden"}`} aria-label="Bonus letters: collect all for a life">
                        {BONUS.map((ch) => (
                            <span key={ch} className={me?.letters.includes(ch) ? "have" : ""}>
                                {ch.toUpperCase()}
                            </span>
                        ))}
                    </div>
                </footer>
            </section>

            <aside className="wp-side">
                {isHost && view.status !== "playing" && <Settings view={view} send={send} />}
                <div className="card wp-feed">
                    <h3>Feed</h3>
                    <ul className="log">
                        {[...view.log].reverse().map((e, i) => (
                            <li key={i}>{describe(e, view)}</li>
                        ))}
                    </ul>
                </div>
            </aside>
        </div>
    );
}

/** `text` with the first `part` in it picked out, the way the syllable shows inside a word. */
function Highlighted({ text, part }: { text: string; part: string }) {
    const at = part ? text.toLowerCase().indexOf(part.toLowerCase()) : -1;
    if (at < 0) return <>{text}</>;
    return (
        <>
            {text.slice(0, at)}
            <mark>{text.slice(at, at + part.length)}</mark>
            {text.slice(at + part.length)}
        </>
    );
}

const HUES = ["#4de3ff", "#ff5d8f", "#ffd34d", "#5cf29a", "#ffa64d", "#b48cff", "#7fb2ff"];

/** A steady colour per name, so a player keeps theirs from game to game. */
function hueFor(name: string) {
    let h = 0;
    for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return HUES[h % HUES.length];
}

const BOOM_SHOW_MS = 1_800;

/** Seats sit on an ellipse this far from the middle, as a share of the stage's width and height. */
const RING_X = 0.38;
const RING_Y = 0.32;

/**
 * How far along the current worm is, 0..1, measured against the slowest fuse the
 * room allows (so it never gives away the real one). Null while no worm is out.
 */
function wormAge(view: View, serverNow: number): number | null {
    if (view.status !== "playing" || !view.turn) return null;
    const born = view.turn.wormBornAt ?? view.turn.startedAt;
    if (serverNow < born) return null;
    return Math.min(1, (serverNow - born) / (view.settings.fuseMax * 1000));
}

/**
 * A small arrow that orbits the worm and points at whoever holds it, sitting
 * in the gap between the two. It glides round (eased) as the turn passes.
 */
function TurnArrow({ index, count, stage }: { index: number; count: number; stage: { w: number; h: number } }) {
    const a = (index / Math.max(1, count)) * Math.PI * 2 - Math.PI / 2;
    const dx = RING_X * Math.cos(a) * stage.w;
    const dy = RING_Y * Math.sin(a) * stage.h;
    const target = (Math.atan2(dy, dx) * 180) / Math.PI;
    const angle = useRef<number | null>(null);
    // Always turn the short way round, keeping a running angle so it never spins back through 360.
    if (angle.current === null) angle.current = target;
    else angle.current += ((((target - angle.current) % 360) + 540) % 360) - 180;
    // Halfway out: clear of the worm and the letters, short of the player's name.
    const radius = Math.max(70, Math.min(130, Math.hypot(dx, dy) * 0.55));
    return (
        <div className="turn-arrow" style={{ transform: `rotate(${angle.current}deg)` }} aria-hidden>
            <span style={{ transform: `translateX(${radius}px)` }} />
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
                    <PixelWorm size={20} /> got <strong>{nameOf(view, e.playerId)}</strong> on {e.prompt.toUpperCase()}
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

const SPEEDS = [
    { value: "15-30", label: "Lazy", hint: "15–30s" },
    { value: "10-20", label: "Normal", hint: "10–20s" },
    { value: "6-12", label: "Hungry", hint: "6–12s" },
];

/** Every setting's dropdown is the same width so the column lines up. */
const SETTING_WIDTH = 160;

function Settings({ view, send }: { view: View; send: (a: Record<string, unknown>) => Promise<unknown> }) {
    const s = view.settings;
    const set = (patch: Record<string, number>) => send({ type: "settings", settings: { ...s, ...patch } });
    return (
        <div className="card stack">
            <h3>Room settings</h3>
            <div className="row setting">
                <span>Starting lives</span>
                <Select value={s.startLives} onChange={(v) => set({ startLives: v })} width={SETTING_WIDTH} options={[1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }))} />
            </div>
            <div className="row setting">
                <span>Max lives</span>
                <Select value={s.maxLives} onChange={(v) => set({ maxLives: v })} width={SETTING_WIDTH} options={[1, 2, 3, 4, 5, 6].map((n) => ({ value: n, label: String(n) }))} />
            </div>
            <div className="row setting">
                <span>Worm speed</span>
                <Select
                    value={`${s.fuseMin}-${s.fuseMax}`}
                    onChange={(v) => {
                        const [fuseMin, fuseMax] = v.split("-").map(Number);
                        void set({ fuseMin: fuseMin!, fuseMax: fuseMax! });
                    }}
                    width={SETTING_WIDTH}
                    options={[
                        ...SPEEDS,
                        ...(SPEEDS.some((o) => o.value === `${s.fuseMin}-${s.fuseMax}`) ? [] : [{ value: `${s.fuseMin}-${s.fuseMax}`, label: "Custom" }]),
                    ]}
                />
            </div>
        </div>
    );
}
