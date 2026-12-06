"use client";

import { useState } from "react";

import { api } from "@/lib/client";

export function SignInForm({ next }: { next: string }) {
    const [step, setStep] = useState<"email" | "code">("email");
    const [email, setEmail] = useState("");
    const [code, setCode] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [devCode, setDevCode] = useState<string | null>(null);

    async function requestCode(event: React.FormEvent) {
        event.preventDefault();
        setBusy(true);
        setError(null);
        const result = await api<{ ok: boolean; devCode?: string }>("/api/auth/request", { body: { email } });
        setBusy(false);
        if (!result.ok) return setError(result.error ?? "Something went wrong.");
        setDevCode(result.devCode ?? null);
        setStep("code");
    }

    async function verify(event: React.FormEvent) {
        event.preventDefault();
        setBusy(true);
        setError(null);
        const result = await api<{ ok: boolean; isNew?: boolean }>("/api/auth/verify", { body: { email, code } });
        setBusy(false);
        if (!result.ok) return setError(result.error ?? "Something went wrong.");
        window.location.href = result.isNew ? `/account?welcome=1&next=${encodeURIComponent(next)}` : next;
    }

    if (step === "email") {
        return (
            <form onSubmit={requestCode} className="stack">
                <div className="field">
                    <label htmlFor="email">Hopkins email</label>
                    <input id="email" type="email" autoComplete="email" placeholder="jhed1@jh.edu" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
                </div>
                {error && <p className="error">{error}</p>}
                <button disabled={busy || !email}>{busy ? "Sending…" : "Email me a code"}</button>
            </form>
        );
    }

    return (
        <form onSubmit={verify} className="stack">
            <p>
                Sent a code to <strong>{email}</strong>. It&apos;s good for 15 minutes.{" "}
                <button type="button" className="link" onClick={() => setStep("email")}>
                    Use a different address
                </button>
            </p>
            {devCode && (
                <p className="pill gold">Development: email isn&apos;t configured, so here&apos;s the code: {devCode}</p>
            )}
            <div className="field">
                <label htmlFor="code">Six-digit code</label>
                <input
                    id="code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={7}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="answer-input"
                    autoFocus
                />
            </div>
            {error && <p className="error">{error}</p>}
            <button disabled={busy || code.replace(/\D/g, "").length !== 6}>{busy ? "Checking…" : "Sign in"}</button>
        </form>
    );
}
