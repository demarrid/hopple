import type { Metadata } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import Link from "next/link";

import { currentUser } from "@/lib/auth";
import { NavLinks } from "@/components/nav-links";
import { SignOutButton } from "@/components/sign-out-button";
import "./globals.css";

const sans = Inter({ subsets: ["latin"], variable: "--font-sans" });
const display = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-display", weight: ["600", "700", "800"] });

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
                            <span className="brand-dot" aria-hidden />
                            hopple
                        </Link>
                        <NavLinks />
                        <div className="account">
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
                        <span>Not affiliated with Johns Hopkins University.</span>
                    </div>
                </footer>
            </body>
        </html>
    );
}
