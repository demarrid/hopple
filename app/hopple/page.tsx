import type { Metadata } from "next";

import { currentUser } from "@/lib/auth";
import { dayNumber, formatDay, today } from "@/lib/day";
import { ENTITY_COUNT, vocabulary } from "@/lib/hopple/game";
import { hoppleLeaderboard } from "@/lib/hopple/results";
import { HoppleGame } from "./hopple-game";

export const metadata: Metadata = { title: "Hopple" };
export const dynamic = "force-dynamic";

export default async function HopplePage() {
    const day = today();
    const user = await currentUser();
    const board = await hoppleLeaderboard(day);
    return (
        <div className="narrow stack">
            <div>
                <div className="eyebrow">Hopple #{dayNumber(day)} · {formatDay(day)}</div>
                <h1>Hopple</h1>
                <p className="muted">
                    Guess today&apos;s secret Hopkins building, place, group or body. Each guess gets a rank out of{" "}
                    {ENTITY_COUNT}: <strong>1</strong> is the answer, <strong>2</strong> is the closest thing to it. Closeness
                    means kind of thing, where it is, what it&apos;s for and what it&apos;s tied to.
                </p>
            </div>
            <HoppleGame day={day} total={ENTITY_COUNT} vocabulary={vocabulary()} signedIn={Boolean(user)} />
            <div className="card">
                <h2>Today&apos;s solvers</h2>
                {board.length === 0 ? (
                    <p className="muted">Nobody signed in has solved today&apos;s yet.</p>
                ) : (
                    <table>
                        <thead>
                            <tr><th className="num">#</th><th>Player</th><th className="num">Guesses</th><th className="num">Hints</th></tr>
                        </thead>
                        <tbody>
                            {board.map((r) => (
                                <tr key={r.rank} className={r.name === user?.displayName ? "me" : undefined}>
                                    <td className="num">{r.rank}</td><td>{r.name}</td><td className="num">{r.guesses}</td><td className="num">{r.hints}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>
        </div>
    );
}
