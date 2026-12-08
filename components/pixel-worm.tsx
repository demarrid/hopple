/** A pixel worm, mid-wriggle, in the colours of the site's logo. */
export function PixelWorm({ size = 56 }: { size?: number }) {
    const body = "#ff8fb1";
    const band = "#d9577f";
    const ink = "#050a14";
    return (
        <svg className="pixel-worm" viewBox="0 0 14 11" width={size} height={(size * 11) / 14} shapeRendering="crispEdges" aria-hidden>
            {/* tail, rising, crest, dip */}
            <rect x="0" y="8" width="3" height="2" fill={body} />
            <rect x="2" y="6" width="3" height="2" fill={body} />
            <rect x="4" y="5" width="3" height="2" fill={body} />
            <rect x="6" y="7" width="3" height="2" fill={body} />
            {/* neck and head */}
            <rect x="8" y="5" width="2" height="3" fill={body} />
            <rect x="9" y="2" width="4" height="4" fill={body} />
            {/* segment bands */}
            <rect x="2" y="8" width="1" height="1" fill={band} />
            <rect x="4" y="6" width="1" height="1" fill={band} />
            <rect x="6" y="5" width="1" height="2" fill={band} />
            <rect x="8" y="7" width="1" height="1" fill={band} />
            {/* eye and smile */}
            <rect x="11" y="3" width="1" height="1" fill={ink} />
            <rect x="12" y="5" width="1" height="1" fill={band} />
        </svg>
    );
}
