"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button, ButtonLink, TextField } from "@/components/ui";
import { api } from "@/lib/client";

export function NameForm({ current, next }: { current: string; next: string | null }) {
    const router = useRouter();
    const [name, setName] = useState(current);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

    async function save(event: React.FormEvent) {
        event.preventDefault();
        setBusy(true);
        const result = await api<{ ok: boolean }>("/api/auth/name", { body: { name } });
        setBusy(false);
        if (!result.ok) return setMessage({ ok: false, text: result.error ?? "Could not save." });
        if (next) router.push(next);
        else setMessage({ ok: true, text: "Saved." });
        router.refresh();
    }

    return (
        <form onSubmit={save} className="stack">
            <TextField label="Display name" value={name} onChange={(e) => setName(e.target.value)} maxLength={24} />
            {message && <p className={message.ok ? "ok" : "error"}>{message.text}</p>}
            <div className="row">
                <Button type="submit" loading={busy}>
                    {next ? "Save and continue" : "Save"}
                </Button>
                {next && (
                    <ButtonLink variant="ghost" href={next}>
                        Skip
                    </ButtonLink>
                )}
            </div>
        </form>
    );
}
