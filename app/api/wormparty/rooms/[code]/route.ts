import { body, json, sameOrigin } from "@/lib/http";
import { publicView, type Action } from "@/lib/wormparty/engine";
import { act, playerIdentity, waitForRoom } from "@/lib/wormparty/store";

export const maxDuration = 30;

export async function GET(request: Request, ctx: RouteContext<"/api/wormparty/rooms/[code]">) {
    const { code } = await ctx.params;
    const since = Number(new URL(request.url).searchParams.get("since") ?? "-1");
    const me = await playerIdentity();
    const room = await waitForRoom(code.toUpperCase(), me.id, Number.isFinite(since) ? since : -1, since >= 0 ? 15_000 : 0);
    if (!room) return json({ error: "No room with that code." }, 404);
    return json({ ...publicView(room.state, room.version, me.id), suggestedName: me.suggestedName });
}

const ACTIONS = new Set(["join", "leave", "start", "again", "type", "submit", "settings"]);

export async function POST(request: Request, ctx: RouteContext<"/api/wormparty/rooms/[code]">) {
    if (!sameOrigin(request)) return json({ error: "Bad origin." }, 403);
    const { code } = await ctx.params;
    const me = await playerIdentity();
    const input = await body<Action & { type: string }>(request);
    if (!input.type || !ACTIONS.has(input.type)) return json({ error: "Unknown action." }, 400);
    const action = {
        ...input,
        name: typeof (input as { name?: unknown }).name === "string" ? (input as { name: string }).name.slice(0, 40) : me.suggestedName ?? "",
        text: typeof (input as { text?: unknown }).text === "string" ? (input as { text: string }).text.slice(0, 60) : "",
        word: typeof (input as { word?: unknown }).word === "string" ? (input as { word: string }).word.slice(0, 60) : "",
        settings: typeof (input as { settings?: unknown }).settings === "object" ? (input as { settings: object }).settings : {},
    } as unknown as Action;
    const room = await act(code.toUpperCase(), me.id, action);
    if (!room) return json({ error: "No room with that code." }, 404);
    return json({ ...publicView(room.state, room.version, me.id), error: room.error ?? null });
}
