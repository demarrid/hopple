import path from "node:path";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

import { MIGRATIONS } from "@/lib/migrations";
import * as schema from "@/lib/schema";

/**
 * The database.
 *
 * Postgres when DATABASE_URL is set (production, or a local server if you
 * prefer one); otherwise, in development only, an embedded PGlite database in
 * ./.pglite so the site runs with nothing else installed. Both go through
 * drizzle with the same schema, so nothing above this file can tell.
 *
 * Migrations and the hopkillion seed run once per process, before the first
 * query is handed out.
 */

export type DB = NodePgDatabase<typeof schema>;

type Opened = { db: DB; exec: (sql: string) => Promise<unknown>; query: RawQuery };
type RawQuery = <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<T[]>;

const state = globalThis as unknown as { hoppleDb?: Promise<Opened> };

async function open(): Promise<Opened> {
    const url = process.env.DATABASE_URL;
    let opened: Opened;

    if (url) {
        const { Pool } = await import("pg");
        const { drizzle } = await import("drizzle-orm/node-postgres");
        const pool = new Pool({ connectionString: url, max: 3, idleTimeoutMillis: 5_000 });
        pool.on("error", () => console.warn("Idle database connection failed; the pool will replace it."));
        opened = {
            db: drizzle(pool, { schema }),
            exec: (sql) => pool.query(sql),
            query: async (sql, params) => (await pool.query(sql, params as unknown[])).rows,
        };
        // One client, one transaction, a transaction-scoped lock: this stays
        // correct behind a transaction-mode pooler (Neon, PgBouncer), where a
        // session lock could be taken and released on different connections.
        const client = await pool.connect();
        try {
            await migrate({
                exec: (sql) => client.query(sql),
                query: async (sql, params) => (await client.query(sql, params as unknown[])).rows,
            });
        } finally {
            client.release();
        }
    } else {
        if (process.env.NODE_ENV === "production") {
            throw new Error("DATABASE_URL is not set");
        }
        const { PGlite } = await import("@electric-sql/pglite");
        const { drizzle } = await import("drizzle-orm/pglite");
        const client = new PGlite(path.join(process.cwd(), ".pglite"));
        await client.waitReady;
        opened = {
            db: drizzle(client, { schema }) as unknown as DB,
            exec: (sql) => client.exec(sql),
            query: async (sql, params) => (await client.query(sql, params as unknown[])).rows as never,
        };
        await migrate(opened);
    }

    const { syncSeed } = await import("@/lib/hopkillion/seed");
    await syncSeed(opened.db, opened.query);
    return opened;
}

/** Applies pending migrations in a single transaction, serialised across processes. */
async function migrate(conn: Pick<Opened, "exec" | "query">) {
    await conn.exec("BEGIN");
    try {
        await conn.exec("SELECT pg_advisory_xact_lock(717171)");
        await conn.exec("CREATE TABLE IF NOT EXISTS _migrations (id integer PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
        const rows = await conn.query<{ id: number }>("SELECT id FROM _migrations");
        const applied = new Set(rows.map((row) => Number(row.id)));
        for (let i = 0; i < MIGRATIONS.length; i++) {
            const id = i + 1;
            if (applied.has(id)) continue;
            await conn.exec(MIGRATIONS[i]!);
            await conn.exec(`INSERT INTO _migrations (id) VALUES (${id})`);
        }
        await conn.exec("COMMIT");
    } catch (error) {
        await conn.exec("ROLLBACK").catch(() => {});
        throw error;
    }
}

function opened(): Promise<Opened> {
    state.hoppleDb ??= open().catch((error) => {
        state.hoppleDb = undefined;
        throw error;
    });
    return state.hoppleDb;
}

export async function db(): Promise<DB> {
    return (await opened()).db;
}

/** Plain SQL with $1-style parameters, for the few aggregate queries drizzle makes awkward. */
export async function query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    return (await opened()).query<T>(sql, params);
}
