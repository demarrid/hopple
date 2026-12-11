import { currentUser } from "@/lib/auth";
import { practiceAnswer, practiceQuestion } from "@/lib/hopkillion/daily";
import { body, json, str } from "@/lib/http";

export async function GET(request: Request) {
    const url = new URL(request.url);
    const course = url.searchParams.get("course");
    const exclude = (url.searchParams.get("exclude") ?? "").split(",").filter(Boolean).slice(0, 200);
    const question = await practiceQuestion(course || null, exclude);
    return json({ question });
}

export async function POST(request: Request) {
    const { questionId, answer, final } = await body<{ questionId: string; answer: string; final?: boolean }>(request);
    const user = await currentUser();
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const result = await practiceAnswer(str(questionId, 200), str(answer, 200), user?.id ?? null, final === true, `ip:${ip}`);
    return result ? json(result) : json({ error: "That question can't be practised right now." }, 400);
}
