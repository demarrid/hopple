"use client";

import { useLinkStatus } from "next/link";
import { createPortal } from "react-dom";

/**
 * Lives inside a <Link>. While that link's page is on its way, a thin bar
 * runs across the top of the screen. The old page stays put until the new
 * one is ready, so nothing below it (the footer included) jumps around.
 * Drawn into <body> so a lifted card or pressed button can't trap it.
 */
export function PendingBar() {
    const { pending } = useLinkStatus();
    if (!pending || typeof document === "undefined") return null;
    return createPortal(
        <span className="route-loading on" aria-hidden>
            <span />
        </span>,
        document.body,
    );
}
