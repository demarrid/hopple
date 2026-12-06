import { json, sameOrigin } from "@/lib/http";
import { rateLimited } from "@/lib/rate-limit";
import { clientKey } from "@/lib/auth";
import { createRoom, playerIdentity } from "@/lib/wormparty/store";

export async function POST(request: Request) {
    if (!sameOrigin(request)) return json({ error: "Bad origin." }, 403);
    if (rateLimited(`room:${clientKey(request)}`, 20, 3600)) return json({ error: "Too many rooms. Slow down." }, 429);
    const me = await playerIdentity();
    const code = await createRoom(me.id);
    return json({ code });
}
