import { removeQuestion } from "@/lib/hopkillion/community";
import { json, requireUser, sameOrigin } from "@/lib/http";

export async function DELETE(request: Request, ctx: RouteContext<"/api/hopkillion/questions/[id]">) {
    if (!sameOrigin(request)) return json({ ok: false, error: "Bad origin." }, 403);
    const user = await requireUser();
    if (user instanceof Response) return user;
    const { id } = await ctx.params;
    const result = await removeQuestion(user, id);
    return json(result, result.ok ? 200 : 400);
}
