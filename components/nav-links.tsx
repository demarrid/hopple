"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { PendingBar } from "@/components/pending-bar";

const LINKS = [
    { href: "/hopple", label: "Hopple" },
    { href: "/hopkillion", label: "Hopkillion" },
    { href: "/wormparty", label: "Wormparty" },
];

export function NavLinks() {
    const pathname = usePathname();
    return (
        <nav className="nav">
            {LINKS.map((link) => (
                <Link key={link.href} href={link.href} aria-current={pathname.startsWith(link.href) ? "page" : undefined}>
                    {link.label}
                    <PendingBar />
                </Link>
            ))}
        </nav>
    );
}
