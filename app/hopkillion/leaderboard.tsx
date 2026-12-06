import type { LeaderboardRow } from "@/lib/hopkillion/daily";

export function Leaderboard({ rows, viewerId }: { rows: LeaderboardRow[]; viewerId: string | null }) {
    if (!rows.length) return <p className="muted">Nobody has finished today&apos;s dive yet. Be first.</p>;
    return (
        <table>
            <thead>
                <tr>
                    <th className="num">#</th>
                    <th>Diver</th>
                    <th className="num">Correct</th>
                    <th className="num">Points</th>
                </tr>
            </thead>
            <tbody>
                {rows.map((row) => (
                    <tr key={row.userId} className={row.userId === viewerId ? "me" : undefined}>
                        <td className="num">{row.rank}</td>
                        <td>{row.name}</td>
                        <td className="num">{row.correct}/7</td>
                        <td className="num">{row.score.toLocaleString()}</td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
}
