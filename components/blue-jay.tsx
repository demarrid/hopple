/** A pixel blue jay, two wing frames. */
export function BlueJay() {
    const blue = "#3b7be0";
    const dark = "#1f4fa8";
    const white = "#f4f8ff";
    const ink = "#0b1526";
    return (
        <svg className="jay" viewBox="0 0 16 15" width="64" height="60" shapeRendering="crispEdges">
            {/* tail */}
            <rect x="0" y="8" width="2" height="2" fill={dark} />
            <rect x="1" y="7" width="3" height="3" fill={blue} />
            {/* body */}
            <rect x="4" y="7" width="8" height="4" fill={blue} />
            <rect x="8" y="9" width="5" height="2" fill={white} />
            <rect x="5" y="11" width="6" height="1" fill={blue} />
            {/* head, crest, necklace */}
            <rect x="9" y="1" width="2" height="1" fill={blue} />
            <rect x="8" y="2" width="3" height="1" fill={blue} />
            <rect x="8" y="3" width="5" height="3" fill={blue} />
            <rect x="10" y="5" width="3" height="1" fill={white} />
            <rect x="8" y="6" width="5" height="1" fill={ink} />
            <rect x="11" y="4" width="1" height="1" fill={ink} />
            <rect x="13" y="4" width="2" height="1" fill={ink} />
            {/* legs */}
            <rect x="7" y="12" width="1" height="2" fill={ink} />
            <rect x="9" y="12" width="1" height="2" fill={ink} />
            {/* wing up */}
            <g className="wing wing-up">
                <rect x="4" y="3" width="4" height="4" fill={dark} />
                <rect x="5" y="2" width="2" height="1" fill={dark} />
                <rect x="5" y="4" width="1" height="1" fill={white} />
                <rect x="7" y="5" width="1" height="1" fill={white} />
            </g>
            {/* wing down */}
            <g className="wing wing-down">
                <rect x="4" y="9" width="4" height="4" fill={dark} />
                <rect x="5" y="13" width="2" height="1" fill={dark} />
                <rect x="5" y="10" width="1" height="1" fill={white} />
                <rect x="7" y="11" width="1" height="1" fill={white} />
            </g>
        </svg>
    );
}
