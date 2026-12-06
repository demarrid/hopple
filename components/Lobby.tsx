"use client";

import { useState } from "react";
import { COURSES } from "@/lib/courses";
import type { RoomView } from "@/lib/types";
import { Avatar, Button } from "./ui";

export function Lobby({ view, emit }: { view: RoomView; emit: (ev: string, p?: unknown) => void }) {
  const host = view.me.isHost;
  const [copied, setCopied] = useState(false);
  const s = view.settings;

  const copy = async () => {
    await navigator.clipboard.writeText(`${location.origin}/room/${view.code}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-stone-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm text-stone-500">Invite friends with the code</p>
            <p className="font-mono text-5xl font-black tracking-[0.3em]">{view.code}</p>
          </div>
          <Button variant="outline" onClick={copy}>{copied ? "Link copied ✓" : "Copy invite link"}</Button>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          {view.players.filter((p) => p.connected).map((p) => (
            <span key={p.id} className="animate-pop inline-flex items-center gap-2 rounded-full bg-stone-100 py-1 pl-1 pr-3 text-sm font-medium">
              <Avatar name={p.name} color={p.color} size={24} /> {p.name}
            </span>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-stone-200 bg-white p-5">
        <h2 className="font-bold">Course</h2>
        {!host && <p className="text-sm text-stone-500">The host picks the course and settings.</p>}
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {COURSES.map((c) => {
            const active = c.id === s.course;
            return (
              <button
                key={c.id}
                disabled={!host}
                onClick={() => emit("room:settings", { course: c.id })}
                className={`flex items-start gap-3 rounded-xl border-2 p-3 text-left transition ${active ? "" : "border-stone-200"} ${host ? "hover:border-stone-400" : "cursor-default"} ${!active && !host ? "opacity-50" : ""}`}
                style={active ? { borderColor: c.accent, background: `${c.accent}0d` } : undefined}
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-lg font-bold text-white" style={{ background: c.accent }}>{c.glyph}</span>
                <span>
                  <span className="block font-semibold leading-tight">{c.name}</span>
                  <span className="text-sm text-stone-500">{c.blurb}</span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <Segment label="Rounds" value={s.rounds} options={[5, 8, 10]} disabled={!host} onPick={(v) => emit("room:settings", { rounds: v })} />
          <Segment label="Seconds per round" value={s.seconds} options={[20, 30, 45, 60]} disabled={!host} onPick={(v) => emit("room:settings", { seconds: v })} />
        </div>
      </div>

      {host ? (
        <Button onClick={() => emit("game:start")} className="w-full py-4 text-lg">
          Start game{view.players.filter((p) => p.connected).length === 1 ? " (solo practice)" : ""}
        </Button>
      ) : (
        <p className="text-center text-stone-500">Waiting for the host to start…</p>
      )}
    </div>
  );
}

function Segment({ label, value, options, disabled, onPick }: {
  label: string; value: number; options: number[]; disabled: boolean; onPick: (v: number) => void;
}) {
  return (
    <div>
      <p className="text-sm font-semibold text-stone-600">{label}</p>
      <div className="mt-1.5 flex rounded-xl bg-stone-100 p-1">
        {options.map((o) => (
          <button key={o} disabled={disabled} onClick={() => onPick(o)}
            className={`flex-1 rounded-lg py-1.5 text-sm font-semibold transition ${o === value ? "bg-white shadow-sm" : "text-stone-500"} ${disabled ? "cursor-default" : ""}`}>
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}
