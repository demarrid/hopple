# Hopple

Multiplayer rare-answer trivia for four courses: General Chemistry, Honors Analysis I, Honors Analysis II,
and Intermediate Probability & Statistics.

Everyone gets the same prompt ("Name a convergence test for series."). Any correct answer scores,
but rarer answers score more. You get a solo bonus if nobody else gave your answer. You get three tries per round.

| Rarity   | Points |
|----------|--------|
| Obvious  | 100    |
| Solid    | 200    |
| Sharp    | 300    |
| Deep cut | 450    |
| Obscure  | 650    |
| Solo find | +100  |

## Run

```bash
npm install
npm run dev        # http://localhost:3000
```

Production: `npm run build && npm start`. Set `PORT` to change the port.

The app needs a long-running Node server, because it uses a custom Next.js server with Socket.IO and keeps rooms in memory.
Host it on something like Render, Railway, Fly or a VPS. Vercel's serverless functions won't work.

## Layout

- `server.ts`: custom Next.js server and Socket.IO.
- `server/rooms.ts`: rooms, rounds, timers and scoring. The server holds all game state, and answers never reach the client before the reveal.
- `lib/questions/*.ts`: question banks, one file per course. Each answer is `a(name, rarity 1–5, ...aliases)`.
- `lib/match.ts`: answer matching. It ignores case, accents, punctuation and filler words like "theorem", "law" and "test". It also forgives small typos.
- `app/`, `components/`: home page, lobby, question, reveal and final screens.

## Adding questions

Add a `p(id, prompt, [a(...), ...], note?)` entry to a course file. After editing, check that every alias still resolves to its own answer.

## Credits

Hopple was written entirely with [Claude Code](https://claude.com/claude-code).
