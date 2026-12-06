import type { Metadata } from "next";
import Link from "next/link";

import { currentUser } from "@/lib/auth";
import { listCourses, listQuestions } from "@/lib/hopkillion/community";
import { COMMUNITY_POOL_THRESHOLD } from "@/lib/hopkillion/rules";
import { VoteButtons } from "./vote-buttons";

export const metadata: Metadata = { title: "Questions · Hopkillion" };
export const dynamic = "force-dynamic";

export default async function QuestionsPage({ searchParams }: PageProps<"/hopkillion/questions">) {
    const params = await searchParams;
    const course = typeof params.course === "string" ? params.course : "";
    const sort = params.sort === "new" ? "new" : "top";
    const source = params.source === "all" ? "all" : "community";
    const user = await currentUser();
    const [courses, items] = await Promise.all([
        listCourses(),
        listQuestions({ viewerId: user?.id ?? null, courseId: course || null, sort, source }),
    ]);
    const href = (patch: Record<string, string>) => {
        const q = new URLSearchParams({ ...(course ? { course } : {}), sort, source, ...patch });
        for (const [k, v] of [...q.entries()]) if (!v) q.delete(k);
        return `/hopkillion/questions?${q}`;
    };

    return (
        <div className="wrap stack">
            <div className="spread">
                <div>
                    <div className="eyebrow">Hopkillion</div>
                    <h1>Questions</h1>
                    <p className="muted" style={{ maxWidth: 640 }}>
                        Vote on what belongs in the daily dive. Community questions at <strong>+{COMMUNITY_POOL_THRESHOLD}</strong> join
                        the pool; anything that sinks to −3 leaves it. Good prompts have lots of right answers and reward
                        knowing the course well.
                    </p>
                </div>
                <Link className="button" href={user ? "/hopkillion/questions/new" : "/signin?next=/hopkillion/questions/new"}>
                    Write a question
                </Link>
            </div>

            <div className="card">
                <form className="row" action="/hopkillion/questions">
                    <select name="course" defaultValue={course} style={{ maxWidth: 320 }}>
                        <option value="">All courses</option>
                        {courses.map((c) => (
                            <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                    </select>
                    <input type="hidden" name="sort" value={sort} />
                    <input type="hidden" name="source" value={source} />
                    <button className="secondary">Filter</button>
                    <span style={{ flex: 1 }} />
                    <Link href={href({ sort: "top" })} className={sort === "top" ? "pill" : ""}>Top</Link>
                    <Link href={href({ sort: "new" })} className={sort === "new" ? "pill" : ""}>New</Link>
                    <span className="muted">·</span>
                    <Link href={href({ source: "community" })} className={source === "community" ? "pill" : ""}>Community</Link>
                    <Link href={href({ source: "all" })} className={source === "all" ? "pill" : ""}>Include seed</Link>
                </form>

                {!items.length && (
                    <p className="muted" style={{ marginTop: 16 }}>
                        No questions here yet. <Link href="/hopkillion/questions/new">Write the first one.</Link>
                    </p>
                )}
                <div style={{ marginTop: 8 }}>
                    {items.map((q) => (
                        <div className="question-item" key={q.id}>
                            <VoteButtons id={q.id} score={q.score} myVote={q.myVote} signedIn={Boolean(user)} />
                            <div style={{ flex: 1 }}>
                                <Link href={`/hopkillion/questions/${q.id}`} style={{ fontWeight: 700, textDecoration: "none", color: "inherit" }}>
                                    {q.prompt}
                                </Link>
                                <div className="row" style={{ marginTop: 4, gap: 8 }}>
                                    <span className="pill">{q.courseCode || q.courseName}</span>
                                    {q.inPool ? <span className="pill green">In daily pool</span> : <span className="pill gold">Needs votes</span>}
                                    <small>
                                        {q.answerCount} answers · {q.source === "seed" ? "starter question" : `by ${q.author ?? "a former player"}`}
                                    </small>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
