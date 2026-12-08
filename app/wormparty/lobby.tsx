"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button, LoadingOverlay, noAutofill } from "@/components/ui";
import { api } from "@/lib/client";

export function Lobby() {
    const router = useRouter();
    const [code, setCode] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    async function create() {
        setBusy(true);
        const r = await api<{ code: string }>("/api/wormparty/rooms", { body: {} });
        if (r.error) {
            setBusy(false);
            return setError(r.error);
        }
        router.push(`/wormparty/${r.code}`);
    }

    return (
        <div className="grid grid-2 reveal">
            {busy && <LoadingOverlay label="Opening a room…" />}
            <div className="card stack center">
                <h2>Start a room</h2>
                <p className="muted">You&apos;ll get a code to share. Start alone to practise against the worm.</p>
                <Button size="lg" onClick={create} loading={busy}>
                    New room
                </Button>
            </div>
            <form
                className="card stack center"
                onSubmit={(e) => {
                    e.preventDefault();
                    const c = code.trim().toUpperCase();
                    if (/^[A-Z]{4}$/.test(c)) router.push(`/wormparty/${c}`);
                    else setError("Room codes are four letters.");
                }}
            >
                <h2>Join a room</h2>
                <input
                    type="text"
                    {...noAutofill}
                    className="input answer-input"
                    placeholder="CODE"
                    aria-label="Room code"
                    maxLength={4}
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    style={{ letterSpacing: "0.3em" }}
                />
                <Button type="submit" size="lg" variant="secondary">
                    Join
                </Button>
            </form>
            {error && <p className="error">{error}</p>}
        </div>
    );
}
