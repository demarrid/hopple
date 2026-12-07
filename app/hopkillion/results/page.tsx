import type { Metadata } from "next";
import Link from "next/link";

import { currentUser } from "@/lib/auth";
import { addDays, dayNumber, formatDay, isDay, today } from "@/lib/day";
import { diveReveal, diveState, leaderboard } from "@/lib/hopkillion/daily";
import { ScoreHistogram } from "@/components/score-histogram";
import { Leaderboard } from "../leaderboard";
import { ButtonLink } from "@/components/ui";

export const metadata: Metadata = { title: "Results · Hopkillion" };
export const dynamic = "force-dynamic";

export default async function ResultsPage({ searchParams }: PageProps<"/hopkillion/results">) {
    const requested = (await searchParams).day;
    const now = today();
    const day = isDay(requested) && requested <= now ? requested : now;
    const user = await currentUser();
    const isToday = day === now;
    // Today's answers stay hidden until you've played, so the reveal can't be used to cheat.
    const finishedToday = isToday && user ? (await diveState(user.id)).finished : false;
    const showAnswers = !isToday || finishedToday;
    const [board, reveal] = await Promise.all([leaderboard(day), showAnswers ? diveReveal(day, user?.id ?? null) : Promise.resolve([])]);
    const mine = board.find((r) => r.userId === user?.id);

    return (
        <div className="wrap stack">
            <div className="spread">
                <div>
                    <div className="eyebrow">Hopkillion #{dayNumber(day)}</div>
                    <h1>{formatDay(day)}</h1>
                </div>
                <div className="row">
                    <ButtonLink variant="secondary" href={`/hopkillion/results?day=${addDays(day, -1)}`}>← Previous day</ButtonLink>
                    {!isToday && <ButtonLink variant="secondary" href={`/hopkillion/results?day=${addDays(day, 1)}`}>Next day →</ButtonLink>}
                </div>
            </div>
            {mine && (
                <div className="card spread">
                    <div>
                        <div className="eyebrow">Your dive</div>
                        <div className="points">{mine.score.toLocaleString()} pts</div>
                    </div>
                    <div className="pill">Rank {mine.rank} of {board.length}</div>
                </div>
            )}
            {board.length > 0 && (
                <div className="card">
                    <h2>How everyone scored</h2>
                    <ScoreHistogram scores={board.map((r) => r.score)} mine={mine?.score ?? null} />
                </div>
            )}
            <div className="grid grid-2" style={{ alignItems: "start" }}>
                <div className="stack">
                    {!showAnswers && (
                        <div className="card">
                            <p>Answers for today are revealed once you&apos;ve finished the dive.</p>
                            <ButtonLink href="/hopkillion/dive">Dive in</ButtonLink>
                        </div>
                    )}
                    {showAnswers && !reveal.length && <div className="card muted">No dive was played this day.</div>}
                    {reveal.map((q) => (
                        <div className="card" key={q.questionId}>
                            <div className="spread">
                                <span className="pill">{q.courseCode || q.course}</span>
                                <small>{q.divers} {q.divers === 1 ? "diver" : "divers"} answered correctly</small>
                            </div>
                            <h3 style={{ marginTop: 10 }}>{q.position + 1}. {q.prompt}</h3>
                            {q.yours && (
                                <p>
                                    You said <strong>{q.yours.typed || "nothing"}</strong>
                                    {q.yours.matched ? ` → ${q.yours.matched}, +${q.yours.points}` : " — no points"}
                                </p>
                            )}
                            <div className="answer-bars">
                                {q.answers.filter((a) => a.count > 0).map((a) => (
                                    <div key={a.text} className={`answer-bar ${q.yours?.matched === a.text ? "mine" : ""}`}>
                                        <span className="fill" style={{ width: `${a.percent}%` }} />
                                        <span>{a.text}</span>
                                        <span className="depth">{a.percent}% · {a.points}</span>
                                    </div>
                                ))}
                            </div>
                            <details style={{ marginTop: 10 }}>
                                <summary>Nobody said ({q.answers.filter((a) => a.count === 0).length})</summary>
                                <p className="muted" style={{ marginTop: 6 }}>
                                    {q.answers.filter((a) => a.count === 0).map((a) => a.text).join(" · ")}
                                </p>
                            </details>
                            <p style={{ marginTop: 8 }}>
                                <small><Link href={`/hopkillion/questions/${q.questionId}`}>Question page — vote, or flag a missing answer</Link></small>
                            </p>
                        </div>
                    ))}
                </div>
                <div className="card">
                    <h2>Leaderboard</h2>
                    <Leaderboard rows={board} viewerId={user?.id ?? null} />
                </div>
            </div>
        </div>
    );
}
