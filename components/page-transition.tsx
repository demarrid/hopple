"use client";

import { usePathname } from "next/navigation";
import { ViewTransition } from "react";

/**
 * Every navigation glides: the old page fades up and out, the new one rises
 * in, and the header stays where it is. Keyed by path so each route is its
 * own entrance.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    return (
        <ViewTransition key={pathname} enter="page-in" exit="page-out" default="none">
            <div className="page">{children}</div>
        </ViewTransition>
    );
}
