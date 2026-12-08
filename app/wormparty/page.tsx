import type { Metadata } from "next";

import { PixelWorm } from "@/components/pixel-worm";

import { Lobby } from "./lobby";

export const metadata: Metadata = { title: "Wormparty" };

export default function WormpartyPage() {
    return (
        <div className="narrow stack">
            <div className="center">
                <div className="worm" aria-hidden>
                    <PixelWorm size={88} />
                </div>
                <h1>Wormparty</h1>
                <p className="muted">
                    A worm is loose and it&apos;s coming for whoever holds the turn. Type a real word containing the letters on
                    screen to pass it on. Nobody knows when it&apos;ll strike. Lose all your lives and you&apos;re out; last one
                    standing wins. Use every letter from A to V (minus K) to grow a life back.
                </p>
            </div>
            <Lobby />
        </div>
    );
}
