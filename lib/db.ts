import { Pool, type PoolClient } from "pg";

let pool: Pool | undefined;

export function database() {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_URL mancante");
    pool = new Pool({ connectionString, max: 3, idleTimeoutMillis: 5_000, connectionTimeoutMillis: 8_000 });
    pool.on("error", () => console.error("Connessione PostgreSQL interrotta."));
  }
  return pool;
}

export async function transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await database().connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (issue) {
    try { await client.query("ROLLBACK"); } catch { /* The connection may already be closed. */ }
    throw issue;
  } finally {
    client.release();
  }
}
