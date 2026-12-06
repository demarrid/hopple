import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { allowedDomains, currentUser } from "@/lib/auth";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: PageProps<"/signin">) {
    const next = (await searchParams).next;
    const target = typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : "/";
    if (await currentUser()) redirect(target);
    return (
        <div className="narrow">
            <div className="card stack">
                <h1>Sign in</h1>
                <p className="muted">
                    Use your Hopkins email (@{allowedDomains().join(", @")}). We&apos;ll send a six-digit code — no password,
                    and you stay signed in on this device until you sign out. Your address is never stored, only a
                    keyed fingerprint of it.
                </p>
                <SignInForm next={target} />
            </div>
        </div>
    );
}
