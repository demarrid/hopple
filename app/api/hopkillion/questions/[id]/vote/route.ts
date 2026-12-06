import { vote } from "@/lib/hopkillion/community";
import { body, json, requireUser, sameOrigin } from "@/lib/http";

export async function POST(request: Request, ctx: RouteContext<"/api/hopkillion/questions/[id]/vote">) {
    if (!sameOrigin(request)) return json({ ok: false, error: "Bad origin." }, 403);
    const user = await requireUser();
    if (user instanceof Response) return user;
    const { id } = await ctx.params;
    const { value } = await body<{ value: number }>(request);
    const result = await vote(user.id, id, Number(value) || 0);
    return json(result, result.ok ? 200 : 400);
}
