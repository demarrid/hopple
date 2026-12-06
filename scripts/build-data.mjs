// Gathers data/hopkillion/*.json into one module the app imports, so the
// question bank ships with the build (no runtime file reads to trace).
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, "data", "hopkillion");
const out = path.join(root, "lib", "generated", "hopkillion-seed.json");

const courses = [];
const questions = [];
const problems = [];

if (existsSync(dir)) {
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
        let parsed;
        try {
            parsed = JSON.parse(readFileSync(path.join(dir, file), "utf8"));
        } catch (error) {
            problems.push(`${file}: ${error.message}`);
            continue;
        }
        const course = parsed.course;
        if (!course?.id || !course?.name || !Array.isArray(parsed.questions)) {
            problems.push(`${file}: missing course or questions`);
            continue;
        }
        courses.push({
            id: String(course.id),
            code: String(course.code ?? ""),
            name: String(course.name),
            year: String(course.year ?? ""),
            department: String(course.department ?? ""),
        });
        for (const q of parsed.questions) {
            const answers = (q.answers ?? [])
                .filter((a) => a && typeof a.text === "string" && a.text.trim())
                .map((a) => ({
                    text: a.text.trim(),
                    aliases: Array.isArray(a.aliases) ? a.aliases.map(String).filter(Boolean) : [],
                    commonness: Math.min(5, Math.max(1, Math.round(Number(a.commonness) || 3))),
                }));
            if (!q.prompt || answers.length < 5) {
                problems.push(`${file}: skipped "${q.prompt}" (${answers.length} answers)`);
                continue;
            }
            questions.push({ courseId: course.id, prompt: String(q.prompt).trim(), answers });
        }
    }
}

const body = { courses, questions };
const hash = createHash("sha256").update(JSON.stringify(body)).digest("hex").slice(0, 16);
mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify({ hash, ...body }));
for (const p of problems) console.warn(`[build-data] ${p}`);
console.log(`[build-data] ${courses.length} courses, ${questions.length} questions -> lib/generated/hopkillion-seed.json`);
