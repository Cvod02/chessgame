"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownUp, Check, CircleHelp, Clipboard, Flag, Globe2, History, KeyRound, Plus, RotateCcw, Swords, Trophy, Users, X } from "lucide-react";
import type { PieceSymbol, Square } from "chess.js";
import { opposite, outcome, replay, type Color, type MoveInput, type Player, type Promotion, type Room } from "../lib/chess-game";

const pieces: Record<PieceSymbol, string> = { p: "♟", n: "♞", b: "♝", r: "♜", q: "♛", k: "♚" };
const names: Record<PieceSymbol, string> = { p: "pedone", n: "cavallo", b: "alfiere", r: "torre", q: "regina", k: "re" };
const files = "abcdefgh";
const ranks = "87654321";
const startingPlayer = { name: "Giocatore", rating: 500 };

function getToken() {
  const prior = localStorage.getItem("scacco-player");
  if (prior && /^[a-f0-9]{64}$/.test(prior)) return prior;
  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, "0")).join("");
  localStorage.setItem("scacco-player", token);
  return token;
}

async function api<T>(token: string, input?: object, code?: string): Promise<T> {
  const response = await fetch("/api/chess" + (code ? "?code=" + encodeURIComponent(code) : ""), {
    method: input ? "POST" : "GET",
    headers: { Authorization: "Bearer " + token, ...(input ? { "Content-Type": "application/json" } : {}) },
    body: input ? JSON.stringify(input) : undefined,
    cache: "no-store",
  });
  const result: unknown = await response.json();
  if (!response.ok) {
    const message = (result as { message?: string } | null)?.message;
    throw new Error(message || "Il server non è disponibile.");
  }
  return result as T;
}

function colorName(color: Color) {
  return color === "w" ? "Bianco" : "Nero";
}

