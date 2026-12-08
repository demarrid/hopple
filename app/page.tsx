import Link from "next/link";

import { PendingBar } from "@/components/pending-bar";
import { PixelWorm } from "@/components/pixel-worm";
import { currentUser } from "@/lib/auth";
import { formatDay, today } from "@/lib/day";

export default async function Home() {
    const day = today();
    // Shared with the layout's lookup, so this costs nothing extra.
    const user = await currentUser().catch(() => null);
    return (
        <div className="wrap">
            <section className="hero">
                <div className="eyebrow">{formatDay(day)}</div>
                <h1>Games for Hopkins.</h1>
                <p>
                    A daily guess-the-place puzzle that only makes sense if you go here, a trivia dive through the
                    courses you&apos;ve actually taken, and a word game to play with your nest.
                </p>
                <div className="waterline" aria-hidden />
            </section>
            <div className="grid grid-3 reveal">
                <Link href="/hopple" className="card game-card">
                    <div className="art" aria-hidden>
                        <span className="tile hot">1</span>
                        <span className="tile warm">24</span>
                        <span className="tile cold">310</span>
                    </div>
                    <h2>Hopple</h2>
                    <p className="muted">
                        One secret Hopkins building, group or body a day. Every guess tells you how close you are — by
                        rank. Gilman is near Gilman things. Mostly.
                    </p>
                    <span className="pill">Daily</span>
                    <PendingBar />
                </Link>
                <Link href="/hopkillion" className="card game-card">
                    <div className="art" aria-hidden>
                        {/* Real scores: 100 for the most common answer, nearly 1000 for one nobody else said, × for a miss */}
                        <span className="tile" style={{ background: "#4de3ff" }}>100</span>
                        <span className="tile" style={{ background: "#ff5d8f" }}>×</span>
                        <span className="tile" style={{ background: "#ffd34d" }}>940</span>
                    </div>
                    <h2>Hopkillion</h2>
                    <p className="muted">
                        Seven trivia prompts, 25 seconds each. Name something right — and the fewer people who said it,
                        the more it&apos;s worth. Daily leaderboard; questions written and voted on by students.
                    </p>
                    <span className="pill">{user ? "Daily" : "Daily · sign in to rank"}</span>
                    <PendingBar />
                </Link>
                <Link href="/wormparty" className="card game-card">
                    <div className="art" aria-hidden>
                        {["W", "O", "R", "M"].map((letter) => (
                            <span key={letter} className="tile" style={{ background: "#ffd34d" }}>
                                {letter}
                            </span>
                        ))}
                        <PixelWorm />
                    </div>
                    <h2>Wormparty</h2>
                    <p className="muted">
                        The early bird gets the worm. Type a word with the letters on screen and grab the worm before it
                        burrows, then it pops up for the next bird. Last one standing wins. Rooms have a four-letter code.
                    </p>
                    <span className="pill">Multiplayer</span>
                    <PendingBar />
                </Link>
            </div>
        </div>
    );
}
