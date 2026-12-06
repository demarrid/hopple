import type { Metadata } from "next";
import { Source_Serif_4, Work_Sans } from "next/font/google";
import Link from "next/link";

import { currentUser } from "@/lib/auth";
import { MuteButton } from "@/components/mute-button";
import { NavLinks } from "@/components/nav-links";
import { SignOutButton } from "@/components/sign-out-button";
import "./globals.css";

// Type and palette follow jhusga.org.
const sans = Work_Sans({ subsets: ["latin"], variable: "--font-sans" });
const display = Source_Serif_4({ subsets: ["latin"], variable: "--font-display" });

export const metadata: Metadata = {
    title: { default: "hopple", template: "%s · hopple" },
    description: "Daily games for Hopkins: hopkillion, hopple and wormparty.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
    const user = await currentUser().catch(() => null);
    return (
        <html lang="en" className={`${sans.variable} ${display.variable}`}>
            <body>
                <header className="site-header">
                    <div className="wrap">
                        <Link href="/" className="brand">
                            <span className="brand-mark" aria-hidden>
                                <svg viewBox="0 0 40 40" width="36" height="36">
                                    <circle cx="20" cy="20" r="18.5" fill="#fff" stroke="currentColor" strokeWidth="2" />
                                    <circle cx="20" cy="20" r="14.5" fill="none" stroke="currentColor" strokeWidth="0.8" strokeDasharray="1.5 2" />
                                    <ellipse cx="20" cy="28" rx="8" ry="2.4" fill="currentColor" />
                                    <path d="M17 28 C17 21, 23 21, 23 15" stroke="#f08aa6" strokeWidth="4.5" strokeLinecap="round" fill="none" />
                                    <circle cx="23.8" cy="14.2" r="0.9" fill="currentColor" />
                                </svg>
                            </span>
                            <span className="brand-text">
                                <span className="brand-name">hopple</span>
                                <span className="brand-sub">JHU SGA · Fun</span>
                            </span>
                        </Link>
                        <NavLinks />
                        <div className="account">
                            <MuteButton />
                            {user ? (
                                <>
                                    <Link href="/account" className="who">
                                        {user.displayName}
                                    </Link>
                                    <SignOutButton />
                                </>
                            ) : (
                                <Link href="/signin" className="button secondary">
                                    Sign in
                                </Link>
                            )}
                        </div>
                    </div>
                </header>
                <main>{children}</main>
                <footer className="footer">
                    <div className="wrap spread">
                        <span>hopple · games for Hopkins · new puzzles at midnight Eastern</span>
                        <span>
                            Part of <a href="https://jhusga.org">jhusga.org</a> · Not affiliated with Johns Hopkins University.
                        </span>
                    </div>
                </footer>
            </body>
        </html>
    );
}
