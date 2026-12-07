"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/**
 * The daily dive, Blue Jay style: you climb instead of sink. Every point
 * lifts the jay one metre and the whole page is the sky: the campus drops
 * away under you, clouds slide past, and at 7,000 m the stars come out.
 */

export const METRES_PER_POINT = 1;

/** How a single answer lifted you, by the points it scored. */
export const TIERS = [
    { min: 850, name: "Jet stream", color: "#ff5d8f" },
    { min: 550, name: "Thermal", color: "#ffd34d" },
    { min: 250, name: "Updraft", color: "#5cf29a" },
    { min: 1, name: "Breeze", color: "#4de3ff" },
    { min: 0, name: "Stalled", color: "#9aa9c2" },
] as const;

export function tierFor(points: number) {
    return TIERS.find((t) => points >= t.min) ?? TIERS[TIERS.length - 1]!;
}

/** Landmarks on the way up. */
const BANDS = [
    { at: 0, name: "The Beach" },
    { at: 60, name: "Gilman tower" },
    { at: 1000, name: "Cloud line" },
    { at: 2500, name: "Upper air" },
    { at: 4500, name: "Stratosphere" },
    { at: 6500, name: "Edge of space" },
];

export function bandFor(metres: number) {
    return [...BANDS].reverse().find((b) => metres >= b.at) ?? BANDS[0]!;
}

const CLOUDS = [
    { left: 6, at: 420, size: 3, speed: 70 },
    { left: 64, at: 780, size: 4, speed: 90 },
    { left: 28, at: 1050, size: 5, speed: 60 },
    { left: 78, at: 1250, size: 3, speed: 80 },
    { left: 12, at: 1500, size: 4, speed: 100 },
    { left: 52, at: 1900, size: 3, speed: 75 },
    { left: 84, at: 2300, size: 4, speed: 85 },
    { left: 20, at: 2900, size: 2, speed: 110 },
    { left: 70, at: 3600, size: 2, speed: 120 },
];

type Climbed = { position: number; points: number };

/** Counts a number up to its target over `ms`, easing out. */
function useCountUp(target: number, ms = 2200) {
    const [shown, setShown] = useState(0);
    const from = useRef(0);
    useEffect(() => {
        if (document.hidden) {
            // No frames in a background tab: just show where you are.
            from.current = target;
            setShown(target);
            return;
        }
        const start = performance.now();
        const begin = from.current;
        let frame = 0;
        const step = (now: number) => {
            const t = Math.min(1, (now - start) / ms);
            const eased = 1 - Math.pow(1 - t, 3);
            const value = Math.round(begin + (target - begin) * eased);
            from.current = value;
            setShown(value);
            if (t < 1) frame = requestAnimationFrame(step);
        };
        frame = requestAnimationFrame(step);
        return () => cancelAnimationFrame(frame);
    }, [target, ms]);
    return shown;
}

export function SkyClimb({
    climbed,
    length,
    last,
    children,
}: {
    /** Every answer so far, in order. */
    climbed: Climbed[];
    length: number;
    /** The answer just given, while its climb is on screen. */
    last: Climbed | null;
    children: React.ReactNode;
}) {
    const [mounted, setMounted] = useState(false);
    // Start on the ground and fly up to where you are, so arriving is a climb too.
    const [settled, setSettled] = useState(false);
    useEffect(() => {
        setMounted(true);
        // A timer, not an animation frame: frames pause in background tabs and the jay would stay grounded.
        const t = setTimeout(() => setSettled(true), 80);
        return () => clearTimeout(t);
    }, []);

    const metres = climbed.reduce((s, c) => s + c.points, 0) * METRES_PER_POINT;
    const ceiling = length * 1000 * METRES_PER_POINT;
    const altitude = settled ? metres : 0;
    const counted = useCountUp(altitude);
    const band = bandFor(counted);
    const lastTier = last ? tierFor(last.points) : null;

    let running = 0;
    const segments = climbed.map((c) => {
        const from = running;
        running += c.points * METRES_PER_POINT;
        return { key: c.position, from, height: c.points * METRES_PER_POINT, color: tierFor(c.points).color };
    });

    const scene = (
        <div className="sky" style={{ "--alt": altitude } as React.CSSProperties} aria-hidden>
            <div className="sky-world">
                <div className="sky-stars" />
                {CLOUDS.map((c, i) => (
                    <span
                        key={i}
                        className="sky-cloud"
                        style={{
                            left: `${c.left}%`,
                            bottom: `calc(var(--ground) + ${c.at} * var(--m))`,
                            width: c.size * 48,
                            height: c.size * 18,
                            animationDuration: `${c.speed}s`,
                            animationDelay: `${-i * 13}s`,
                        }}
                    />
                ))}
                {BANDS.slice(1).map((b) => (
                    <div key={b.at} className="sky-band" style={{ bottom: `calc(var(--ground) + ${b.at} * var(--m))` }}>
                        <span>
                            {b.name} · {b.at.toLocaleString()} m
                        </span>
                    </div>
                ))}
                <div className="sky-ground" />
            </div>

            <div className={`sky-bird ${last ? "climbing" : ""}`}>
                {last && lastTier && (
                    <>
                        <span key={`trail-${last.position}`} className="climb-trail" style={{ "--tier": lastTier.color } as React.CSSProperties} />
                        <span key={`gain-${last.position}`} className="climb-gain" style={{ "--tier": lastTier.color } as React.CSSProperties}>
                            <b>+{(last.points * METRES_PER_POINT).toLocaleString()} m</b>
                            <small>{lastTier.name}</small>
                        </span>
                    </>
                )}
                <BlueJay />
            </div>

            <div className="altimeter">
                <span className="altimeter-top">{ceiling.toLocaleString()} m</span>
                <div className="altimeter-track">
                    {segments.map((s) => (
                        <span
                            key={s.key}
                            className="altimeter-seg"
                            style={{
                                bottom: `${(s.from / ceiling) * 100}%`,
                                height: settled ? `${(s.height / ceiling) * 100}%` : 0,
                                background: s.color,
                            }}
                        />
                    ))}
                    <span className="altimeter-marker" style={{ bottom: `${(Math.min(altitude, ceiling) / ceiling) * 100}%` }} />
                </div>
            </div>
        </div>
    );

    return (
        <>
            {mounted && createPortal(scene, document.body)}
            <div className="climb-hud">
                <div className="hud-panel">
                    <span>Altitude</span>
                    <b>{counted.toLocaleString()} m</b>
                </div>
                <div className="hud-panel right">
                    <span>Passing</span>
                    <b>{band.name}</b>
                </div>
            </div>
            <div className="climb-panel" style={lastTier ? ({ "--tier": lastTier.color } as React.CSSProperties) : undefined}>
                {children}
            </div>
        </>
    );
}

/** A pixel blue jay, two wing frames. */
function BlueJay() {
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
