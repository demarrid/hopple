import type { Server, Socket } from "socket.io";
import { randomBytes, randomUUID } from "node:crypto";
import { BANKS } from "../lib/questions";
import { matchAnswer } from "../lib/match";
import { COURSES } from "../lib/courses";
import {
  MAX_STRIKES, POINTS, SOLO_BONUS,
  type BestFind, type CourseId, type Phase, type Prompt, type Rarity,
  type RevealView, type RoomView, type Settings, type SubmitResult,
} from "../lib/types";

const COLORS = ["#e11d48", "#0891b2", "#65a30d", "#d97706", "#7c3aed", "#db2777", "#0d9488", "#2563eb", "#ca8a04", "#9333ea", "#16a34a", "#ea580c"];
const MAX_PLAYERS = 12;
const ROUND_OPTIONS = [5, 8, 10];
const SECOND_OPTIONS = [20, 30, 45, 60];

interface Player {
  id: string;
  token: string;
  name: string;
  color: string;
  score: number;
  socketId: string | null;
  disconnectedAt: number | null;
  answerIdx: number | null;
  strikes: number;
  misses: string[];
}

interface Room {
  code: string;
  hostId: string | null;
  players: Map<string, Player>;
  phase: Phase;
  settings: Settings;
  queue: Prompt[];
  round: number;
  deadline: number | null;
  timer: NodeJS.Timeout | null;
  reveal: RevealView | null;
  bestFinds: BestFind[];
  lastActive: number;
}

const rooms = new Map<string, Room>();

function newCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  for (;;) {
    const code = Array.from(randomBytes(4), (b) => alphabet[b % alphabet.length]).join("");
    if (!rooms.has(code)) return code;
  }
}

function shuffle<T>(xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const cleanName = (s: unknown) =>
  String(s ?? "").replace(/\s+/g, " ").trim().slice(0, 18);

function uniqueName(room: Room, wanted: string, selfId?: string): string {
  const taken = new Set([...room.players.values()].filter((p) => p.id !== selfId).map((p) => p.name.toLowerCase()));
  if (!taken.has(wanted.toLowerCase())) return wanted;
  for (let n = 2; ; n++) if (!taken.has(`${wanted} ${n}`.toLowerCase())) return `${wanted} ${n}`;
}

const connected = (room: Room) => [...room.players.values()].filter((p) => p.socketId);
const isLocked = (p: Player) => p.answerIdx !== null || p.strikes >= MAX_STRIKES;

function currentPrompt(room: Room): Prompt | null {
  return room.phase === "question" || room.phase === "reveal" ? room.queue[room.round - 1] ?? null : null;
}

function view(room: Room, me: Player): RoomView {
  const prompt = currentPrompt(room);
  return {
    code: room.code,
    phase: room.phase,
    settings: room.settings,
    players: [...room.players.values()].map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      score: p.score,
      connected: !!p.socketId,
      isHost: p.id === room.hostId,
      locked: room.phase === "question" && isLocked(p),
      strikes: p.strikes,
    })),
    round: room.round,
    totalRounds: room.queue.length || room.settings.rounds,
    prompt: prompt ? { q: prompt.q, note: prompt.note, count: prompt.answers.length } : null,
    deadline: room.deadline,
    serverNow: Date.now(),
    reveal: room.phase === "reveal" ? room.reveal : null,
    bestFinds: room.phase === "final" ? room.bestFinds : [],
    me: {
      id: me.id,
      isHost: me.id === room.hostId,
      answer: prompt && me.answerIdx !== null ? prompt.answers[me.answerIdx].a : null,
      strikes: me.strikes,
      misses: me.misses,
    },
  };
}

