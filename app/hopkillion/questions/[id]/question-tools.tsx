"use client";

import { useState } from "react";

import { api } from "@/lib/client";

export function QuestionTools({ id }: { id: string }) {
    const [lines, setLines] = useState("");
    const [message, setMessage] = useState<string | null>(null);

    async function add(event: React.FormEvent) {
        event.preventDefault();
        const r = await api<{ ok: boolean; added: number }>(`/api/hopkillion/questions/${id}/answers`, { body: { lines } });
        if (!r.ok) return setMessage(r.error ?? "Could not add.");
        setMessage(`Added ${r.added} answer${r.added === 1 ? "" : "s"}.`);
        setLines("");
        window.location.reload();
    }

    async function remove() {
        if (!confirm("Remove this question? It will leave the pool and the list.")) return;
        const r = await api<{ ok: boolean }>(`/api/hopkillion/questions/${id}`, { method: "DELETE" });
        if (r.ok) window.location.href = "/hopkillion/questions";
        else setMessage(r.error ?? "Could not remove.");
    }

    return (
        <form className="card stack" onSubmit={add}>
            <h3>Author tools</h3>
            <label htmlFor="more">Add accepted answers (one per line; aliases after semicolons)</label>
            <textarea id="more" value={lines} onChange={(e) => setLines(e.target.value)} style={{ minHeight: 100 }} />
            {message && <p className="muted">{message}</p>}
            <div className="row">
                <button disabled={!lines.trim()}>Add answers</button>
                <span style={{ flex: 1 }} />
                <button type="button" className="ghost" onClick={remove}>
                    Remove question
                </button>
            </div>
        </form>
    );
}
