import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { currentUser } from "@/lib/auth";
import { NameForm } from "./name-form";

export const metadata: Metadata = { title: "Account" };

export default async function AccountPage({ searchParams }: PageProps<"/account">) {
    const user = await currentUser();
    if (!user) redirect("/signin?next=/account");
    const params = await searchParams;
    const welcome = params.welcome === "1";
    const next = typeof params.next === "string" && params.next.startsWith("/") && !params.next.startsWith("//") ? params.next : null;
    return (
        <div className="narrow">
            <div className="card stack">
                <h1>{welcome ? "Welcome!" : "Your account"}</h1>
                <p className="muted">
                    {welcome
                        ? "Pick the name that shows on leaderboards and next to questions you write. You can change it later."
                        : "This is the name on leaderboards and next to questions you write."}
                </p>
                <NameForm current={user.displayName} next={next} />
                {user.isModerator && <p className="pill gold">You are a hopkillion moderator.</p>}
            </div>
        </div>
    );
}
