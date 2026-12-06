import { createQuestion, ensureCourse } from "@/lib/hopkillion/community";
import { body, json, requireUser, sameOrigin, str } from "@/lib/http";
import { rateLimited } from "@/lib/rate-limit";

export async function POST(request: Request) {
    if (!sameOrigin(request)) return json({ ok: false, error: "Bad origin." }, 403);
    const user = await requireUser();
    if (user instanceof Response) return user;
    if (rateLimited(`question:${user.id}`, 15, 24 * 3600)) {
        return json({ ok: false, error: "That's a lot of questions for one day. Try again tomorrow." }, 429);
    }
    const input = await body<{ courseId: string; newCourseName: string; newCourseCode: string; prompt: string; answers: string }>(request);
    const course = await ensureCourse({
        id: str(input.courseId, 100) || undefined,
        name: str(input.newCourseName, 100),
        code: str(input.newCourseCode, 30),
    });
    if (!course.ok) return json(course, 400);
    const result = await createQuestion(user.id, { courseId: course.id, prompt: str(input.prompt, 300), answers: str(input.answers, 20_000) });
    return json(result, result.ok ? 200 : 400);
}
