import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { cookies } from "next/headers";
import { cache } from "react";

import { db } from "@/lib/db";
import { rateLimited } from "@/lib/rate-limit";
import { LOGIN_CODE_MINUTES, mailIsConfigured, sendMail, signInEmail } from "@/lib/resend";
import { loginCodes, sessions, users } from "@/lib/schema";
import { newId } from "@/lib/text";

/**
 * Signing in with a Hopkins address, without passwords and without keeping
 * the address.
 *
 * Same shape as jhusga.org's forum login (lib/login.ts there): an address is
 * typed in, mailed a six-digit code through Resend, and matched against an
 * HMAC. What persists is a user keyed by the HMAC of the address, so a
 * returning player is recognised, but the table cannot be read back into a
 * mailing list. Unlike the forum, a session here never expires: games are
 * low-stakes, and being asked for a code every few hours would be the main
 * thing people remember about the site.
 */

const COOKIE_NAME = "hopple_session";
const TEN_YEARS = 10 * 365 * 24 * 60 * 60;
const MAX_ATTEMPTS = 5;

export function allowedDomains(): string[] {
    return (process.env.ALLOWED_EMAIL_DOMAINS ?? "jh.edu")
        .split(",")
        .map((d) => d.trim().toLowerCase())
        .filter(Boolean);
}

function secret(): string {
    const configured = process.env.AUTH_SECRET;
    if (configured) return configured;
    if (process.env.NODE_ENV === "production") throw new Error("AUTH_SECRET is not set");
    return "development-only-secret";
}

const hmac = (label: string, value: string) =>
    createHmac("sha256", secret()).update(`${label}\u0000${value}`).digest("hex");

export const normalizeEmail = (email: string) => email.trim().toLowerCase();
export const hashEmail = (email: string) => hmac("email", normalizeEmail(email));
const hashToken = (token: string) => hmac("token", token);
const hashCode = (emailHash: string, code: string) => hmac("code", `${emailHash}\u0000${code}`);

function moderatorHashes(): Set<string> {
    return new Set(
        (process.env.MODERATOR_EMAILS ?? "")
            .split(",")
            .map((e) => e.trim())
            .filter(Boolean)
            .map(hashEmail),
    );
}

export type RequestCodeResult = { ok: true; devCode?: string } | { ok: false; error: string };

export async function requestLoginCode(email: string, client: string): Promise<RequestCodeResult> {
    const address = normalizeEmail(email);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
        return { ok: false, error: "That does not look like an email address." };
    }
    const domains = allowedDomains();
    if (!domains.includes(address.split("@")[1]!)) {
        return { ok: false, error: `Sign in with your Hopkins address (@${domains.join(", @")}).` };
    }

    const emailHash = hashEmail(address);
    if (rateLimited(`code:client:${client}`, 8, 3600) || rateLimited(`code:email:${emailHash}`, 5, 3600)) {
        return { ok: false, error: "Too many codes requested. Try again in a while." };
    }

    const devMode = !mailIsConfigured() && process.env.NODE_ENV !== "production";
    if (!mailIsConfigured() && !devMode) {
        return { ok: false, error: "Sign-in email is not configured on this deployment yet." };
    }

    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const database = await db();
    // One code in flight per address.
    await database.delete(loginCodes).where(eq(loginCodes.emailHash, emailHash));
    await database.insert(loginCodes).values({
        id: newId(),
        emailHash,
        codeHash: hashCode(emailHash, code),
        expiresAt: new Date(Date.now() + LOGIN_CODE_MINUTES * 60_000),
    });

    if (devMode) {
        console.log(`[hopple] sign-in code for ${address}: ${code} (RESEND_API_KEY not set)`);
        return { ok: true, devCode: code };
    }

    try {
        await sendMail({ to: address, ...signInEmail(code) });
    } catch (cause) {
        await database.delete(loginCodes).where(eq(loginCodes.emailHash, emailHash));
        console.error("Could not send a sign-in code:", cause);
        return { ok: false, error: "The code could not be sent. Try again in a moment." };
    }
    return { ok: true };
}

export type VerifyResult = { ok: true; isNew: boolean } | { ok: false; error: string };

