import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { currentUser } from "@/lib/auth";
import { listCourses } from "@/lib/hopkillion/community";
import { MIN_ANSWERS } from "@/lib/hopkillion/rules";
import { NewQuestionForm } from "./new-question-form";

export const metadata: Metadata = { title: "Write a question · Hopkillion" };

export default async function NewQuestionPage() {
    const user = await currentUser();
    if (!user) redirect("/signin?next=/hopkillion/questions/new");
    const courses = await listCourses();
    return (
        <div className="narrow stack">
            <div>
                <div className="eyebrow">Hopkillion</div>
                <h1>Write a question</h1>
                <p className="muted">
                    Hopkillion prompts are open-ended: <em>“Name a …”</em> with lots of right answers, where the obvious one is
                    worth little and the deep cut is worth a lot. List at least {MIN_ANSWERS} accepted answers — the more complete
                    the list, the fairer the question. Once it reaches +3 votes it can show up in the daily dive.
                </p>
            </div>
            <NewQuestionForm courses={courses.map((c) => ({ id: c.id, name: c.name, code: c.code }))} />
        </div>
    );
}
