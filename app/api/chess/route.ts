import { createHash, randomBytes } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { opposite, outcome, replay, type MoveInput, type Player, type Room } from "../../../lib/chess-game";
import { database, transaction } from "../../../lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RoomRow = {
  code: string;
  white: string;
  black: string | null;
  moves: MoveInput[];
  revision: number;
  result: Room["result"];
  reason: string | null;
  white_name: string;
  white_rating: number;
  black_name: string | null;
  black_rating: number | null;
};
type Input = { action?: string; code?: string; move?: MoveInput; revision?: number };

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

function error(message: string, status = 400) {
  return json({ message }, status);
}

function identity(request: Request) {
  const token = request.headers.get("authorization")?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  return token ? createHash("sha256").update(token).digest("hex") : null;
}

async function findRoom(db: Pool | PoolClient, code: string, lock = false) {
  const { rows } = await db.query<RoomRow>(`
    SELECT r.*, w.name AS white_name, w.rating AS white_rating,
      b.name AS black_name, b.rating AS black_rating
    FROM chess_rooms r JOIN chess_profiles w ON w.id = r.white
    LEFT JOIN chess_profiles b ON b.id = r.black WHERE r.code = $1
    ${lock ? "FOR UPDATE OF r" : ""}
  `, [code]);
  return rows[0];
}

function roomResponse(room: RoomRow | undefined, id: string) {
  if (!room) return error("Stanza non trovata. Controlla il codice.", 404);
  if (room.white !== id && room.black !== id) return error("Entra nella stanza per giocare.", 403);
  const state: Room = {
    code: room.code,
    white: { name: room.white_name, rating: room.white_rating },
    black: room.black_name === null || room.black_rating === null
      ? null : { name: room.black_name, rating: room.black_rating },
    color: room.white === id ? "w" : "b",
    moves: room.moves,
    revision: room.revision,
    result: room.result,
    reason: room.reason,
  };
  return json(state);
}

function unavailable(issue: unknown) {
  const code = (issue as { code?: string } | null)?.code;
  console.error("Database scacchi non disponibile.", code ?? "CONFIGURATION_OR_CONNECTION");
  return error("Server momentaneamente non disponibile. Riprova.", 503);
}

async function getProfile(db: Pool, id: string) {
  const { rows } = await db.query<Player>("SELECT name, rating FROM chess_profiles WHERE id = $1", [id]);
  return rows[0] ? json(rows[0]) : error("Profilo non trovato.", 404);
}

export async function GET(request: Request) {
  const id = identity(request);
  if (!id) return error("Sessione non valida.", 401);
  try {
    const db = database();
    const code = new URL(request.url).searchParams.get("code");
    return code ? roomResponse(await findRoom(db, code), id) : await getProfile(db, id);
  } catch (issue) { return unavailable(issue); }
}

export async function POST(request: Request) {
  const id = identity(request);
  if (!id) return error("Sessione non valida.", 401);
  let input: Input;
  try { input = await request.json(); } catch { return error("Richiesta non valida."); }
  if (!input || typeof input !== "object") return error("Richiesta non valida.");

  try {
    const db = database();
    if (input.action === "profile" || input.action === "create" || input.action === "join") {
      const name = "Giocatore " + id.slice(0, 5).toUpperCase();
      await db.query("INSERT INTO chess_profiles (id, name) VALUES ($1, $2) ON CONFLICT DO NOTHING", [id, name]);
      if (input.action === "profile") return await getProfile(db, id);
    }

    if (input.action === "create") {
      const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = Array.from(randomBytes(6), byte => alphabet[byte % alphabet.length]).join("");
        const inserted = await db.query("INSERT INTO chess_rooms (code, white) VALUES ($1, $2) ON CONFLICT DO NOTHING", [code, id]);
        if (inserted.rowCount) return roomResponse(await findRoom(db, code), id);
      }
      return error("Impossibile creare la stanza. Riprova.", 503);
    }

    const code = typeof input.code === "string" ? input.code.trim().toUpperCase() : "";
    if (!/^[A-Z2-9]{6}$/.test(code)) return error("Inserisci un codice di 6 caratteri.");
    if (input.action === "join") {
      await db.query("UPDATE chess_rooms SET black = $1, revision = revision + 1 WHERE code = $2 AND black IS NULL AND white <> $1", [id, code]);
      const room = await findRoom(db, code);
      if (room && room.white !== id && room.black !== id) return error("La stanza è al completo.", 409);
      return roomResponse(room, id);
    }
    if (input.action !== "move" && input.action !== "resign") return error("Azione non valida.");
    return await transaction(client => play(client, id, code, input));
  } catch (issue) { return unavailable(issue); }
}

async function play(db: PoolClient, id: string, code: string, input: Input) {
  const room = await findRoom(db, code, true);
  if (!room) return error("Stanza non trovata. Controlla il codice.", 404);
  const color = room.white === id ? "w" : room.black === id ? "b" : null;
  if (!color) return error("Entra nella stanza per giocare.", 403);
  if (!room.black || room.result) return error("La partita non è in corso.", 409);

  const game = replay(room.moves);
  if (input.action === "move" && game.turn() !== color) return error("È il turno dell’avversario.", 409);
  if (input.revision !== room.revision) return error("La partita è cambiata. Riprova.", 409);

  let final: Pick<Room, "result" | "reason">;
  if (input.action === "resign") {
    final = { result: opposite(color), reason: "Abbandono" };
  } else {
    const move = input.move;
    if (!move || typeof move.from !== "string" || typeof move.to !== "string" ||
      !/^[a-h][1-8]$/.test(move.from) || !/^[a-h][1-8]$/.test(move.to) ||
      (move.promotion !== undefined && !["q", "r", "b", "n"].includes(move.promotion))) {
      return error("Mossa non valida.");
    }
    try { game.move(move); } catch { return error("Mossa non consentita."); }
    room.moves.push({ from: move.from, to: move.to, promotion: move.promotion });
    final = outcome(game);
  }

  if (final.result) {
    // Lock both ratings in a consistent order, including when players share multiple rooms.
    const { rows } = await db.query<{ id: string; rating: number }>(
      "SELECT id, rating FROM chess_profiles WHERE id IN ($1, $2) ORDER BY id FOR UPDATE",
      [room.white, room.black],
    );
    const [white, black] = rows[0].id === room.white ? rows : [rows[1], rows[0]];
    const score = final.result === "draw" ? 0.5 : final.result === "w" ? 1 : 0;
    const expected = 1 / (1 + 10 ** ((black.rating - white.rating) / 400));
    const delta = Math.round(32 * (score - expected));
    await db.query("UPDATE chess_profiles SET rating = rating + CASE WHEN id = $1 THEN $3::integer ELSE -$3::integer END WHERE id IN ($1, $2)",
      [room.white, room.black, delta]);
  }
  await db.query("UPDATE chess_rooms SET moves = $1::jsonb, result = $2, reason = $3, revision = revision + 1 WHERE code = $4",
    [JSON.stringify(room.moves), final.result, final.reason, code]);
  return roomResponse(await findRoom(db, code), id);
}
