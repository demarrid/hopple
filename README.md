# hopple

Daily games for Hopkins.

- **Hopple**: Contexto for Hopkins. There is one secret building, place, group or body per day, and each guess is ranked by how close it is.
- **Hopkillion**: a Krillion-style daily dive. You get seven prompts with 25 seconds each, and a correct answer scores more the fewer of today's divers gave it. There is a daily leaderboard. Prompts come from eleven broad subjects (Biology, Mathematics, Philosophy, Statistics, Psychology, Physics, Computer Science, World History, Geography, Literature, Law) and the Hopkins courses under them, with at least 200 prompts per subject. Practice and the question list lead with the subjects as buttons; a single course is a small dropdown underneath. Students write questions and vote on them; a community question joins the daily pool at +3.
- **Wormparty**: a word-bomb party game with a worm. Rooms use four-letter codes, and you can play as a guest.

Sign-in uses a jh.edu address and a six-digit code sent through Resend. There are no passwords. A session lasts until you sign out. Only a keyed HMAC of your email is stored. The design follows jhusga.org's forum login (`lib/login.ts` there).

## Run it

Node lives in WSL on this machine:

```
wsl -d kali-linux --cd "/mnt/c/Users/thera/Claude Code/hopple" -- bash -lc "source ~/.nvm/nvm.sh; npm run dev"
```

Without `DATABASE_URL`, development uses an embedded PGlite database in `./.pglite`, so you don't need to install anything. Without `RESEND_API_KEY`, the sign-in page shows the code on screen, in development only. Migrations and the question seed run automatically on first request.

- `npm run check`: logic checks for matching and scoring, the wormparty engine, hopple ranking, and seed-bank collisions.
- `npm run typecheck`

## Data

- `data/hopkillion/<course>.json`: the starter question bank, one file per course. `scripts/build-data.mjs` bundles it into `lib/generated/` before dev and build. Edited seed questions keep their votes and play history, and a prompt taken out of the bank is retired from play rather than deleted.
  - A course belongs to the subject its `department` names (see `lib/hopkillion/subjects.ts`). A file whose course `id` is a subject's id (`biology.json`, `world-history.json`, …) is that subject's general bank, so pickers show it as the subject and not as a course.
  - To add a subject, add it to `SUBJECTS` and give it a bank or a course with that department. `npm run check` fails if any subject has fewer than 200 questions, or if a prompt appears twice anywhere in the bank.
  - Answer matching ignores case, accents, punctuation and spacing ("hashtable" is "Hash table") and forgives a typo or two on longer answers, so aliases are only for genuinely different names.
  - An answer that still isn't on the list is checked by an AI model (`lib/hopkillion/judge.ts`, using `AI_PROVIDER`, `AI_API_KEY` and `AI_MODEL` as jhusga does) before it counts as wrong. A correct one scores: a new answer counts as a rare one, and another name for a listed answer counts as that answer. Each verdict is stored in `answer_checks` and joins the question's answers when it loads, so the same answer is looked up only once and a seed re-sync doesn't drop it.
- `data/hopple/entities.json`: the hopple vocabulary. Entries marked `daily: true` are candidates for the secret. Similarity is calculated in `lib/hopple/game.ts` from kind, tags, campus, `related` links, distance and description overlap.

## Deploy (Vercel)

Set these environment variables: `DATABASE_URL` (pooled Postgres), `AUTH_SECRET` (`openssl rand -hex 32`), `RESEND_API_KEY`, `RESEND_FROM` (a sender on a domain you have verified in Resend), `NEXT_PUBLIC_SITE_URL`, and optionally `MODERATOR_EMAILS` and `ALLOWED_EMAIL_DOMAINS` (default `jh.edu`). `vercel-build` migrates before it builds.

Wormparty uses long polling (requests of up to 15 seconds), not websockets, so it runs on serverless as is.
