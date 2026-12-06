import type { Metadata } from "next";

import { dayNumber, formatDay, today } from "@/lib/day";
import { DiveGame } from "./dive-game";

export const metadata: Metadata = { title: "Daily dive · Hopkillion" };

export default function DivePage() {
    const day = today();
    return (
        <div className="narrow">
            <div className="eyebrow center">Hopkillion #{dayNumber(day)} · {formatDay(day)}</div>
            <div className="card" style={{ marginTop: 12 }}>
                <DiveGame />
            </div>
        </div>
    );
}
