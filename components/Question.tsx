"use client";

import { useEffect, useRef, useState } from "react";
import { getSocket } from "@/lib/socket";
import { MAX_STRIKES, type RoomView, type SubmitResult } from "@/lib/types";
import { Button } from "./ui";

export function Question({ view, emit, now }: {
  view: RoomView; emit: (ev: string, p?: unknown) => void; now: () => number;
}) {
  const [text, setText] = useState("");
  const [flash, setFlash] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const [sending, setSending] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const remaining = useRemaining(view.deadline, now);
  const total = view.settings.seconds * 1000;
  const { me, prompt } = view;
  const out = me.strikes >= MAX_STRIKES;
  const locked = !!me.answer || out;

  useEffect(() => {
    if (!locked) inputRef.current?.focus();
  }, [locked]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    getSocket().emit("answer:submit", text, (res: SubmitResult) => {
      setSending(false);
      if (!res.ok) return setFlash(res.error);
      if (res.status === "miss") {
        setShake((n) => n + 1);
        setFlash(res.strikesLeft > 0 ? `Not on the board. ${res.strikesLeft} ${res.strikesLeft === 1 ? "try" : "tries"} left.` : "Out of tries this round.");
        setText("");
      } else {
        setFlash(null);
      }
    });
  };

  if (!prompt) return null;
  const secs = Math.ceil(remaining / 1000);
  const frac = Math.max(0, Math.min(1, remaining / total));

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between text-sm font-semibold text-stone-500">
        <span>Round {view.round} of {view.totalRounds}</span>
        <span className={`font-mono text-lg tabular-nums ${secs <= 5 ? "text-red-600" : "text-ink"}`}>{secs}s</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-stone-200">
        <div
          className={`h-full rounded-full transition-[width] duration-200 ease-linear ${frac < 0.2 ? "bg-red-500" : "bg-pad"}`}
          style={{ width: `${frac * 100}%` }}
        />
      </div>

      <div className="rounded-3xl border border-stone-200 bg-white px-6 py-10 text-center shadow-sm">
        <h1 className="text-balance text-3xl font-extrabold tracking-tight md:text-4xl">{prompt.q}</h1>
        {prompt.note && <p className="mt-3 text-stone-500">{prompt.note}</p>}
        <p className="mt-4 text-sm text-stone-400">{prompt.count} answers on the board — dig deep for the rare ones.</p>
      </div>

      {me.answer ? (
        <div className="animate-pop rounded-2xl border-2 border-pad bg-green-50 p-6 text-center">
          <p className="text-sm font-semibold uppercase tracking-wider text-pad">Locked in</p>
          <p className="mt-1 text-2xl font-bold">{me.answer}</p>
          <p className="mt-2 text-sm text-stone-500">Rarity is revealed when the round ends.</p>
        </div>
      ) : out ? (
        <div className="rounded-2xl border-2 border-red-200 bg-red-50 p-6 text-center">
          <p className="text-lg font-bold text-red-700">Out of tries this round</p>
          <p className="mt-1 text-sm text-stone-500">Hang tight — the board is revealed soon.</p>
        </div>
      ) : (
        <form onSubmit={submit} key={shake} className={shake ? "animate-shake" : ""}>
          <div className="flex gap-2">
            <input
              ref={inputRef}
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={80}
              placeholder="Type your answer…"
              aria-label="Your answer"
              autoComplete="off"
              className="min-w-0 flex-1 rounded-2xl border-2 border-stone-300 bg-white px-4 py-3.5 text-xl outline-none focus:border-ink"
            />
            <Button type="submit" disabled={!text.trim() || sending || remaining <= 0} className="px-6 text-lg">Lock in</Button>
          </div>
          <div className="mt-3 flex items-center justify-between text-sm">
            <span className="text-amber-700">{flash}</span>
            <span className="flex gap-1" aria-label={`${MAX_STRIKES - me.strikes} tries left`}>
              {Array.from({ length: MAX_STRIKES }, (_, i) => (
                <span key={i} className={`h-2.5 w-2.5 rounded-full ${i < me.strikes ? "bg-red-400" : "bg-stone-300"}`} />
              ))}
            </span>
          </div>
        </form>
      )}

      {me.misses.length > 0 && (
        <p className="text-sm text-stone-400">
          Not on the board: {me.misses.map((m, i) => <span key={i} className="mr-2 line-through">{m}</span>)}
        </p>
      )}

      {view.me.isHost && (
        <div className="text-right">
          <Button variant="ghost" className="text-sm text-stone-500" onClick={() => emit("game:endRound")}>End round now</Button>
        </div>
      )}
    </div>
  );
}

function useRemaining(deadline: number | null, now: () => number) {
  const [left, setLeft] = useState(() => (deadline ? deadline - now() : 0));
  useEffect(() => {
    if (!deadline) return;
    const tick = () => setLeft(Math.max(0, deadline - now()));
    tick();
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [deadline, now]);
  return left;
}