export async function verifyLoginCode(email: string, code: string, client: string): Promise<VerifyResult> {
    if (rateLimited(`verify:${client}`, 20, 3600)) {
        return { ok: false, error: "Too many attempts. Try again in a while." };
    }
    const address = normalizeEmail(email);
    const emailHash = hashEmail(address);
    const wrong = { ok: false as const, error: "That code is wrong or has expired." };
    const database = await db();

    const [record] = await database
        .select()
        .from(loginCodes)
        .where(and(eq(loginCodes.emailHash, emailHash), gt(loginCodes.expiresAt, new Date())))
        .limit(1);
    if (!record) return wrong;

    if (record.attempts >= MAX_ATTEMPTS) {
        await database.delete(loginCodes).where(eq(loginCodes.id, record.id));
        return { ok: false, error: "Too many wrong attempts. Ask for a new code." };
    }

    const provided = Buffer.from(hashCode(emailHash, code.replace(/\D/g, "")));
    const expected = Buffer.from(record.codeHash);
    if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
        await database
            .update(loginCodes)
            .set({ attempts: record.attempts + 1 })
            .where(eq(loginCodes.id, record.id));
        return wrong;
    }
    await database.delete(loginCodes).where(eq(loginCodes.id, record.id));

    let [user] = await database.select().from(users).where(eq(users.emailHash, emailHash)).limit(1);
    const isNew = !user;
    if (!user) {
        [user] = await database
            .insert(users)
            .values({
                id: newId(),
                emailHash,
                displayName: await freeDisplayName(address.split("@")[0]!),
                isModerator: moderatorHashes().has(emailHash),
            })
            .returning();
    } else if (moderatorHashes().has(emailHash) && !user.isModerator) {
        await database.update(users).set({ isModerator: true }).where(eq(users.id, user.id));
    }

    const token = randomBytes(32).toString("base64url");
    await database.insert(sessions).values({ id: newId(), tokenHash: hashToken(token), userId: user!.id });

    const store = await cookies();
    store.set(COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: TEN_YEARS,
    });
    return { ok: true, isNew };
}

export type Viewer = { id: string; displayName: string; isModerator: boolean };

/**
 * The signed-in viewer. Memoised per render, so the layout and the page (and
 * anything else on the same request) share one session lookup.
 */
export const currentUser = cache(async (): Promise<Viewer | null> => {
    const store = await cookies();
    const token = store.get(COOKIE_NAME)?.value;
    if (!token) return null;
    const database = await db();
    const [row] = await database
        .select({ id: users.id, displayName: users.displayName, isModerator: users.isModerator })
        .from(sessions)
        .innerJoin(users, eq(users.id, sessions.userId))
        .where(eq(sessions.tokenHash, hashToken(token)))
        .limit(1);
    return row ?? null;
});

export async function signOut(): Promise<void> {
    const store = await cookies();
    const token = store.get(COOKIE_NAME)?.value;
    if (token) {
        const database = await db();
        await database.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
    }
    store.delete(COOKIE_NAME);
}

export const DISPLAY_NAME_PATTERN = /^[\p{L}\p{N}_. -]{2,24}$/u;

export function cleanDisplayName(input: string): string | null {
    const name = input.trim().replace(/\s+/g, " ");
    return DISPLAY_NAME_PATTERN.test(name) ? name : null;
}

async function freeDisplayName(base: string): Promise<string> {
    const stem = (cleanDisplayName(base) ?? "blue jay").slice(0, 20);
    const database = await db();
    for (let n = 0; n < 50; n++) {
        const candidate = n === 0 ? stem : `${stem}${n + 1}`;
        const [taken] = await database.select({ id: users.id }).from(users).where(eq(users.displayName, candidate)).limit(1);
        if (!taken) return candidate;
    }
    return `${stem}${randomInt(1000, 9999)}`;
}

export async function renameUser(userId: string, input: string): Promise<{ ok: true } | { ok: false; error: string }> {
    const name = cleanDisplayName(input);
    if (!name) return { ok: false, error: "2–24 letters, numbers, spaces, dots, dashes or underscores." };
    const database = await db();
    const [taken] = await database.select({ id: users.id }).from(users).where(eq(users.displayName, name)).limit(1);
    if (taken && taken.id !== userId) return { ok: false, error: "Somebody already has that name." };
    await database.update(users).set({ displayName: name }).where(eq(users.id, userId));
    return { ok: true };
}

/** The caller's IP, as best a proxy chain lets us tell; only used to rate-limit. */
export function clientKey(request: Request): string {
    return (
        request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
        request.headers.get("x-real-ip") ||
        "local"
    );
}
