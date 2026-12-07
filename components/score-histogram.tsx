/** How today's divers scored, as a histogram, with your score marked. */
export function ScoreHistogram({ scores, mine }: { scores: number[]; mine: number | null }) {
    if (!scores.length) return null;
    // Never squeeze the axis below 1,000 points, so a quiet morning still reads as a chart.
    const top = Math.max(...scores, mine ?? 0, 1000);
    const step = niceStep(top / 12);
    const bins = Math.max(1, Math.ceil((top + 1) / step));
    const counts = new Array<number>(bins).fill(0);
    for (const s of scores) counts[Math.min(bins - 1, Math.floor(s / step))]!++;
    const tallest = Math.max(...counts);
    const myBin = mine === null ? -1 : Math.min(bins - 1, Math.floor(mine / step));
    const beat = mine === null ? null : Math.round((scores.filter((s) => s < mine).length / scores.length) * 100);

    const W = 100;
    const H = 46;
    const gap = 0.8;
    const barW = W / bins;
    return (
        <figure className="histogram">
            <svg viewBox={`0 0 ${W} ${H + 8}`} preserveAspectRatio="none" role="img" aria-label={`Score distribution of ${scores.length} divers`}>
                {counts.map((c, i) => {
                    const h = tallest ? (c / tallest) * H : 0;
                    return (
                        <rect
                            key={i}
                            className={i === myBin ? "bar mine" : "bar"}
                            x={i * barW + gap / 2}
                            y={H - h}
                            width={barW - gap}
                            height={Math.max(h, c ? 0.8 : 0.3)}
                            rx={0.6}
                            style={{ animationDelay: `${i * 45}ms` }}
                        >
                            <title>{`${(i * step).toLocaleString()}–${((i + 1) * step - 1).toLocaleString()}: ${c} ${c === 1 ? "diver" : "divers"}`}</title>
                        </rect>
                    );
                })}
                <line x1={0} x2={W} y1={H + 0.2} y2={H + 0.2} className="axis" />
            </svg>
            <div className="histogram-axis">
                <span>0</span>
                <span>{(bins * step).toLocaleString()} pts</span>
            </div>
            <figcaption>
                {mine === null
                    ? `${scores.length} ${scores.length === 1 ? "diver" : "divers"} so far today`
                    : scores.length === 1
                      ? "You're the first diver today. Check back later to see how you stack up."
                      : `You scored more than ${beat}% of today's ${scores.length} divers.`}
            </figcaption>
        </figure>
    );
}

function niceStep(raw: number): number {
    const steps = [50, 100, 200, 250, 500, 1000];
    return steps.find((s) => s >= raw) ?? 1000 * Math.ceil(raw / 1000);
}
