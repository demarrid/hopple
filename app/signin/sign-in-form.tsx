"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button, TextField } from "@/components/ui";
import { api } from "@/lib/client";

export function SignInForm({ next }: { next: string }) {
    const router = useRouter();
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
        if (!result.ok) {
            setBusy(false);
            return setError(result.error ?? "Something went wrong.");
        }
        router.push(result.isNew ? `/account?welcome=1&next=${encodeURIComponent(next)}` : next);
        router.refresh();
    }

    if (step === "email") {
        return (
            <form onSubmit={requestCode} className="stack">
                <TextField
                    label="Hopkins email"
                    type="email"
                    autoComplete="email"
                    placeholder="jhed1@jh.edu"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoFocus
                    error={error}
                />
                <Button type="submit" loading={busy} disabled={!email}>
                    Email me a code
                </Button>
            </form>
        );
    }

    return (
        <form onSubmit={verify} className="stack">
            <p>
                Sent a code to <strong>{email}</strong>. It&apos;s good for 15 minutes.{" "}
                <Button variant="link" onClick={() => setStep("email")}>
                    Use a different address
                </Button>
            </p>
            {devCode && <p className="pill gold">Development: email isn&apos;t configured, so here&apos;s the code: {devCode}</p>}
            <TextField
                label="Six-digit code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={7}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                big
                autoFocus
                error={error}
            />
            <Button type="submit" loading={busy} disabled={code.replace(/\D/g, "").length !== 6}>
                Sign in
            </Button>
        </form>
    );
}
