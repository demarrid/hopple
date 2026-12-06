"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { getSocket } from "@/lib/socket";
import { courseById } from "@/lib/courses";
import type { RoomView } from "@/lib/types";
import { Avatar, Button, Logo } from "./ui";
import { Lobby } from "./Lobby";
import { Question } from "./Question";
import { Reveal } from "./Reveal";
import { Final } from "./Final";

type JoinAck = { ok: true; token: string } | { ok: false; error: string };

export default function RoomClient({ code }: { code: string }) {
  const [name, setName] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [view, setView] = useState<RoomView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [online, setOnline] = useState(true);
  const offset = useRef(0);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate from localStorage after mount
    setName(localStorage.getItem("hopple:name") || "");
  }, []);

  useEffect(() => {
    if (!name) return;
    const socket = getSocket();
    const join = () => {
      socket.emit(
        "room:join",
        { code, name, token: sessionStorage.getItem(`hopple:token:${code}`) ?? undefined },
        (res: JoinAck) => {
          if (res.ok) {
            sessionStorage.setItem(`hopple:token:${code}`, res.token);
            setError(null);
          } else setError(res.error);
        },
      );
    };
    const onState = (v: RoomView) => {
      offset.current = v.serverNow - Date.now();
      setView(v);
    };
    const onConnect = () => {
      setOnline(true);
      join();
    };
    const onDisconnect = () => setOnline(false);
    socket.on("room:state", onState);
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    if (socket.connected) join();
    return () => {
      socket.off("room:state", onState);
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
    };
  }, [code, name]);

  const emit = useCallback((ev: string, payload?: unknown) => getSocket().emit(ev, payload), []);
  const now = useCallback(() => Date.now() + offset.current, []);

  if (name === null) return null;

  if (!name) {
    return (
      <Centered>
        <form
          className="w-full max-w-sm rounded-2xl border border-stone-200 bg-white p-6 shadow-sm"
          onSubmit={(e) => {
            e.preventDefault();
            const n = draft.trim();
            if (!n) return;
            localStorage.setItem("hopple:name", n);
            setName(n);
          }}
        >
          <h1 className="text-xl font-bold">Joining room <span className="font-mono tracking-widest">{code}</span></h1>
          <label htmlFor="n" className="mt-4 block text-sm font-semibold text-stone-600">Your name</label>
          <input id="n" autoFocus maxLength={18} value={draft} onChange={(e) => setDraft(e.target.value)}
            className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2.5 text-lg outline-none focus:border-ink" />
          <Button type="submit" className="mt-4 w-full" disabled={!draft.trim()}>Join</Button>
        </form>
      </Centered>
    );
  }

  if (error) {
    return (
      <Centered>
        <div className="max-w-sm text-center">
          <p className="text-lg font-semibold">{error}</p>
          <Link href="/" className="mt-4 inline-block underline">Back home</Link>
        </div>
      </Centered>
    );
  }

  if (!view) return <Centered><p className="text-stone-500">Connecting to room {code}…</p></Centered>;

  const course = courseById(view.settings.course);

  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-stone-200 bg-paper/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3">
          <div className="flex items-center gap-4">
            <Logo small />
            <span className="hidden items-center gap-2 rounded-full px-3 py-1 text-sm font-semibold text-white sm:inline-flex" style={{ background: course.accent }}>
              {course.glyph} {course.short}
            </span>
          </div>
          <div className="flex items-center gap-3 text-sm">
            {!online && <span className="rounded-full bg-red-100 px-2 py-0.5 font-semibold text-red-700">Reconnecting…</span>}
            <span className="text-stone-500">Room</span>
            <span className="rounded-lg bg-ink px-2.5 py-1 font-mono font-bold tracking-[0.25em] text-paper">{view.code}</span>
          </div>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 gap-6 px-5 py-6 lg:grid-cols-[1fr_280px]">
        <section className="min-w-0">
          {view.phase === "lobby" && <Lobby view={view} emit={emit} />}
          {view.phase === "question" && <Question key={view.round} view={view} emit={emit} now={now} />}
          {view.phase === "reveal" && <Reveal view={view} emit={emit} />}
          {view.phase === "final" && <Final view={view} emit={emit} />}
        </section>
        <Scoreboard view={view} />
      </main>
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-1 items-center justify-center p-6">{children}</div>;
}

function Scoreboard({ view }: { view: RoomView }) {
  const players = [...view.players].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  const inGame = view.phase !== "lobby";
  return (
    <aside className="h-fit rounded-2xl border border-stone-200 bg-white p-4">
      <h2 className="flex items-center justify-between text-sm font-semibold uppercase tracking-wider text-stone-500">
        Players <span>{view.players.filter((p) => p.connected).length}/12</span>
      </h2>
      <ol className="mt-3 space-y-1.5">
        {players.map((p, i) => (
          <li key={p.id} className={`flex items-center gap-2.5 rounded-xl px-2 py-1.5 ${p.id === view.me.id ? "bg-stone-100" : ""} ${p.connected ? "" : "opacity-40"}`}>
            {inGame && <span className="w-4 text-right font-mono text-xs text-stone-400">{i + 1}</span>}
            <Avatar name={p.name} color={p.color} size={28} />
            <span className="min-w-0 flex-1 truncate font-medium">
              {p.name}
              {p.isHost && <span className="ml-1.5 text-xs text-stone-400">host</span>}
            </span>
            {view.phase === "question" && (
              <span className="text-xs font-semibold">
                {p.locked ? (p.strikes >= 3 ? <span className="text-red-500">out</span> : <span className="text-pad">✓ in</span>)
                  : p.strikes > 0 ? <span className="text-amber-600">{"✗".repeat(p.strikes)}</span> : <span className="text-stone-300">…</span>}
              </span>
            )}
            {inGame && <span className="font-mono text-sm font-semibold tabular-nums">{p.score}</span>}
          </li>
        ))}
      </ol>
    </aside>
  );
}
