"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui";
import { isMuted, onMuteChange, setMuted, unlockAudio } from "@/lib/sfx";

export function MuteButton() {
    const [muted, setM] = useState(false);
    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- read the saved preference after mount
        setM(isMuted());
        const unlock = () => unlockAudio();
        window.addEventListener("pointerdown", unlock);
        window.addEventListener("keydown", unlock);
        const off = onMuteChange(setM);
        return () => {
            off();
            window.removeEventListener("pointerdown", unlock);
            window.removeEventListener("keydown", unlock);
        };
    }, []);
    return (
        <Button
            variant="ghost"
            size="sm"
            className="mute"
            onClick={() => setMuted(!muted)}
            aria-label={muted ? "Turn sound on" : "Turn sound off"}
            title={muted ? "Sound off" : "Sound on"}
        >
            {muted ? "🔇" : "🔊"}
        </Button>
    );
}
