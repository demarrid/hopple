import { currentUser } from "@/lib/auth";
import { today } from "@/lib/day";
import { giveUp, importGuestGame, recordGuess, recordHint, stateFor } from "@/lib/hopple/results";
import { body, json, str } from "@/lib/http";

export async function GET() {
    const user = await currentUser();
    const day = today();
    return json({ day, signedIn: Boolean(user), state: user ? await stateFor(day, user.id) : null });
}

export async function POST(request: Request) {
    const user = await currentUser();
    const day = today();
    const input = await body<{
        action: string;
        guess: string;
        best: number;
        seen: string[];
        day: string;
        guesses: string[];
        hints: string[];
        gaveUp: boolean;
    }>(request);
    // A tab left open past midnight should not silently switch puzzles.
    if (input.day && input.day !== day) return json({ error: "A new hopple is out — reload for today's.", stale: true }, 409);

    switch (input.action) {
        case "guess": {
            const { result, solved } = await recordGuess(day, user?.id ?? null, str(input.guess, 120));
            if (!result) return json({ error: "Not in hopple's list of Hopkins places, groups and bodies." }, 404);
            return json({ result, solved });
        }
        case "hint": {
            const seen = Array.isArray(input.seen) ? input.seen.map((s) => str(s, 120)).slice(0, 500) : [];
            const best = typeof input.best === "number" ? input.best : null;
            const result = await recordHint(day, user?.id ?? null, best, seen);
            return result ? json({ result }) : json({ error: "No more hints." }, 404);
        }
        case "import": {
            // A game this browser played signed out, handed over once the player is signed in.
            if (!user) return json({ error: "Sign in to save this game to your account." }, 401);
            const names = (v: unknown) => (Array.isArray(v) ? v.slice(0, 500).map((s) => str(s, 120)) : []);
            const state = await importGuestGame(day, user.id, {
                guesses: names(input.guesses),
                hints: names(input.hints),
                gaveUp: input.gaveUp === true,
            });
            return json({ state });
        }
        case "giveup":
            return json({ answer: await giveUp(day, user?.id ?? null) });
        default:
            return json({ error: "Unknown action." }, 400);
    }
}
