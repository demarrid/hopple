"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { api } from "@/lib/client";

export function VoteButtons({ id, score, myVote, signedIn }: { id: string; score: number; myVote: number; signedIn: boolean }) {
    const router = useRouter();
    const [state, setState] = useState({ score, myVote });
    const [busy, setBusy] = useState(false);

    async function cast(value: number) {
        if (!signedIn) {
            router.push(`/signin?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
            return;
        }
        const next = state.myVote === value ? 0 : value;
        setBusy(true);
        const r = await api<{ ok: boolean; score: number }>(`/api/hopkillion/questions/${id}/vote`, { body: { value: next } });
        setBusy(false);
        if (r.ok) setState({ score: r.score, myVote: next });
    }

    return (
        <div className="vote">
            <button aria-label="Upvote" className={`up ${state.myVote === 1 ? "on" : ""}`} disabled={busy} onClick={() => cast(1)}>
                ▲
            </button>
            <span className="score">{state.score}</span>
            <button aria-label="Downvote" className={`down ${state.myVote === -1 ? "on" : ""}`} disabled={busy} onClick={() => cast(-1)}>
                ▼
            </button>
        </div>
    );
}
