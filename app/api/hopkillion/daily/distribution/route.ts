import { currentUser } from "@/lib/auth";
import { today } from "@/lib/day";
import { leaderboard } from "@/lib/hopkillion/daily";
import { json } from "@/lib/http";

/** Every finished diver's score today, for the end-of-dive histogram. Names stay on the leaderboard page. */
export async function GET() {
    const user = await currentUser();
    const board = await leaderboard(today());
    const mine = board.find((r) => r.userId === user?.id) ?? null;
    return json({ scores: board.map((r) => r.score), mine: mine?.score ?? null, rank: mine?.rank ?? null });
}
