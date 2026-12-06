import { Chess, type Square } from "chess.js";

export type Color = "w" | "b";
export type Promotion = "q" | "r" | "b" | "n";
export type MoveInput = { from: Square; to: Square; promotion?: Promotion };
export type Player = { name: string; rating: number };
export type Room = {
  code: string;
  white: Player;
  black: Player | null;
  color: Color;
  moves: MoveInput[];
  revision: number;
  result: Color | "draw" | null;
  reason: string | null;
};

export function replay(moves: MoveInput[]) {
  const game = new Chess();
  for (const move of moves) game.move(move);
  return game;
}

export function opposite(color: Color): Color {
  return color === "w" ? "b" : "w";
}

export function outcome(game: Chess): { result: Room["result"]; reason: string | null } {
  if (game.isCheckmate()) return { result: opposite(game.turn()), reason: "Scacco matto" };
  if (game.isStalemate()) return { result: "draw", reason: "Stallo" };
  if (game.isInsufficientMaterial()) return { result: "draw", reason: "Materiale insufficiente" };
  if (game.isThreefoldRepetition()) return { result: "draw", reason: "Triplice ripetizione" };
  if (game.isDraw()) return { result: "draw", reason: "Regola delle 50 mosse" };
  return { result: null, reason: null };
}
