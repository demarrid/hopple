"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button, ConfirmButton, TextArea } from "@/components/ui";
import { api } from "@/lib/client";

export function QuestionTools({ id }: { id: string }) {
    const router = useRouter();
    const [lines, setLines] = useState("");
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState<string | null>(null);

    async function add(event: React.FormEvent) {
        event.preventDefault();
        setBusy(true);
        const r = await api<{ ok: boolean; added: number }>(`/api/hopkillion/questions/${id}/answers`, { body: { lines } });
        setBusy(false);
        if (!r.ok) return setMessage(r.error ?? "Could not add.");
        setMessage(`Added ${r.added} answer${r.added === 1 ? "" : "s"}.`);
        setLines("");
        router.refresh();
    }

    async function remove() {
        const r = await api<{ ok: boolean }>(`/api/hopkillion/questions/${id}`, { method: "DELETE" });
        if (r.ok) router.push("/hopkillion/questions");
        else setMessage(r.error ?? "Could not remove.");
    }

    return (
        <form className="card stack" onSubmit={add}>
            <h3>Author tools</h3>
            <TextArea
                label="Add accepted answers (one per line; aliases after semicolons)"
                value={lines}
                onChange={(e) => setLines(e.target.value)}
                style={{ minHeight: 100 }}
            />
            {message && <p className="muted">{message}</p>}
            <div className="row">
                <Button type="submit" loading={busy} disabled={!lines.trim()}>
                    Add answers
                </Button>
                <span style={{ flex: 1 }} />
                <ConfirmButton question="Remove it from the pool and the list?" confirmLabel="Remove" onConfirm={remove}>
                    Remove question
                </ConfirmButton>
            </div>
        </form>
    );
}
