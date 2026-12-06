"use client";

import { useState } from "react";

import { api } from "@/lib/client";

export function Lobby() {
    const [code, setCode] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    async function create() {
        setBusy(true);
        const r = await api<{ code: string }>("/api/wormparty/rooms", { body: {} });
        setBusy(false);
        if (r.error) return setError(r.error);
        window.location.href = `/wormparty/${r.code}`;
    }

    return (
        <div className="grid grid-2">
            <div className="card stack center">
                <h2>Start a room</h2>
                <p className="muted">You&apos;ll get a code to share. Start alone to practise against the worm.</p>
                <button className="big" onClick={create} disabled={busy}>
                    {busy ? "Digging…" : "New room"}
                </button>
            </div>
            <form
                className="card stack center"
                onSubmit={(e) => {
                    e.preventDefault();
                    const c = code.trim().toUpperCase();
                    if (/^[A-Z]{4}$/.test(c)) window.location.href = `/wormparty/${c}`;
                    else setError("Room codes are four letters.");
                }}
            >
                <h2>Join a room</h2>
                <input
                    type="text"
                    className="answer-input"
                    placeholder="CODE"
                    maxLength={4}
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    style={{ letterSpacing: "0.3em", textTransform: "uppercase" }}
                />
                <button className="big secondary">Join</button>
            </form>
            {error && <p className="error">{error}</p>}
        </div>
    );
}
