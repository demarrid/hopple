import type { Metadata } from "next";
import Link from "next/link";

import { currentUser } from "@/lib/auth";
import { dayNumber, formatDay, today } from "@/lib/day";
import { listCourses } from "@/lib/hopkillion/community";
import { diveState, leaderboard } from "@/lib/hopkillion/daily";
import { SUBJECTS, isSubjectBank, subjectOf } from "@/lib/hopkillion/subjects";
import { Leaderboard } from "./leaderboard";
import { ButtonLink } from "@/components/ui";

export const metadata: Metadata = { title: "Hopkillion" };
export const dynamic = "force-dynamic";

export default async function HopkillionPage() {
    const user = await currentUser();
    const day = today();
    const [state, board, courses] = await Promise.all([diveState(user?.id ?? null), leaderboard(day), listCourses()]);
    // Subjects first; each lists its own courses (its general bank is the subject itself).
    const groups = [
        ...SUBJECTS.map((s) => {
            const all = courses.filter((c) => c.id === s.id || subjectOf(c.department)?.id === s.id);
            return {
                key: s.id,
                name: s.name,
                href: `/hopkillion/practice?course=subject:${s.id}`,
                count: all.reduce((n, c) => n + c.questionCount, 0),
                courses: all.filter((c) => !isSubjectBank(c.id)),
            };
        }),
        {
            key: "other",
            name: "Other courses",
            href: null,
            count: 0,
            courses: courses.filter((c) => !isSubjectBank(c.id) && !subjectOf(c.department)),
        },
    ].filter((g) => g.count || g.courses.length);

    return (
        <div className="wrap stack">
            <section className="hero">
                <div className="eyebrow">Hopkillion #{dayNumber(day)} · {formatDay(day)}</div>
                <h1>Hopkillion</h1>
                <p>
                    Seven prompts from eleven subjects and Hopkins courses, 25 seconds each. Name anything that fits — the rarer your correct answer
                    among today&apos;s divers, the more it&apos;s worth.
                </p>
            </section>

            <div className="grid grid-2">
                <div className="card stack">
                    <h2>Today&apos;s dive</h2>
                    {!state.available ? (
                        <p className="muted">No questions in the pool yet.</p>
                    ) : state.finished ? (
                        <>
                            <p>You&apos;ve done today&apos;s dive. New one at midnight Eastern.</p>
                            <ButtonLink href={`/hopkillion/results?day=${day}`}>
                                See answers
                            </ButtonLink>
                        </>
                    ) : (
                        <>
                            <p className="muted">
                                {state.answered.length
                                    ? `You're ${state.answered.length} of ${state.length} in.`
                                    : `${state.length} prompts drawn from the question pool.`}
                            </p>
                            <ButtonLink size="lg" href="/hopkillion/dive">
                                {state.answered.length ? "Continue" : "Dive in"}
                            </ButtonLink>
                        </>
                    )}
                    <hr style={{ border: 0, borderTop: "1px solid var(--line)", width: "100%" }} />
                    <div className="row">
                        <ButtonLink variant="secondary" href="/hopkillion/practice">Practice</ButtonLink>
                        <ButtonLink variant="secondary" href="/hopkillion/questions">Community questions</ButtonLink>
                        <ButtonLink variant="secondary" href={user ? "/hopkillion/questions/new" : "/signin?next=/hopkillion/questions/new"}>
                            Write a question
                        </ButtonLink>
                    </div>
                </div>
                <div className="card">
                    <div className="spread">
                        <h2>Today&apos;s leaderboard</h2>
                        <Link href={`/hopkillion/results?day=${day}`}>Full results</Link>
                    </div>
                    <Leaderboard rows={board.slice(0, 10)} viewerId={user?.id ?? null} />
                </div>
            </div>

            <div className="card">
                <h2>Subjects</h2>
                <p className="muted">
                    Questions come from these subjects and the Hopkins courses under them. Students add questions and vote on
                    them; community questions with <strong>+3</strong> or more join the daily pool.
                </p>
                <div className="grid grid-3">
                    {groups.map((g) => (
                        <div key={g.key}>
                            <div className="eyebrow">
                                {g.href ? <Link href={g.href}>{g.name}</Link> : g.name}
                                {g.count ? <small> · {g.count}</small> : null}
                            </div>
                            {g.courses.length > 0 && (
                                <ul style={{ paddingLeft: 18, margin: "6px 0 0" }}>
                                    {g.courses.map((c) => (
                                        <li key={c.id}>
                                            <Link href={`/hopkillion/practice?course=${c.id}`}>{c.name}</Link>{" "}
                                            <small>
                                                {c.code ? `${c.code} · ` : ""}
                                                {c.questionCount}
                                            </small>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
