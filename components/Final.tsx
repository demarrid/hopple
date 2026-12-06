"use client";

import type { RoomView } from "@/lib/types";
import { Avatar, Button, RarityPill } from "./ui";

export function Final({ view, emit }: { view: RoomView; emit: (ev: string, p?: unknown) => void }) {
  const ranked = [...view.players].sort((a, b) => b.score - a.score);
  const podium = [ranked[1], ranked[0], ranked[2]];
  const heights = ["h-24", "h-36", "h-16"];
  const finds = [...view.bestFinds].sort((a, b) => b.rarity - a.rarity);

  return (
    <div className="space-y-6">
      <h1 className="text-center text-3xl font-extrabold tracking-tight">Final standings</h1>
      <div className="flex items-end justify-center gap-3">
        {podium.map((p, i) =>
          p ? (
            <div key={p.id} className="animate-pop flex w-28 flex-col items-center" style={{ animationDelay: `${[200, 0, 400][i]}ms` }}>
              <Avatar name={p.name} color={p.color} size={i === 1 ? 56 : 44} />
              <p className="mt-1 max-w-full truncate font-semibold">{p.name}</p>
              <p className="font-mono text-sm text-stone-500">{p.score}</p>
              <div className={`mt-2 flex w-full items-start justify-center rounded-t-xl pt-2 text-2xl font-black text-white ${heights[i]}`} style={{ background: p.color }}>
                {[2, 1, 3][i]}
              </div>
            </div>
          ) : <div key={i} className="w-28" />,
        )}
      </div>

      {finds.length > 0 && (
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <h2 className="font-bold">Best finds</h2>
          <ul className="mt-3 space-y-2.5">
            {finds.map((f) => (
              <li key={f.name} className="flex items-center gap-3">
                <Avatar name={f.name} color={f.color} size={28} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{f.answer}</p>
                  <p className="truncate text-xs text-stone-500">{f.name} · {f.prompt}</p>
                </div>
                <RarityPill r={f.rarity} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {view.me.isHost ? (
        <Button onClick={() => emit("game:lobby")} className="w-full py-4 text-lg">Back to lobby</Button>
      ) : (
        <p className="text-center text-stone-500">The host can start another game.</p>
      )}
    </div>
  );
}
