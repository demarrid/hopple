"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { COURSES } from "@/lib/courses";
import { getSocket } from "@/lib/socket";
import { POINTS, SOLO_BONUS, type Rarity } from "@/lib/types";
import { Button, Logo, RarityPill } from "@/components/ui";

export default function Home() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate from localStorage after mount
    setName(localStorage.getItem("hopple:name") ?? "");
  }, []);

  const saveName = () => localStorage.setItem("hopple:name", name.trim());

  const create = () => {
    if (!name.trim()) return;
    saveName();
    setBusy(true);
    getSocket().emit("room:create", null, ({ code }: { code: string }) => router.push(`/room/${code}`));
  };

  const join = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || code.trim().length < 4) return;
    saveName();
    router.push(`/room/${code.trim().toUpperCase()}`);
  };

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-10">
      <header className="flex items-center justify-between">
        <Logo />
        <span className="text-sm text-stone-500">rare-answer trivia for your courses</span>
      </header>

      <section className="mt-12 grid gap-10 md:grid-cols-[1.15fr_1fr]">
        <div>
          <h1 className="text-4xl font-extrabold leading-tight tracking-tight md:text-5xl">
            Anyone can say <span className="text-stone-400 line-through decoration-4">“Ratio test”</span>.
            <br />
            Say <span className="text-pad">“Raabe’s test”</span>.
          </h1>
          <p className="mt-5 max-w-lg text-lg text-stone-600">
            Everyone gets the same prompt. Give any correct answer — but the more obscure it is, the more it’s worth.
            Nobody else picked it? Bonus. Three wrong guesses and you’re out for the round.
          </p>

          <div className="mt-8 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <label className="text-sm font-semibold text-stone-600" htmlFor="name">Your name</label>
            <input
              id="name"
              value={name}
              maxLength={18}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Ada"
              className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2.5 text-lg outline-none focus:border-ink"
            />
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Button onClick={create} disabled={!name.trim() || busy} className="py-3">
                {busy ? "Creating…" : "Create a room"}
              </Button>
              <form onSubmit={join} className="flex gap-2">
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4))}
                  placeholder="CODE"
                  aria-label="Room code"
                  className="w-full min-w-0 rounded-xl border border-stone-300 px-3 py-2.5 text-center font-mono text-lg tracking-[0.3em] outline-none focus:border-ink"
                />
                <Button type="submit" variant="outline" disabled={!name.trim() || code.length < 4}>Join</Button>
              </form>
            </div>
          </div>
        </div>

        <aside className="rounded-2xl border border-stone-200 bg-white/60 p-5">
          <h2 className="font-bold">Scoring</h2>
          <ul className="mt-3 space-y-2">
            {([1, 2, 3, 4, 5] as Rarity[]).map((r) => (
              <li key={r} className="flex items-center justify-between">
                <RarityPill r={r} />
                <span className="font-mono text-sm text-stone-600">{POINTS[r]} pts</span>
              </li>
            ))}
            <li className="flex items-center justify-between border-t border-stone-200 pt-2">
              <span className="text-sm font-semibold">Solo find (only you said it)</span>
              <span className="font-mono text-sm text-stone-600">+{SOLO_BONUS}</span>
            </li>
          </ul>
          <p className="mt-4 text-sm text-stone-500">
            Typos are forgiven, and “the”, “theorem”, “law”, “test” etc. are optional.
          </p>
        </aside>
      </section>

      <section className="mt-14">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-stone-500">Courses</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {COURSES.map((c) => (
            <div key={c.id} className="rounded-2xl border border-stone-200 bg-white p-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl text-xl font-bold text-white" style={{ background: c.accent }}>
                {c.glyph}
              </div>
              <h3 className="mt-3 font-bold leading-snug">{c.name}</h3>
              <p className="mt-1 text-sm text-stone-500">{c.blurb}</p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
