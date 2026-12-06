import { renameUser } from "@/lib/auth";
import { body, json, requireUser, sameOrigin, str } from "@/lib/http";

export async function POST(request: Request) {
    if (!sameOrigin(request)) return json({ ok: false }, 403);
    const user = await requireUser();
    if (user instanceof Response) return user;
    const { name } = await body<{ name: string }>(request);
    const result = await renameUser(user.id, str(name, 60));
    return json(result, result.ok ? 200 : 400);
}
