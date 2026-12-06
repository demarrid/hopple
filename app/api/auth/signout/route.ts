import { signOut } from "@/lib/auth";
import { json, sameOrigin } from "@/lib/http";

export async function POST(request: Request) {
    if (!sameOrigin(request)) return json({ ok: false }, 403);
    await signOut();
    return json({ ok: true });
}
