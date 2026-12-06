import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { currentUser } from "@/lib/auth";
import { today } from "@/lib/day";
import { getQuestion, unmatchedResponses } from "@/lib/hopkillion/community";
import { diveQuestionIds } from "@/lib/hopkillion/daily";
import { COMMUNITY_POOL_THRESHOLD, REMOVAL_THRESHOLD } from "@/lib/hopkillion/rules";
import { db } from "@/lib/db";
import { questionVotes } from "@/lib/schema";
import { and, eq } from "drizzle-orm";
import { VoteButtons } from "../vote-buttons";
import { QuestionTools } from "./question-tools";

export const metadata: Metadata = { title: "Question · Hopkillion" };
export const dynamic = "force-dynamic";

export default async function QuestionPage({ params }: PageProps<"/hopkillion/questions/[id]">) {
    const { id } = await params;
    const row = await getQuestion(id);
    if (!row || row.q.status !== "active") notFound();
    const user = await currentUser();
    const todays = await diveQuestionIds(today());
    // No peeking at today's answers through the question page.
    const hidden = todays.includes(id);
    const canEdit = Boolean(user && (user.isModerator || row.q.authorId === user.id));
    let myVote = 0;
    if (user) {
        const database = await db();
        const [v] = await database
            .select()
            .from(questionVotes)
            .where(and(eq(questionVotes.questionId, id), eq(questionVotes.userId, user.id)))
            .limit(1);
        myVote = v?.value ?? 0;
    }
    const misses = hidden ? [] : await unmatchedResponses(id);
    const inPool = row.q.source === "seed" ? row.q.score > REMOVAL_THRESHOLD : row.q.score >= COMMUNITY_POOL_THRESHOLD;

    return (
        <div className="narrow stack">
            <Link href="/hopkillion/questions">← All questions</Link>
            <div className="card">
                <div className="question-item" style={{ padding: 0 }}>
                    <VoteButtons id={id} score={row.q.score} myVote={myVote} signedIn={Boolean(user)} />
                    <div style={{ flex: 1 }}>
                        <div className="row" style={{ gap: 8 }}>
                            <span className="pill">{row.courseCode || row.courseName}</span>
                            {inPool ? <span className="pill green">In daily pool</span> : <span className="pill gold">Needs votes</span>}
                        </div>
                        <h2 style={{ marginTop: 10 }}>{row.q.prompt}</h2>
                        <small>
                            {row.courseName} · {row.q.answers.length} accepted answers ·{" "}
                            {row.q.source === "seed" ? "starter question" : `by ${row.author ?? "a former player"}`}
                        </small>
                    </div>
                </div>
            </div>

            {hidden ? (
                <div className="card muted">This question is in today&apos;s dive, so its answers are hidden until tomorrow.</div>
            ) : (
                <>
                    <div className="card">
                        <details>
                            <summary>Show accepted answers (spoilers)</summary>
                            <ul style={{ columns: 2, marginTop: 10 }}>
                                {row.q.answers.map((a) => (
                                    <li key={a.text}>
                                        {a.text}
                                        {a.aliases.length > 0 && <small> ({a.aliases.join(", ")})</small>}
                                    </li>
                                ))}
                            </ul>
                        </details>
                    </div>
                    {misses.length > 0 && (
                        <div className="card">
                            <h3>Answers people tried that didn&apos;t count</h3>
                            <p className="muted">If some of these are right, the list is missing them.</p>
                            <p>{misses.map((m) => `${m.raw} (${m.count})`).join(" · ")}</p>
                        </div>
                    )}
                </>
            )}
            {canEdit && !hidden && <QuestionTools id={id} />}
        </div>
    );
}
