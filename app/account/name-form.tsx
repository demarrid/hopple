"use client";

import { useState } from "react";

import { api } from "@/lib/client";

export function NameForm({ current, next }: { current: string; next: string | null }) {
    const [name, setName] = useState(current);
    const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

    async function save(event: React.FormEvent) {
        event.preventDefault();
        const result = await api<{ ok: boolean }>("/api/auth/name", { body: { name } });
        if (!result.ok) return setMessage({ ok: false, text: result.error ?? "Could not save." });
        if (next) window.location.href = next;
        else setMessage({ ok: true, text: "Saved." });
    }

    return (
        <form onSubmit={save} className="stack">
            <div className="field">
                <label htmlFor="name">Display name</label>
                <input id="name" type="text" value={name} onChange={(e) => setName(e.target.value)} maxLength={24} />
            </div>
            {message && <p className={message.ok ? "ok" : "error"}>{message.text}</p>}
            <div className="row">
                <button>{next ? "Save and continue" : "Save"}</button>
                {next && (
                    <a className="button ghost" href={next}>
                        Skip
                    </a>
                )}
            </div>
        </form>
    );
}