export default function GamePage() {
  const [profile, setProfile] = useState<Player>(startingPlayer);
  const [token, setToken] = useState("");
  const [room, setRoom] = useState<Room | null>(null);
  const [localMoves, setLocalMoves] = useState<MoveInput[]>([]);
  const [selection, setSelection] = useState<Square | null>(null);
  const [promotion, setPromotion] = useState<MoveInput | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [syncError, setSyncError] = useState(false);
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);
  const [dialog, setDialog] = useState<"help" | "resign" | null>(null);
  const moveList = useRef<HTMLDivElement>(null);
  const roomCode = room?.code;
  const roomFinished = Boolean(room?.result);
  const activeMoves = room?.moves ?? localMoves;
  const game = useMemo(() => replay(activeMoves), [activeMoves]);
  const history = game.history({ verbose: true });
  const last = history.at(-1);
  const final = room ?? outcome(game);
  const waiting = !!room && !room.black;
  const canPlay = !busy && !waiting && !final.result && (!room || room.color === game.turn());
  const orientation = flipped ? opposite(room?.color ?? "w") : room?.color ?? "w";
  const legal = selection && canPlay ? game.moves({ square: selection, verbose: true }) : [];
  const status = final.result
    ? final.result === "draw" ? "Patta" : colorName(final.result) + " vince"
    : waiting ? "In attesa di un avversario"
    : room ? room.color === game.turn() ? "Tocca a te" : "Tocca all’avversario"
    : "Turno del " + colorName(game.turn());

  useEffect(() => {
    const key = getToken();
    setToken(key);
    api<Player>(key, { action: "profile" }).then(setProfile).catch(() => {});
    const saved = localStorage.getItem("scacco-room");
    if (saved) {
      api<Room>(key, undefined, saved).then(setRoom).catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (!roomCode || !token || roomFinished) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const next = await api<Room>(token, undefined, roomCode);
        if (!cancelled) {
          setRoom(current => current?.code === next.code && current.revision < next.revision ? next : current);
          setSyncError(false);
        }
      } catch {
        if (!cancelled) setSyncError(true);
      }
      if (!cancelled) timer = setTimeout(refresh, document.hidden ? 2500 : 650);
    }
    refresh();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [roomCode, roomFinished, token]);

  useEffect(() => {
    if (!room) return;
    const player = room.color === "w" ? room.white : room.black;
    if (player) setProfile(player);
  }, [room]);

  useEffect(() => {
    if (moveList.current) moveList.current.scrollTop = moveList.current.scrollHeight;
  }, [activeMoves.length]);

  useEffect(() => {
    if (!dialog && !promotion) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setDialog(null); setPromotion(null); }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [dialog, promotion]);

  async function startRoom(action: "create" | "join") {
    if (!token || busy) return;
    setBusy(true);
    setNotice("");
    try {
      const next = await api<Room>(token, { action, code });
      setRoom(next);
      setCode("");
      setSelection(null);
      setFlipped(false);
      setSyncError(false);
      localStorage.setItem("scacco-room", next.code);
    } catch (failure) {
      setNotice(failure instanceof Error ? failure.message : "Connessione non riuscita.");
    } finally { setBusy(false); }
  }

  async function submit(action: "move" | "resign", move?: MoveInput) {
    setSelection(null);
    setPromotion(null);
    if (!room) {
      if (move) setLocalMoves(previous => [...previous, move]);
      return;
    }
    if (busy) return;
    setNotice("");
    setBusy(true);
    try {
      const next = await api<Room>(token, { action, code: room.code, move, revision: room.revision });
      setRoom(current => current?.code === next.code && current.revision <= next.revision ? next : current);
    } catch (failure) {
      setNotice(failure instanceof Error ? failure.message : "Connessione non riuscita.");
    } finally { setBusy(false); }
  }

  function chooseSquare(square: Square) {
    if (!canPlay) return;
    const piece = game.get(square);
    if (piece?.color === game.turn()) {
      setSelection(selection === square ? null : square);
      return;
    }
    const candidate = legal.find(move => move.to === square);
    if (!selection || !candidate) { setSelection(null); return; }
    const next = { from: selection, to: square };
    if (candidate.isPromotion()) setPromotion(next);
    else void submit("move", next);
  }

  function returnToLocal() {
    setRoom(null);
    localStorage.removeItem("scacco-room");
    setSelection(null);
    setNotice("");
    setCopied(false);
    setFlipped(false);
  }

  async function copyRoom() {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { setNotice("Seleziona il codice per copiarlo."); }
  }

  function playerBar(color: Color) {
    const player = room ? color === "w" ? room.white : room.black : null;
    const current = !waiting && !final.result && game.turn() === color;
    const playerName = player?.name ?? (room ? "Avversario in attesa" : colorName(color));
    return <div className={"player-bar" + (current ? " current" : "")}>
      <div className={"avatar " + (color === "w" ? "avatar-white" : "avatar-black")} aria-hidden="true">♞</div>
      <div className="player-info"><strong>{playerName}{room?.color === color && <span className="you"> Tu</span>}</strong>
        <span>{room ? player ? player.rating + " ELO · " + colorName(color) : "Condividi il codice della stanza" : color === "w" ? "Pezzi bianchi" : "Pezzi neri"}</span>
      </div>
      {current && <span className="turn-chip"><i/> Al turno</span>}
    </div>;
  }

  const displayFiles = orientation === "w" ? [...files] : [...files].reverse();
  const displayRanks = orientation === "w" ? [...ranks] : [...ranks].reverse();

  return <>
    <header className="header"><div className="header-inner">
      <a className="brand" href="/" aria-label="Scacco Matto, pagina iniziale"><span className="brand-icon" aria-hidden="true">♞</span><span>SCACCO<span className="brand-accent">MATTO</span></span></a>
      <div className="header-tools">
        <button className="icon-btn help" onClick={() => setDialog("help")} aria-label="Come si gioca" title="Come si gioca"><CircleHelp size={20}/></button>
        <div className="elo" aria-label={profile.rating + " Elo"}><Trophy size={17}/><strong>{profile.rating}</strong><span>ELO</span></div>
      </div>
    </div></header>

    <main>
      <section className="arena" aria-labelledby="main-title">
        <div className="section-lead">
          <div className="eyebrow"><Swords size={16}/> ARENA DI SCACCHI</div>
          <h1 id="main-title">La tua prossima <em>mossa.</em></h1>
          <p>Gioca subito sulla scacchiera o sfida un amico in una stanza privata.</p>
        </div>

        <div className="game-layout">
          <div className="board-column">
            {playerBar(opposite(orientation))}
            <div className="board" aria-label="Scacchiera">
              {displayRanks.flatMap((rank, row) => displayFiles.map((file, column) => {
                const square = (file + rank) as Square;
                const piece = game.get(square);
                const isLegal = legal.some(move => move.to === square);
                const dark = (row + column) % 2 === 1;
                return <button key={square} type="button" onClick={() => chooseSquare(square)}
                  aria-label={square + (piece ? ", " + names[piece.type] + " " + colorName(piece.color).toLowerCase() : "")}
                  aria-pressed={selection === square}
                  className={["square", dark ? "dark" : "light", selection === square && "selected",
                    (last?.from === square || last?.to === square) && "last",
                    piece?.type === "k" && piece.color === game.turn() && game.isCheck() && "checked"].filter(Boolean).join(" ")}>
                  {column === 0 && <span className="coord rank">{rank}</span>}
                  {row === 7 && <span className="coord file">{file}</span>}
                  {piece && <span aria-hidden="true" className={"piece " + (piece.color === "w" ? "white-piece" : "black-piece")}>{pieces[piece.type]}</span>}
                  {isLegal && <span className={piece ? "capture" : "target"} aria-hidden="true"/>}
                </button>;
              }))}
            </div>
            {playerBar(orientation)}
          </div>

          <aside className="match" aria-label="Dettagli della partita">
            <div className="match-header">
              <div className="panel-icon"><Swords size={19}/></div>
              <div><h2>Partita</h2><p>{room ? "Online · Classificata" : "Locale · Allenamento"}</p></div>
            </div>
            <div className="match-status" aria-live="polite">
              <i className={waiting || syncError ? "muted-dot" : ""}/>
              <div><strong>{syncError ? "Riconnessione…" : status}</strong><span>{final.reason ?? (waiting ? "La partita inizia quando entra l’avversario." : game.isCheck() ? "Scacco!" : room ? "Stanza " + room.code : "Seleziona un pezzo per giocare.")}</span></div>
            </div>
            <div className="history-title"><History size={17}/> MOSSE <span>{history.length}</span></div>
            <div className="history" ref={moveList}>
              {history.length === 0 && <div className="empty-history"><span aria-hidden="true">♟</span> Nessuna mossa</div>}
              {history.filter((_, index) => index % 2 === 0).map((move, index) => <div className="move-row" key={index}><span>{index + 1}.</span><strong>{move.san}</strong><strong>{history[index * 2 + 1]?.san ?? "–"}</strong></div>)}
            </div>
            <div className="match-controls">
              <button className="quiet" onClick={() => setFlipped(value => !value)}><ArrowDownUp size={17}/> Ruota</button>
              {room && !waiting && !room.result
                ? <button className="quiet" disabled={busy} onClick={() => setDialog("resign")}><Flag size={17}/> Abbandona</button>
                : room
                  ? <button className="quiet" disabled={busy} onClick={returnToLocal}><X size={17}/> Esci</button>
                  : <button className="quiet" disabled={!localMoves.length} onClick={() => { setLocalMoves([]); setSelection(null); }}><RotateCcw size={17}/> Ricomincia</button>}
            </div>
          </aside>
        </div>
      </section>

      <section className="rooms" aria-labelledby="room-title">
        <div className="room-heading">
          <span className="room-icon"><Users size={24}/></span>
          <div><div className="eyebrow"><Globe2 size={14}/> MULTIGIOCATORE</div><h2 id="room-title">Stanze private</h2></div>
        </div>
        <p>Invita un amico con un codice e gioca una partita classificata.</p>
        {room ? <div className="room-actions live-room">
          <span className="room-code"><KeyRound size={17}/><strong>{room.code}</strong></span>
          <button className="primary" onClick={copyRoom}>{copied ? <Check size={18}/> : <Clipboard size={18}/>} {copied ? "Copiato" : "Copia codice"}</button>
        </div> : <div className="room-actions">
          <button className="primary" disabled={!token || busy} onClick={() => startRoom("create")}><Plus size={20}/> Crea stanza</button>
          <span className="or">oppure</span>
          <form onSubmit={event => { event.preventDefault(); void startRoom("join"); }}>
            <div className="code-input"><KeyRound size={17}/><input aria-label="Codice stanza" placeholder="Codice stanza" value={code} maxLength={6} onChange={event => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} autoComplete="off" spellCheck={false}/></div>
            <button type="submit" className="outline" disabled={!token || busy || code.length !== 6}>Entra</button>
          </form>
        </div>}
        {notice && <p className="notice" role="alert">{notice}</p>}
      </section>
      <footer><span aria-hidden="true">♞</span> SCACCOMATTO</footer>
    </main>

    {(dialog || promotion) && <div className="modal-backdrop" onClick={() => { setDialog(null); setPromotion(null); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="dialog-title" onClick={event => event.stopPropagation()}>
        <button className="icon-btn modal-close" aria-label="Chiudi" onClick={() => { setDialog(null); setPromotion(null); }}><X size={20}/></button>
        {promotion ? <>
          <h2 id="dialog-title">Promozione</h2><p>Scegli il pezzo con cui sostituire il pedone.</p>
          <div className="promotion">{(["q", "r", "b", "n"] as Promotion[]).map(piece => <button key={piece} aria-label={names[piece]} onClick={() => submit("move", { ...promotion, promotion: piece })}>{pieces[piece]}</button>)}</div>
        </> : dialog === "help" ? <>
          <h2 id="dialog-title">Come si gioca</h2>
          <p>Seleziona un pezzo, poi una delle caselle evidenziate. In allenamento puoi muovere entrambi i colori.</p>
          <p>Per giocare online, crea una stanza e condividi il codice con un amico. Ogni profilo parte da 500 Elo e il punteggio si aggiorna a fine partita online.</p>
          <button className="primary" autoFocus onClick={() => setDialog(null)}>Torna alla partita</button>
        </> : <>
          <h2 id="dialog-title">Abbandonare la partita?</h2><p>L’avversario vincerà e il risultato aggiornerà il tuo Elo.</p>
          <button className="primary" onClick={() => { setDialog(null); void submit("resign"); }}>Conferma abbandono</button>
        </>}
      </div>
    </div>}
  </>;
}
