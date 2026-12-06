"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
    { href: "/hopkillion", label: "Hopkillion" },
    { href: "/hopple", label: "Hopple" },
    { href: "/wormparty", label: "Wormparty" },
];

export function NavLinks() {
    const pathname = usePathname();
    return (
        <nav className="nav">
            {LINKS.map((link) => (
                <Link key={link.href} href={link.href} aria-current={pathname.startsWith(link.href) ? "page" : undefined}>
                    {link.label}
                </Link>
            ))}
        </nav>
    );
}
