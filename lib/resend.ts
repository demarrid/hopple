/**
 * Sending mail through Resend: one documented endpoint, so plain fetch rather
 * than the SDK (same choice as jhusga's lib/resend.ts). The only mail this site
 * sends is a sign-in code.
 */
const ENDPOINT = "https://api.resend.com/emails";

export type Mail = { to: string; subject: string; text: string; html?: string };

export function mailIsConfigured(): boolean {
    return Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM);
}

export async function sendMail(mail: Mail): Promise<void> {
    const response = await fetch(ENDPOINT, {
        method: "POST",
        headers: {
            authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            "content-type": "application/json",
        },
        body: JSON.stringify({
            from: process.env.RESEND_FROM,
            to: [mail.to],
            subject: mail.subject,
            text: mail.text,
            ...(mail.html ? { html: mail.html } : {}),
        }),
        signal: AbortSignal.timeout(15_000),
        cache: "no-store",
    });
    if (!response.ok) {
        const detail = await response.text().catch(() => "");
        throw new Error(`Resend returned ${response.status}: ${detail.slice(0, 300)}`);
    }
}

export function signInEmail(code: string): Omit<Mail, "to"> {
    const site = process.env.NEXT_PUBLIC_SITE_URL ?? "hopple";
    return {
        subject: `${code} is your hopple sign-in code`,
        text: [
            `Your hopple sign-in code is ${code}.`,
            `It expires in ${LOGIN_CODE_MINUTES} minutes.`,
            "",
            "If you did not ask for this, you can ignore it.",
            site,
        ].join("\n"),
        html: `<!doctype html><html><body style="margin:0;background:#f3f6fb;font-family:Arial,Helvetica,sans-serif;color:#0b2348">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="100%" style="max-width:480px;background:#fff;border-radius:12px;border-top:6px solid #002d72">
<tr><td style="padding:28px 28px 8px"><div style="font-size:22px;font-weight:800;color:#002d72">hopple</div>
<p style="font-size:16px;margin:16px 0 0">Your sign-in code:</p>
<div style="margin:16px 0;padding:16px;background:#eaf2fb;border-radius:8px;text-align:center;font:700 34px Consolas,monospace;letter-spacing:8px;color:#002d72">${code}</div>
<p style="font-size:14px;color:#4b5d78;margin:0 0 24px">It expires in ${LOGIN_CODE_MINUTES} minutes. If you did not ask for it, ignore this email.</p>
</td></tr></table></td></tr></table></body></html>`,
    };
}

export const LOGIN_CODE_MINUTES = 15;
