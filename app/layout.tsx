import type { Metadata } from "next";
import { Source_Serif_4, Work_Sans } from "next/font/google";
import Link from "next/link";

import { currentUser } from "@/lib/auth";
import { MuteButton } from "@/components/mute-button";
import { NavLinks } from "@/components/nav-links";
import { PageTransition } from "@/components/page-transition";
import { ButtonLink } from "@/components/ui";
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
                                <ButtonLink href="/signin" variant="secondary" size="sm">
                                    Sign in
                                </ButtonLink>
                            )}
                        </div>
                    </div>
                </header>
                <main>
                    <PageTransition>{children}</PageTransition>
                </main>
                <footer className="footer">
                    <div className="wrap spread">
                        <span>hopple · games for Hopkins · new puzzles at midnight Eastern</span>
                        <span className="row" style={{ gap: 14 }}>
                            <span>
                                Part of <a href="https://jhusga.org">jhusga.org</a> · Not affiliated with Johns Hopkins University.
                            </span>
                            <a className="gh" href="https://github.com/demarrid/hopple" aria-label="hopple on GitHub" title="hopple on GitHub">
                                <svg viewBox="0 0 16 16" width="20" height="20" aria-hidden fill="currentColor">
                                    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
                                </svg>
                                <span>GitHub</span>
                            </a>
                        </span>
                    </div>
                </footer>
            </body>
        </html>
    );
}
