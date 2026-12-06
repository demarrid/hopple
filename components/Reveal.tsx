"use client";

import { RARITY_LABEL, type Rarity, type RoomView } from "@/lib/types";
import { Avatar, Button, RARITY_STYLE, RarityPill } from "./ui";

export function Reveal({ view, emit }: { view: RoomView; emit: (ev: string, p?: unknown) => void }) {
  const r = view.reveal;
  if (!r || !view.prompt) return null;
  const last = view.round >= view.totalRounds;
  const tiers = ([5, 4, 3, 2, 1] as Rarity[]).map((t) => ({ t, items: r.board.filter((b) => b.rarity === t) })).filter((x) => x.items.length);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between text-sm font-semibold text-stone-500">
        <span>Round {view.round} of {view.totalRounds} · results</span>
      </div>
      <h1 className="text-2xl font-extrabold tracking-tight md:text-3xl">{view.prompt.q}</h1>

      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
        {r.results.map((res, i) => (
          <div key={res.playerId} className="animate-pop flex items-center gap-3 border-b border-stone-100 px-4 py-3 last:border-0" style={{ animationDelay: `${i * 70}ms` }}>
            <Avatar name={res.name} color={res.color} />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{res.name}</p>
              <p className="truncate text-sm text-stone-500">{res.answer ?? <span className="italic">no answer</span>}</p>
            </div>
            {res.rarity && <RarityPill r={res.rarity} />}
            {res.solo && <span className="rounded-full bg-ink px-2 py-0.5 text-xs font-bold text-paper">SOLO +100</span>}
            <span className="w-16 text-right font-mono text-lg font-bold tabular-nums">+{res.points}</span>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-stone-200 bg-white p-5">
        <h2 className="font-bold">The full board</h2>
        <div className="mt-3 space-y-3">
          {tiers.map(({ t, items }) => (
            <div key={t}>
              <p className={`text-xs font-bold uppercase tracking-wider ${RARITY_STYLE[t].text}`}>{"●".repeat(t)} {RARITY_LABEL[t]}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {items.map((b) => (
                  <span
                    key={b.answer}
                    title={b.pickedBy.length ? `Picked by ${b.pickedBy.join(", ")}` : undefined}
                    className={`rounded-lg px-2 py-1 text-sm ${RARITY_STYLE[t].bg} ${RARITY_STYLE[t].text} ${b.pickedBy.length ? `font-bold ring-2 ${RARITY_STYLE[t].ring}` : "opacity-80"}`}
                  >
                    {b.answer}
                    {b.pickedBy.length > 0 && <span className="ml-1.5 text-xs font-medium opacity-70">← {b.pickedBy.join(", ")}</span>}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {view.me.isHost ? (
        <Button onClick={() => emit("game:next")} className="w-full py-4 text-lg">{last ? "See final results" : "Next round →"}</Button>
      ) : (
        <p className="text-center text-stone-500">Waiting for the host…</p>
      )}
    </div>
  );
}
