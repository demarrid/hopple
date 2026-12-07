import type { Metadata } from "next";

import { listCourses } from "@/lib/hopkillion/community";
import { scopeOptions } from "@/lib/hopkillion/subjects";
import { Practice } from "./practice";

export const metadata: Metadata = { title: "Practice · Hopkillion" };
export const dynamic = "force-dynamic";

export default async function PracticePage({ searchParams }: PageProps<"/hopkillion/practice">) {
    const course = (await searchParams).course;
    const courses = await listCourses();
    return (
        <div className="narrow stack">
            <div>
                <div className="eyebrow">Hopkillion</div>
                <h1>Practice</h1>
                <p className="muted">
                    Unlimited prompts, not on the leaderboard. Scored against everyone who&apos;s ever answered. Today&apos;s
                    dive questions are held back.
                </p>
            </div>
            <Practice
                options={scopeOptions(courses)}
                initialCourse={typeof course === "string" ? course : ""}
            />
        </div>
    );
}