export function attachRooms(io: Server) {
  const broadcast = (room: Room) => {
    room.lastActive = Date.now();
    for (const p of room.players.values()) {
      if (p.socketId) io.to(p.socketId).emit("room:state", view(room, p));
    }
  };

  const ensureHost = (room: Room) => {
    const host = room.hostId ? room.players.get(room.hostId) : null;
    if (host?.socketId) return;
    const next = connected(room)[0];
    if (next) room.hostId = next.id;
  };

  const startRound = (room: Room) => {
    room.round += 1;
    room.phase = "question";
    room.reveal = null;
    for (const p of room.players.values()) {
      p.answerIdx = null;
      p.strikes = 0;
      p.misses = [];
    }
    const ms = room.settings.seconds * 1000;
    room.deadline = Date.now() + ms;
    if (room.timer) clearTimeout(room.timer);
    room.timer = setTimeout(() => endRound(room), ms + 250);
    broadcast(room);
  };

  const endRound = (room: Room) => {
    if (room.phase !== "question") return;
    if (room.timer) clearTimeout(room.timer);
    room.timer = null;
    room.deadline = null;
    const prompt = currentPrompt(room)!;
    const players = [...room.players.values()];
    const picks = new Map<number, Player[]>();
    for (const p of players) {
      if (p.answerIdx === null) continue;
      picks.set(p.answerIdx, [...(picks.get(p.answerIdx) ?? []), p]);
    }
    const answering = players.filter((p) => p.answerIdx !== null).length;

    const results = players.filter((p) => p.socketId || p.answerIdx !== null).map((p) => {
      if (p.answerIdx === null) {
        return { playerId: p.id, name: p.name, color: p.color, answer: null, rarity: null, points: 0, solo: false, total: p.score };
      }
      const ans = prompt.answers[p.answerIdx];
      const solo = answering > 1 && picks.get(p.answerIdx)!.length === 1;
      const points = POINTS[ans.r] + (solo ? SOLO_BONUS : 0);
      p.score += points;
      const best = room.bestFinds.find((b) => b.name === p.name);
      if (!best || ans.r > best.rarity) {
        room.bestFinds = room.bestFinds.filter((b) => b.name !== p.name);
        room.bestFinds.push({ name: p.name, color: p.color, answer: ans.a, rarity: ans.r, prompt: prompt.q });
      }
      return { playerId: p.id, name: p.name, color: p.color, answer: ans.a, rarity: ans.r, points, solo, total: p.score };
    });
    results.sort((a, b) => b.points - a.points || b.total - a.total);

    const board = prompt.answers
      .map((ans, i) => ({ answer: ans.a, rarity: ans.r as Rarity, pickedBy: (picks.get(i) ?? []).map((p) => p.name) }))
      .sort((a, b) => b.rarity - a.rarity || a.answer.localeCompare(b.answer));

    room.reveal = { results, board };
    room.phase = "reveal";
    broadcast(room);
  };

  const maybeEndEarly = (room: Room) => {
    if (room.phase !== "question") return;
    const live = connected(room);
    if (live.length > 0 && live.every(isLocked)) endRound(room);
  };

  // Garbage-collect idle rooms and players who left the lobby.
  setInterval(() => {
    const now = Date.now();
    for (const room of rooms.values()) {
      let changed = false;
      for (const p of room.players.values()) {
        if (room.phase === "lobby" && !p.socketId && p.disconnectedAt && now - p.disconnectedAt > 20_000) {
          room.players.delete(p.id);
          changed = true;
        }
      }
      if (connected(room).length === 0 && now - room.lastActive > 15 * 60_000) {
        if (room.timer) clearTimeout(room.timer);
        rooms.delete(room.code);
      } else if (changed) {
        ensureHost(room);
        broadcast(room);
      }
    }
  }, 5_000).unref();

  io.on("connection", (socket: Socket) => {
    let room: Room | null = null;
    let me: Player | null = null;

    const hostOnly = () => !!room && !!me && room.hostId === me.id;

    socket.on("room:create", (_: unknown, ack: (r: { code: string }) => void) => {
      const code = newCode();
      rooms.set(code, {
        code,
        hostId: null,
        players: new Map(),
        phase: "lobby",
        settings: { course: "gen-chem", rounds: 8, seconds: 30 },
        queue: [],
        round: 0,
        deadline: null,
        timer: null,
        reveal: null,
        bestFinds: [],
        lastActive: Date.now(),
      });
      ack?.({ code });
    });

    socket.on(
      "room:join",
      (
        payload: { code: string; name: string; token?: string },
        ack: (r: { ok: true; token: string } | { ok: false; error: string }) => void,
      ) => {
        const r = rooms.get(String(payload?.code ?? "").toUpperCase());
        if (!r) return ack?.({ ok: false, error: "That room doesn't exist (or it expired)." });
        const name = cleanName(payload.name);
        if (!name) return ack?.({ ok: false, error: "Pick a name first." });

        let p = [...r.players.values()].find((x) => payload.token && x.token === payload.token) ?? null;
        if (p) {
          if (p.socketId && p.socketId !== socket.id) io.sockets.sockets.get(p.socketId)?.disconnect(true);
          p.socketId = socket.id;
          p.disconnectedAt = null;
          p.name = uniqueName(r, name, p.id);
        } else {
          if (r.players.size >= MAX_PLAYERS) return ack?.({ ok: false, error: "Room is full (12 players)." });
          p = {
            id: randomUUID().slice(0, 8),
            token: randomUUID(),
            name: uniqueName(r, name),
            color: COLORS.find((c) => ![...r.players.values()].some((x) => x.color === c)) ?? COLORS[r.players.size % COLORS.length],
            score: 0,
            socketId: socket.id,
            disconnectedAt: null,
            answerIdx: null,
            strikes: 0,
            misses: [],
          };
          r.players.set(p.id, p);
        }
        room = r;
        me = p;
        ensureHost(r);
        ack?.({ ok: true, token: p.token });
        broadcast(r);
      },
    );

    socket.on("room:settings", (s: Partial<Settings>) => {
      if (!hostOnly() || room!.phase !== "lobby") return;
      const st = room!.settings;
      if (s.course && COURSES.some((c) => c.id === s.course)) st.course = s.course as CourseId;
      if (s.rounds && ROUND_OPTIONS.includes(s.rounds)) st.rounds = s.rounds;
      if (s.seconds && SECOND_OPTIONS.includes(s.seconds)) st.seconds = s.seconds;
      broadcast(room!);
    });

    socket.on("game:start", () => {
      if (!hostOnly() || room!.phase !== "lobby") return;
      const bank = BANKS[room!.settings.course];
      room!.queue = shuffle(bank).slice(0, Math.min(room!.settings.rounds, bank.length));
      room!.round = 0;
      room!.bestFinds = [];
      for (const p of room!.players.values()) p.score = 0;
      startRound(room!);
    });

    socket.on("answer:submit", (text: string, ack: (r: SubmitResult) => void) => {
      if (!room || !me || room.phase !== "question") return ack?.({ ok: false, error: "No question is open." });
      if (isLocked(me)) return ack?.({ ok: false, error: "You're already locked in." });
      const raw = String(text ?? "").trim().slice(0, 80);
      if (!raw) return ack?.({ ok: false, error: "Type an answer." });
      const prompt = currentPrompt(room)!;
      const idx = matchAnswer(raw, prompt.answers);
      if (idx >= 0) {
        me.answerIdx = idx;
        ack?.({ ok: true, status: "accepted", answer: prompt.answers[idx].a });
      } else {
        me.strikes += 1;
        me.misses.push(raw);
        ack?.({ ok: true, status: "miss", strikesLeft: MAX_STRIKES - me.strikes });
      }
      broadcast(room);
      maybeEndEarly(room);
    });

    socket.on("game:endRound", () => {
      if (hostOnly()) endRound(room!);
    });

    socket.on("game:next", () => {
      if (!hostOnly() || room!.phase !== "reveal") return;
      if (room!.round < room!.queue.length) startRound(room!);
      else {
        room!.phase = "final";
        broadcast(room!);
      }
    });

    socket.on("game:lobby", () => {
      if (!hostOnly() || room!.phase !== "final") return;
      room!.phase = "lobby";
      room!.round = 0;
      room!.queue = [];
      room!.reveal = null;
      for (const p of room!.players.values()) p.score = 0;
      broadcast(room!);
    });

    socket.on("disconnect", () => {
      if (!room || !me || me.socketId !== socket.id) return;
      me.socketId = null;
      me.disconnectedAt = Date.now();
      ensureHost(room);
      broadcast(room);
      maybeEndEarly(room);
    });
  });
}
